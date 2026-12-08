using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Npgsql;

internal static class DailyApi
{
    private static readonly CultureInfo TrCulture = CultureInfo.GetCultureInfo("tr-TR");

    private sealed record DailyAiOutput(string? Title, string? Message, string? Motto);

    public static void MapDaily(this WebApplication app)
    {
        app.MapGet("/api/v1/daily/{kind}", async (string kind, string? locale,
            HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            if (locale is not (null or "tr")) return Results.NotFound();
            var lang = locale ?? "tr";

            if (kind == "intention")
            {
                var actorKey = await ResolveIntentionActorKey(context, db, ct);
                bool allowed;
                int remaining;
                DateOnly day;
                DateTime expiresAt;
                await using (var quotaCmd = db.CreateCommand(
                    "SELECT allowed, used_count, remaining, draw_day, expires_at FROM app.consume_daily_intention_quota($1, now(), 5)"))
                {
                    quotaCmd.Parameters.AddWithValue(actorKey);
                    await using var qReader = await quotaCmd.ExecuteReaderAsync(ct);
                    if (!await qReader.ReadAsync(ct)) return Results.StatusCode(500);

                    allowed = qReader.GetBoolean(0);
                    remaining = qReader.GetInt32(2);
                    day = qReader.GetFieldValue<DateOnly>(3);
                    expiresAt = qReader.GetDateTime(4);
                }

                if (!allowed)
                {
                    context.Response.Headers.CacheControl = "no-store";
                    return Results.Json(
                        new
                        {
                            error = "daily_intention_limit",
                            message = "Bugün için en fazla 5 niyet çekebilirsin. Yarın yeni niyetlerle tekrar deneyebilirsin."
                        },
                        statusCode: 429);
                }

                var ai = await RequestDailyAi(db, "intention", "", lang, TimeSpan.FromSeconds(10), ct);
                if (!string.IsNullOrWhiteSpace(ai?.Message))
                {
                    context.Response.Headers.CacheControl = "no-store";
                    return Results.Ok(new { day, body = ai.Message, expiresAt, remainingDraws = remaining });
                }

                // Fallback to static daily_editorial if AI temporarily unavailable
                await using var fbCmd = db.CreateCommand("SELECT day,body,expires_at FROM app.daily_message('intention',$1,now())");
                fbCmd.Parameters.AddWithValue(lang);
                await using var fbReader = await fbCmd.ExecuteReaderAsync(ct);
                if (!await fbReader.ReadAsync(ct)) return Results.NotFound();
                context.Response.Headers.CacheControl = "no-store";
                return Results.Ok(new
                {
                    day = fbReader.GetFieldValue<DateOnly>(0),
                    body = fbReader.GetString(1),
                    expiresAt = fbReader.GetDateTime(2),
                    remainingDraws = remaining
                });
            }

            await using var cmd = db.CreateCommand("SELECT day,body,expires_at FROM app.daily_message($1,$2,now())");
            cmd.Parameters.AddWithValue(kind);
            cmd.Parameters.AddWithValue(lang);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return Results.NotFound();
            var exp = reader.GetDateTime(2);
            var seconds = Math.Max(0, (int)(exp - DateTime.UtcNow).TotalSeconds);
            context.Response.Headers.CacheControl = $"public, max-age={seconds}";
            return Results.Ok(new { day = reader.GetFieldValue<DateOnly>(0), body = reader.GetString(1), expiresAt = exp });
        });

        app.MapPost("/api/v1/daily/card", async (HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var token = AuthSession.TokenHash(context);
            if (token is null) return Results.Unauthorized();

            Guid accountId;
            DateOnly day;
            string card;
            string assetKey;
            bool alreadyDrawn;
            DateTime expiresAt;
            string? aiTitle;
            string? aiMessage;
            string? aiMotto;

            await using (var cmd = db.CreateCommand($"""
                SELECT s.account_id, d.day, d.card, d.asset_key, d.already_drawn, d.expires_at,
                       d.ai_title, d.ai_message, d.ai_motto
                FROM ({AuthSession.Query}) s
                CROSS JOIN LATERAL app.get_daily_card_with_ai(s.account_id, now()) d
                """))
            {
                cmd.Parameters.AddWithValue(token);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                if (!await reader.ReadAsync(ct)) return Results.Unauthorized();

                accountId = reader.GetGuid(0);
                day = reader.GetFieldValue<DateOnly>(1);
                card = reader.GetString(2);
                assetKey = reader.GetString(3);
                alreadyDrawn = reader.GetBoolean(4);
                expiresAt = reader.GetDateTime(5);
                aiTitle = reader.IsDBNull(6) ? null : reader.GetString(6);
                aiMessage = reader.IsDBNull(7) ? null : reader.GetString(7);
                aiMotto = reader.IsDBNull(8) ? null : reader.GetString(8);
            }

            var prettyTitle = FormatCardPretty(card);
            if (!string.IsNullOrWhiteSpace(aiMessage))
            {
                return Results.Ok(new
                {
                    day,
                    card,
                    assetKey,
                    alreadyDrawn,
                    expiresAt,
                    title = string.IsNullOrWhiteSpace(aiTitle) ? prettyTitle : aiTitle,
                    message = aiMessage,
                    motto = aiMotto
                });
            }

            var ai = await RequestDailyAi(db, "daily_card", prettyTitle, "tr", TimeSpan.FromSeconds(12), ct);
            var resolvedTitle = string.IsNullOrWhiteSpace(ai?.Title) ? prettyTitle : ai.Title;
            if (!string.IsNullOrWhiteSpace(ai?.Message))
            {
                await using var saveCmd = db.CreateCommand("SELECT app.save_daily_card_ai($1, $2, $3, $4, $5)");
                saveCmd.Parameters.AddWithValue(accountId);
                saveCmd.Parameters.AddWithValue(day);
                saveCmd.Parameters.AddWithValue(resolvedTitle);
                saveCmd.Parameters.AddWithValue(ai.Message);
                saveCmd.Parameters.AddWithValue((object?)ai.Motto ?? DBNull.Value);
                await saveCmd.ExecuteNonQueryAsync(ct);
            }

            return Results.Ok(new
            {
                day,
                card,
                assetKey,
                alreadyDrawn,
                expiresAt,
                title = resolvedTitle,
                message = ai?.Message,
                motto = ai?.Motto
            });
        });
    }

