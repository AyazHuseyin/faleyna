using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Npgsql;

internal static class ProductApi
{
    public static void MapProductApi(this WebApplication app)
    {
        var api = app.MapGroup("/api/v1");
        api.MapGet("/catalog", (int clientVersion, NpgsqlDataSource db, CancellationToken ct) =>
            Catalog(clientVersion, null, db, ct));
        api.MapGet("/catalog/{kind}/advisors", (string kind, int clientVersion, NpgsqlDataSource db, CancellationToken ct) =>
            Catalog(clientVersion, kind, db, ct));
        api.MapGet("/history", History);
        api.MapGet("/readings/{id:guid}", Reading);
        api.MapGet("/notifications/{id:guid}/reading", Reading);
        api.MapPost("/quotes", CreateQuote);
        api.MapPost("/quotes/{id:guid}/confirm", Confirm);
        api.MapPost("/readings/{id:guid}/cancel", Cancel);
    }

    private static async Task<IResult> Catalog(int clientVersion, string? kind, NpgsqlDataSource db, CancellationToken ct)
    {
        if (clientVersion < 1) return Results.BadRequest();
        await using var cmd = db.CreateCommand("""
            SELECT k.code,k.title,a.code,a.display_name,o.amethyst,o.daily_free_slots
            FROM app.kind k JOIN app.offering o ON o.kind=k.code JOIN app.advisor a ON a.code=o.advisor
            WHERE k.enabled AND o.enabled AND k.min_client <= $1 AND ($2::text IS NULL OR k.code=$2)
            ORDER BY k.code,a.code
            """);
        cmd.Parameters.AddWithValue(clientVersion);
        cmd.Parameters.Add(new NpgsqlParameter { NpgsqlDbType=NpgsqlTypes.NpgsqlDbType.Text, Value=(object?)kind ?? DBNull.Value });
        var rows = new List<Offer>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            rows.Add(new(reader.GetString(0),reader.GetString(1),reader.GetString(2),reader.GetString(3),reader.GetInt32(4),reader.GetInt32(5)));
        if (kind is not null && rows.Count == 0)
            return Results.NotFound(new { code="kind_unavailable", message="Bu deneyim şu anda kullanılamıyor.", catalog="/api/v1/catalog" });
        return Results.Ok(rows);
    }

    private sealed record Offer(string Kind, string Title, string Advisor, string DisplayName, int Amethyst, int DailyFreeSlots);
    internal sealed record QuoteInput(string Kind,string Advisor);
    internal sealed record Confirmation(Guid RequestKey,string? Note,string[]? Cards);

    private static async Task<IResult> CreateQuote(QuoteInput input,HttpContext context,NpgsqlDataSource db,CancellationToken ct)
    {
        var token=Token(context);
        if (token is null) return Results.Unauthorized();
        if (input.Kind is not ("dream" or "tarot") || string.IsNullOrWhiteSpace(input.Advisor) || input.Advisor.Length>100)
            return Results.UnprocessableEntity(new {code="kind_unavailable"});
        await using var cmd=db.CreateCommand($"SELECT q.id,q.amount,q.expires_at FROM ({SessionQuery}) s CROSS JOIN LATERAL app.make_quote(s.account_id,$2,$3) q");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(input.Kind);
        cmd.Parameters.AddWithValue(input.Advisor);
        await using var reader=await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
        return Results.Ok(new {id=reader.GetGuid(0),amount=reader.GetInt64(1),expiresAt=reader.GetDateTime(2)});
    }

    private static async Task<IResult> Confirm(Guid id,Confirmation input,HttpContext context,NpgsqlDataSource db,CancellationToken ct)
    {
        var token=Token(context);
        if (token is null) return Results.Unauthorized();
        if (input.RequestKey==Guid.Empty || input.Note?.Length>4000 || input.Cards?.Length>3) return Results.BadRequest();
        await using var cmd=db.CreateCommand($"SELECT app.confirm_input(s.account_id,$2,$3,$4,$5) FROM ({SessionQuery}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(id);
        cmd.Parameters.AddWithValue(input.RequestKey);
        cmd.Parameters.AddWithValue(input.Note ?? "");
        cmd.Parameters.AddWithValue(input.Cards ?? Array.Empty<string>());
        var result=await cmd.ExecuteScalarAsync(ct);
        if (result is null) return Results.Unauthorized();
        return result is Guid readingId ? Results.Ok(new {readingId}) : Results.StatusCode(410);
    }

    private static async Task<IResult> Cancel(Guid id,HttpContext context,NpgsqlDataSource db,CancellationToken ct)
    {
        var token=Token(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd=db.CreateCommand($"SELECT app.cancel_reading(s.account_id,$2) FROM ({SessionQuery}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(id);
        var result=await cmd.ExecuteScalarAsync(ct);
        if (result is null) return Results.Unauthorized();
        return result is true ? Results.NoContent() : Results.NotFound();
    }

    // Both direct and notification links resolve through the current account's active session.
    private static byte[]? Token(HttpContext context)
    {
        context.Response.Headers.CacheControl = "private, no-store";
        var header = context.Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)) return null;
        var token = header[7..];
        return token.Length is >= 32 and <= 256 ? SHA256.HashData(Encoding.UTF8.GetBytes(token)) : null;
    }

    private const string SessionQuery = """
        SELECT account_id FROM app.session WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now()
        """;
    private const string Ready = "r.state='complete' AND r.ready_at<=now() AND x.reading_id IS NOT NULL";

    private static async Task<IResult> Reading(Guid id, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = Token(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand($"""
            SELECT r.id, CASE WHEN {Ready} THEN 'complete' WHEN r.state='complete' THEN 'processing' ELSE r.state END,
                CASE WHEN {Ready} THEN x.body::text END
            FROM ({SessionQuery}) s LEFT JOIN app.reading r ON r.owner_id=s.account_id AND r.id=$2
            LEFT JOIN app.result x ON x.reading_id=r.id
            """);
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(id);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
        if (reader.IsDBNull(0)) return Results.NotFound();
        return Results.Ok(new { id, state=reader.GetString(1),
            result=reader.IsDBNull(2) ? (JsonElement?)null : JsonSerializer.Deserialize<JsonElement>(reader.GetString(2)) });
    }

    private static async Task<IResult> History(DateTimeOffset? before, Guid? beforeId, int? limit,
        HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = Token(context);
        if (token is null) return Results.Unauthorized();
        if (limit is < 1 or > 100 || before.HasValue != beforeId.HasValue) return Results.BadRequest();
        await using var cmd = db.CreateCommand($"""
            SELECT h.id,h.kind,h.created_at FROM ({SessionQuery}) s LEFT JOIN LATERAL (
                SELECT r.id,r.kind,r.created_at FROM app.reading r JOIN app.result x ON x.reading_id=r.id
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
            if (!reader.IsDBNull(0)) rows.Add(new { id=reader.GetGuid(0), kind=reader.GetString(1), createdAt=reader.GetDateTime(2) });
        } while (await reader.ReadAsync(ct));
        return Results.Ok(rows);
    }
}
