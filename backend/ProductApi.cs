using System.Text.Json;
using Microsoft.AspNetCore.Http.Features;
using Npgsql;

internal static class ProductApi
{
    public static void MapProductApi(this WebApplication app)
    {
        var api = app.MapGroup("/api/v1");
        api.MapGet("/app/version", AppVersion);
        api.MapGet("/catalog", (int clientVersion, NpgsqlDataSource db, CancellationToken ct) =>
            Catalog(clientVersion, null, db, ct));
        api.MapGet("/catalog/{kind}/advisors", (string kind, int clientVersion, NpgsqlDataSource db, CancellationToken ct) =>
            Catalog(clientVersion, kind, db, ct));
        api.MapGet("/catalog/decks/{deck}/cards", DeckCards);
        // Released Android clients also request this path; keep both routes equivalent.
        api.MapGet("/decks/{deck}/cards", DeckCards);
        api.MapGet("/history", History);
        api.MapGet("/notifications", Notifications);
        api.MapGet("/readings/pending", PendingReadings);
        api.MapGet("/readings/{id:guid}", Reading);
        api.MapPost("/readings/{id:guid}/read", MarkRead);
        api.MapPost("/readings/{id:guid}/like", SetLiked);
        api.MapDelete("/readings/{id:guid}", DeleteReading);
        api.MapGet("/notifications/{id:guid}/reading", Reading);
        api.MapPost("/quotes", CreateQuote);
        api.MapPost("/quotes/{id:guid}/confirm", Confirm);
        api.MapPost("/quotes/{id:guid}/confirm-coffee", ConfirmCoffee);
        api.MapPost("/quotes/{id:guid}/confirm-palm", ConfirmPalm);
        api.MapPost("/readings/{id:guid}/cancel", Cancel);
        api.MapGet("/wallet", GetWallet);
        api.MapGet("/wallet/quota", GetQuota);
        api.MapPost("/wallet/ad-reward", RecordAdReward);
    }

    private static async Task<IResult> Catalog(int clientVersion, string? kind, NpgsqlDataSource db, CancellationToken ct)
    {
        if (clientVersion < 1) return Results.BadRequest();
        await using var cmd = db.CreateCommand("""
            SELECT k.code,k.title,a.code,a.display_name,o.amethyst,o.daily_free_slots,ap.bio
            FROM app.kind k
            JOIN app.offering o ON o.kind=k.code
            JOIN app.advisor a ON a.code=o.advisor
            LEFT JOIN app.advisor_profile ap ON ap.advisor=a.code
            WHERE k.enabled AND o.enabled AND k.min_client <= $1 AND ($2::text IS NULL OR k.code=$2)
            ORDER BY k.code,o.amethyst,a.code
            """);
        cmd.Parameters.AddWithValue(clientVersion);
        cmd.Parameters.Add(new NpgsqlParameter { NpgsqlDbType=NpgsqlTypes.NpgsqlDbType.Text, Value=(object?)kind ?? DBNull.Value });
        var rows = new List<Offer>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            rows.Add(new(reader.GetString(0),reader.GetString(1),reader.GetString(2),reader.GetString(3),reader.GetInt32(4),reader.GetInt32(5),reader.IsDBNull(6)?null:reader.GetString(6)));
        if (kind is not null && rows.Count == 0)
            return Results.NotFound(new { code="kind_unavailable", message="Bu deneyim şu anda kullanılamıyor.", catalog="/api/v1/catalog" });
        return Results.Ok(rows);
    }

    private sealed record DeckCard(string Code, string AssetKey, string Title);

    private static string FormatCardTitle(string code)
    {
        var idx = code.IndexOf('-');
        if (idx < 0) return code;
        var num = code[..idx];
        var rest = code[(idx + 1)..];
        var last = rest.Contains('-') ? rest[(rest.LastIndexOf('-') + 1)..] : rest;
        var pretty = string.Join(' ', last.Split('_', StringSplitOptions.RemoveEmptyEntries)
            .Select(w => char.ToUpperInvariant(w[0]) + w[1..]));
        return $"{num} · {pretty}";
    }

