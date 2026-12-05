using Npgsql;

internal static class DailyApi
{
    public static void MapDaily(this WebApplication app)
    {
        app.MapGet("/api/v1/daily/{kind}", async (string kind, string? locale,
            HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            if (locale is not (null or "tr")) return Results.NotFound();
            await using var cmd = db.CreateCommand("SELECT day,body,expires_at FROM app.daily_message($1,$2,now())");
            cmd.Parameters.AddWithValue(kind);
            cmd.Parameters.AddWithValue(locale ?? "tr");
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return Results.NotFound();
            var expiresAt = reader.GetDateTime(2);
            var seconds = Math.Max(0, (int)(expiresAt - DateTime.UtcNow).TotalSeconds);
            context.Response.Headers.CacheControl = $"public, max-age={seconds}";
            return Results.Ok(new { day=reader.GetFieldValue<DateOnly>(0), body=reader.GetString(1), expiresAt });
        });
    }
}