    private static async Task<string> ResolveIntentionActorKey(HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is not null)
        {
            await using var cmd = db.CreateCommand($"SELECT s.account_id FROM ({AuthSession.Query}) s");
            cmd.Parameters.AddWithValue(token);
            var accountObj = await cmd.ExecuteScalarAsync(ct);
            if (accountObj is Guid accountId)
            {
                return $"u:{accountId:N}";
            }
        }

        var forwarded = context.Request.Headers["X-Forwarded-For"].FirstOrDefault();
        var rawIp = !string.IsNullOrWhiteSpace(forwarded)
            ? forwarded.Split(',')[0].Trim()
            : context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawIp)));
        return $"ip:{hash}";
    }

    private static async Task<DailyAiOutput?> RequestDailyAi(
        NpgsqlDataSource db,
        string kind,
        string param,
        string locale,
        TimeSpan timeout,
        CancellationToken ct)
    {
        Guid reqId;
        await using (var enqCmd = db.CreateCommand("SELECT app.enqueue_daily_ai($1, $2, $3)"))
        {
            enqCmd.Parameters.AddWithValue(kind);
            enqCmd.Parameters.AddWithValue(param);
            enqCmd.Parameters.AddWithValue(locale);
            var idObj = await enqCmd.ExecuteScalarAsync(ct);
            if (idObj is not Guid g) return null;
            reqId = g;
        }

        var deadline = DateTime.UtcNow + timeout;
        while (DateTime.UtcNow < deadline)
        {
            await using (var pollCmd = db.CreateCommand("SELECT status, title, message, motto FROM app.poll_daily_ai($1)"))
            {
                pollCmd.Parameters.AddWithValue(reqId);
                await using var reader = await pollCmd.ExecuteReaderAsync(ct);
                if (await reader.ReadAsync(ct))
                {
                    var status = reader.GetString(0);
                    if (status == "done")
                    {
                        return new DailyAiOutput(
                            reader.IsDBNull(1) ? null : reader.GetString(1),
                            reader.IsDBNull(2) ? null : reader.GetString(2),
                            reader.IsDBNull(3) ? null : reader.GetString(3));
                    }
                    if (status == "failed")
                    {
                        return null;
                    }
                }
            }

            await Task.Delay(150, ct);
        }

        return null;
    }

    private static string FormatCardPretty(string code)
    {
        if (string.IsNullOrWhiteSpace(code)) return "Günün Kartı";
        var idx = code.IndexOf('-');
        var rest = idx >= 0 ? code[(idx + 1)..] : code;
        var lastDash = rest.LastIndexOf('-');
        var part = lastDash >= 0 ? rest[(lastDash + 1)..] : rest;
        var words = part.Split('_', StringSplitOptions.RemoveEmptyEntries);
        if (words.Length == 0) return "Günün Kartı";
        return string.Join(' ', words.Select(w => char.ToUpper(w[0], TrCulture) + w[1..]));
    }
}