    private static async Task<IResult> DeckCards(string deck, NpgsqlDataSource db, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(deck) || deck.Length > 64) return Results.BadRequest();
        await using var cmd = db.CreateCommand("SELECT code, asset_key FROM app.deck_cards($1)");
        cmd.Parameters.AddWithValue(deck.Trim());
        var rows = new List<DeckCard>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var code = reader.GetString(0);
            rows.Add(new DeckCard(code, reader.GetString(1), FormatCardTitle(code)));
        }
        return rows.Count == 0 ? Results.NotFound() : Results.Ok(rows);
    }

    private sealed record Offer(string Kind, string Title, string Advisor, string DisplayName, int Amethyst, int DailyFreeSlots, string? Bio = null);
    internal sealed record QuoteInput(string Kind,string Advisor, int? CardCount = null);
    internal sealed record Confirmation(Guid RequestKey,string? Note,string[]? Cards, ChartInput? Chart,
        SolarReturnInput? SolarReturn, TransitInput? Transit, CompatibilityInput? Compatibility);
    internal sealed record LikeInput(bool Liked);
    internal sealed record AdRewardInput(string Network, string EventId, long Amount);

    private static async Task<IResult> CreateQuote(QuoteInput input,HttpContext context,NpgsqlDataSource db,CancellationToken ct)
    {
        var token=AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        if (input.Kind is not ("coffee" or "tarot" or "dream" or "natal" or "solar" or "transit" or "compatibility"
                or "palm" or "katina" or "iskambil" or "angel" or "numerology" or "career_astro" or "lunar" or "karmic")
            || string.IsNullOrWhiteSpace(input.Advisor) || input.Advisor.Length>100)
            return Results.UnprocessableEntity(new {code="kind_unavailable"});
        if (input.CardCount.HasValue && (input.Kind != "katina" || input.CardCount is not (1 or 3 or 7))) return Results.BadRequest();
        var function = input.CardCount.HasValue ? "app.make_katina_quote(s.account_id,$2,$3)" : "app.make_quote(s.account_id,$2,$3)";
        await using var cmd=db.CreateCommand($"SELECT q.id,q.amount,q.expires_at FROM ({AuthSession.Query}) s CROSS JOIN LATERAL {function} q");
        cmd.Parameters.AddWithValue(token);
        if (!input.CardCount.HasValue) cmd.Parameters.AddWithValue(input.Kind);
        cmd.Parameters.AddWithValue(input.Advisor);
        if (input.CardCount.HasValue) cmd.Parameters.AddWithValue(input.CardCount.Value);
        await using var reader=await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
        return Results.Ok(new {id=reader.GetGuid(0),amount=reader.GetInt64(1),expiresAt=reader.GetDateTime(2)});
    }

    private static async Task<IResult> Confirm(Guid id,Confirmation input,HttpContext context,NpgsqlDataSource db,CancellationToken ct)
    {
        var token=AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        if (input.RequestKey==Guid.Empty || input.Note?.Length>4000 || input.Cards?.Length>3) return Results.BadRequest();
        int chartCount = (input.Chart is not null ? 1 : 0) + (input.SolarReturn is not null ? 1 : 0) +
                         (input.Transit is not null ? 1 : 0) + (input.Compatibility is not null ? 1 : 0);
        if (chartCount > 1) return Results.BadRequest();
        var sql=chartCount == 0 ? "app.confirm_input(s.account_id,$2,$3,$4,$5)" : "app.confirm_chart(s.account_id,$2,$3,$4::jsonb)";
        await using var cmd=db.CreateCommand($"SELECT {sql} FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(id);
        cmd.Parameters.AddWithValue(input.RequestKey);
        if(chartCount == 0){
            cmd.Parameters.AddWithValue(input.Note ?? "");
            cmd.Parameters.AddWithValue(input.Cards ?? Array.Empty<string>());
        } else {
            if(input.Note is not null || input.Cards?.Length>0) return Results.BadRequest();
            try {
                string payload = input.Chart is not null ? JsonSerializer.Serialize(AstroChart.Calculate(input.Chart))
                    : input.SolarReturn is not null ? JsonSerializer.Serialize(AstroChart.CalculateSolarReturn(input.SolarReturn))
                    : input.Transit is not null ? JsonSerializer.Serialize(AstroChart.CalculateTransit(input.Transit))
                    : JsonSerializer.Serialize(AstroChart.CalculateCompatibility(input.Compatibility!));
                cmd.Parameters.AddWithValue(payload);
            }
            catch(ArgumentException e){return Results.BadRequest(new {code=e.Message});}
        }
        var result=await cmd.ExecuteScalarAsync(ct);
        if (result is null) return Results.Unauthorized();
        return result is Guid readingId ? Results.Ok(new {readingId}) : Results.StatusCode(410);
    }

    private static async Task<IResult> ConfirmPalm(Guid id, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var size = context.Features.Get<IHttpMaxRequestBodySizeFeature>();
        if (size is { IsReadOnly: false }) size.MaxRequestBodySize = 3 * 1024 * 1024;
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        if (!context.Request.HasFormContentType) return Results.BadRequest();
        var form = await context.Request.ReadFormAsync(ct);
        if (!Guid.TryParse(form["requestKey"], out var requestKey) || requestKey == Guid.Empty) return Results.BadRequest();
        var file = form.Files.GetFile("photo1");
        if (file is null || form.Files.Count != 1 || file.Length is < 4 or > 2_097_152)
            return Results.UnprocessableEntity(new { code = "invalid_photo" });
        await using var stream = new MemoryStream((int)file.Length);
        await file.CopyToAsync(stream, ct);
        var photo = CoffeePhoto.ForProvider(stream.ToArray());
        if (photo is null) return Results.UnprocessableEntity(new { code = "invalid_photo" });
        await using var cmd = db.CreateCommand($"SELECT app.confirm_palm(s.account_id,$2,$3,$4) FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(id);
        cmd.Parameters.AddWithValue(requestKey);
        cmd.Parameters.AddWithValue(photo);
        var result = await cmd.ExecuteScalarAsync(ct);
        if (result is null) return Results.Unauthorized();
        return result is Guid readingId ? Results.Ok(new { readingId }) : Results.StatusCode(410);
    }

    private static async Task<IResult> ConfirmCoffee(Guid id, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var sizeFeature = context.Features.Get<IHttpMaxRequestBodySizeFeature>();
        if (sizeFeature is { IsReadOnly: false }) sizeFeature.MaxRequestBodySize = 7 * 1024 * 1024;
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        if (!context.Request.HasFormContentType) return Results.BadRequest();
        var form = await context.Request.ReadFormAsync(ct);
        if (!Guid.TryParse(form["requestKey"], out var requestKey) || requestKey == Guid.Empty) return Results.BadRequest();
        var note = form["note"].ToString();
        if (note.Length > 4000) return Results.BadRequest();
        var cleaned = new byte[3][];
        for (int i = 0; i < 3; i++)
        {
            var file = form.Files.GetFile($"photo{i + 1}");
            if (file is null || file.Length is < 4 or > 2_097_152) return Results.UnprocessableEntity(new { code = "invalid_photo" });
            await using var ms = new MemoryStream((int)file.Length);
            await file.CopyToAsync(ms, ct);
            var safe = CoffeePhoto.ForProvider(ms.ToArray());
            if (safe is null) return Results.UnprocessableEntity(new { code = "invalid_photo" });
            cleaned[i] = safe;
        }
        await using var cmd = db.CreateCommand($"SELECT app.confirm_coffee(s.account_id,$2,$3,$4,$5,$6,$7) FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(id);
        cmd.Parameters.AddWithValue(requestKey);
        cmd.Parameters.AddWithValue(note);
        cmd.Parameters.AddWithValue(cleaned[0]);
        cmd.Parameters.AddWithValue(cleaned[1]);
        cmd.Parameters.AddWithValue(cleaned[2]);
        var result = await cmd.ExecuteScalarAsync(ct);
        if (result is null) return Results.Unauthorized();
        return result is Guid readingId ? Results.Ok(new { readingId }) : Results.StatusCode(410);
    }

    private static async Task<IResult> Cancel(Guid id,HttpContext context,NpgsqlDataSource db,CancellationToken ct)
    {
        var token=AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd=db.CreateCommand($"SELECT app.cancel_reading(s.account_id,$2) FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(id);
        var result=await cmd.ExecuteScalarAsync(ct);
        if (result is null) return Results.Unauthorized();
        return result is true ? Results.NoContent() : Results.NotFound();
    }

    private const string Ready = "r.state='complete' AND r.ready_at<=now() AND x.reading_id IS NOT NULL";

    private static async Task<IResult> Reading(Guid id, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand($"""
            SELECT r.id, CASE WHEN {Ready} THEN 'complete' WHEN r.state='complete' THEN 'processing' ELSE r.state END,
                CASE WHEN {Ready} THEN x.body::text END, r.read_at, r.liked, r.ready_at,
                r.kind, r.advisor
            FROM ({AuthSession.Query}) s LEFT JOIN app.reading r ON r.owner_id=s.account_id AND r.id=$2
            LEFT JOIN app.result x ON x.reading_id=r.id
            """);
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(id);
        string state;
        string? bodyJson, advisor, kind;
        DateTime? readAt;
        DateTime readyAt;
        bool? liked;
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
        {
            if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
            if (reader.IsDBNull(0)) return Results.NotFound();
            state = reader.GetString(1);
            bodyJson = reader.IsDBNull(2) ? null : reader.GetString(2);
            readAt = reader.IsDBNull(3) ? null : reader.GetDateTime(3);
            liked = reader.IsDBNull(4) ? null : reader.GetBoolean(4);
            readyAt = reader.GetDateTime(5);
            kind = reader.IsDBNull(6) ? null : reader.GetString(6);
            advisor = reader.IsDBNull(7) ? null : reader.GetString(7);
        }

        string[] cards = [];
        JsonElement? chart = null;
        await using (var extCmd = db.CreateCommand($"SELECT e.cards, e.chart::text FROM ({AuthSession.Query}) s CROSS JOIN LATERAL app.reading_extras(s.account_id, $2) e"))
        {
            extCmd.Parameters.AddWithValue(token);
            extCmd.Parameters.AddWithValue(id);
            await using var ext = await extCmd.ExecuteReaderAsync(ct);
            if (await ext.ReadAsync(ct))
            {
                cards = ext.IsDBNull(0) ? [] : ext.GetFieldValue<string[]>(0);
                if (state == "complete" && !ext.IsDBNull(1))
                    chart = JsonSerializer.Deserialize<JsonElement>(ext.GetString(1));
            }
        }

        return Results.Ok(new {
            id,
            kind,
            advisor,
            state,
            result=bodyJson is null ? (JsonElement?)null : JsonSerializer.Deserialize<JsonElement>(bodyJson),
            cards,
            chart,
            readAt,
            liked,
            readyAt
        });
    }

    private static async Task<IResult> PendingReadings(HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand($"""
            SELECT p.id,p.kind,p.advisor,p.state,p.created_at,p.ready_at
            FROM ({AuthSession.Query}) s LEFT JOIN LATERAL app.pending_readings(s.account_id) p ON true
            """);
        cmd.Parameters.AddWithValue(token);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
        var rows = new List<object>();
        do {
            if (!reader.IsDBNull(0))
                rows.Add(new { id = reader.GetGuid(0), kind = reader.GetString(1), advisor = reader.IsDBNull(2) ? null : reader.GetString(2),
                    state = reader.GetString(3), createdAt = reader.GetDateTime(4), readyAt = reader.GetDateTime(5) });
        } while (await reader.ReadAsync(ct));
        return Results.Ok(rows);
    }

    private static async Task<IResult> MarkRead(Guid id, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand($"SELECT app.mark_reading_read(s.account_id,$2) FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(id);
        var res = await cmd.ExecuteScalarAsync(ct);
        if (res is null) return Results.Unauthorized();
        return res is true ? Results.NoContent() : Results.NotFound();
    }

    private static async Task<IResult> SetLiked(Guid id, LikeInput input, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand($"SELECT app.set_reading_liked(s.account_id,$2,$3) FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(id);
        cmd.Parameters.AddWithValue(input.Liked);
        var res = await cmd.ExecuteScalarAsync(ct);
        if (res is null) return Results.Unauthorized();
        return res is true ? Results.NoContent() : Results.NotFound();
    }

    private static async Task<IResult> DeleteReading(Guid id, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand($"SELECT app.delete_reading(s.account_id,$2) FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(id);
        var res = await cmd.ExecuteScalarAsync(ct);
        if (res is null) return Results.Unauthorized();
        return res is true ? Results.NoContent() : Results.NotFound();
    }

    private static async Task<IResult> Notifications(HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        int unreadCount = 0;
        await using (var uc = db.CreateCommand($"SELECT app.unread_count(s.account_id) FROM ({AuthSession.Query}) s"))
        {
            uc.Parameters.AddWithValue(token);
            var scalar = await uc.ExecuteScalarAsync(ct);
            if (scalar is null) return Results.Unauthorized();
            unreadCount = Convert.ToInt32(scalar);
        }
        await using var cmd = db.CreateCommand($"""
            SELECT n.reading_id,n.kind,n.advisor,n.state,n.title,n.ready_at,n.read_at,n.created_at
            FROM ({AuthSession.Query}) s CROSS JOIN LATERAL app.notifications_list(s.account_id,20) n
            """);
        cmd.Parameters.AddWithValue(token);
        var items = new List<object>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            items.Add(new {
                readingId = reader.GetGuid(0),
                kind = reader.GetString(1),
                advisor = reader.IsDBNull(2) ? null : reader.GetString(2),
                state = reader.GetString(3),
                title = reader.IsDBNull(4) ? null : reader.GetString(4),
                readyAt = reader.GetDateTime(5),
                readAt = reader.IsDBNull(6) ? (DateTime?)null : reader.GetDateTime(6),
                createdAt = reader.GetDateTime(7)
            });
        }
        return Results.Ok(new { unreadCount, items });
    }

    private static async Task<IResult> GetQuota(HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand($"""
            SELECT q.kind,q.daily_free_slots,q.used_today,q.remaining_today,q.resets_at
            FROM ({AuthSession.Query}) s CROSS JOIN LATERAL app.quota_status(s.account_id,'coffee') q
            """);
        cmd.Parameters.AddWithValue(token);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
        return Results.Ok(new {
            kind = reader.GetString(0),
            dailyFreeSlots = reader.GetInt32(1),
            usedToday = reader.GetInt32(2),
            remainingToday = reader.GetInt32(3),
            resetsAt = reader.GetDateTime(4)
        });
    }

    private static async Task<IResult> History(DateTimeOffset? before, Guid? beforeId, int? limit,
        HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        if (limit is < 1 or > 100 || before.HasValue != beforeId.HasValue) return Results.BadRequest();
        await using var cmd = db.CreateCommand($"""
            SELECT h.id,h.kind,h.created_at,h.read_at,h.liked,h.advisor,h.title FROM ({AuthSession.Query}) s LEFT JOIN LATERAL (
                SELECT r.id,r.kind,r.created_at,r.read_at,r.liked,r.advisor,x.body->>'title' AS title FROM app.reading r JOIN app.result x ON x.reading_id=r.id
                WHERE r.owner_id=s.account_id AND {Ready} AND (r.created_at,r.id)<($2,$3)
                ORDER BY r.created_at DESC,r.id DESC LIMIT $4
            ) h ON true ORDER BY h.created_at DESC,h.id DESC
            """);
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(before?.UtcDateTime ?? DateTime.SpecifyKind(DateTime.MaxValue,DateTimeKind.Utc));
        cmd.Parameters.AddWithValue(beforeId ?? Guid.Parse("ffffffff-ffff-ffff-ffff-ffffffffffff"));
        cmd.Parameters.AddWithValue(limit ?? 20);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
        var rows = new List<object>();
        do {
            if (!reader.IsDBNull(0)) rows.Add(new { id=reader.GetGuid(0), kind=reader.GetString(1), createdAt=reader.GetDateTime(2),
                readAt=reader.IsDBNull(3) ? (DateTime?)null : reader.GetDateTime(3), liked=reader.IsDBNull(4) ? (bool?)null : reader.GetBoolean(4),
                advisor=reader.IsDBNull(5) ? null : reader.GetString(5), title=reader.IsDBNull(6) ? null : reader.GetString(6) });
        } while (await reader.ReadAsync(ct));
        return Results.Ok(rows);
    }

    private static async Task<IResult> GetWallet(HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var balCmd = db.CreateCommand($"""
            SELECT p.available,p.held FROM ({AuthSession.Query}) s CROSS JOIN LATERAL app.get_profile(s.account_id) p
            """);
        balCmd.Parameters.AddWithValue(token);
        long available, held;
        await using (var r = await balCmd.ExecuteReaderAsync(ct))
        {
            if (!await r.ReadAsync(ct)) return Results.Unauthorized();
            available = r.GetInt64(0);
            held = r.GetInt64(1);
        }
        await using var ledCmd = db.CreateCommand($"""
            SELECT l.operation,l.available_delta,l.held_delta,l.reason,l.created_at
            FROM ({AuthSession.Query}) s CROSS JOIN LATERAL app.wallet_ledger(s.account_id,30) l
            """);
        ledCmd.Parameters.AddWithValue(token);
        var entries = new List<object>();
        await using var lr = await ledCmd.ExecuteReaderAsync(ct);
        while (await lr.ReadAsync(ct))
            entries.Add(new { operation = lr.GetGuid(0), availableDelta = lr.GetInt64(1), heldDelta = lr.GetInt64(2),
                reason = lr.GetString(3), createdAt = lr.GetDateTime(4) });
        return Results.Ok(new { available, held, ledger = entries });
    }

    private static async Task<IResult> RecordAdReward(AdRewardInput input, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand($"SELECT app.record_ad_reward(s.account_id,$2,$3,$4) FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(input.Network ?? "");
        cmd.Parameters.AddWithValue(input.EventId ?? "");
        cmd.Parameters.AddWithValue(input.Amount);
        var credited = await cmd.ExecuteScalarAsync(ct);
        if (credited is null) return Results.Unauthorized();
        return Results.Ok(new { credited = credited is true });
    }

    private static IResult AppVersion(string? platform, IConfiguration config, HttpContext context)
    {
        var p = platform?.Trim().ToLowerInvariant();
        if (p is not ("android" or "ios")) return Results.BadRequest();

        context.Response.Headers.CacheControl = "no-store";
        var (minKey, latestKey, urlKey, defaultMin, defaultLatest, defaultUrl) = p == "android"
            ? ("App:MinVersionAndroid", "App:LatestVersionAndroid", "App:StoreUrlAndroid", 69, 69, "https://play.google.com/store/apps/details?id=com.faleyna")
            : ("App:MinVersionIos", "App:LatestVersionIos", "App:StoreUrlIos", 1, 1, "https://faleyna.com");

        var minVersionCode = config.GetValue<int?>(minKey) ?? defaultMin;
        var latestVersionCode = config.GetValue<int?>(latestKey) ?? defaultLatest;
        if (p == "android")
        {
            latestVersionCode = Math.Max(latestVersionCode, minVersionCode);
            minVersionCode = latestVersionCode;
        }
        var storeUrl = string.IsNullOrWhiteSpace(config[urlKey]) ? defaultUrl : config[urlKey]!.Trim();
        var message = string.IsNullOrWhiteSpace(config["App:UpdateMessage"])
            ? "Faleyna’nın yeni sürümü hazır. Devam etmek için lütfen uygulamayı mağazadan güncelleyin."
            : config["App:UpdateMessage"]!.Trim();

        return Results.Ok(new { platform = p, minVersionCode, latestVersionCode, storeUrl, message });
    }
}
