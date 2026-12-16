using System.Text.Json;
using Npgsql;
using NpgsqlTypes;

internal static class AstrologyCalendarApi
{
    private sealed record PurchaseRequest(Guid RequestId, ChartInput? Birth);

    public static void MapAstrologyCalendar(this WebApplication app)
    {
        app.MapPost("/api/v1/astrology-calendar/weeks", async (PurchaseRequest input, HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var token = AuthSession.TokenHash(context);
            if (token is null) return Results.Unauthorized();
            if (input.RequestId == Guid.Empty || input.Birth is null || input.Birth.Time is null)
                return Results.BadRequest(new { message = "Doğum tarihi, saati ve yeri gerekli." });
            try
            {
                AstroChart.Calculate(input.Birth);
            }
            catch (Exception error) when (error is ArgumentException or OverflowException)
            {
                return Results.BadRequest(new { message = "Doğum bilgilerini kontrol et." });
            }

            await using var cmd = db.CreateCommand($"""
                SELECT p.status, p.week_id, p.available FROM ({AuthSession.Query}) s
                CROSS JOIN LATERAL app.purchase_astrology_week(s.account_id, $2, $3) p
                """);
            cmd.Parameters.AddWithValue(token);
            cmd.Parameters.AddWithValue(input.RequestId);
            cmd.Parameters.AddWithValue(NpgsqlDbType.Jsonb, JsonSerializer.Serialize(input.Birth));
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
            var status = reader.GetString(0);
            if (status == "insufficient") return Results.Json(new { code = "insufficient_balance", message = "100 Ametist gerekli." }, statusCode: 402);
            if (status == "unauthorized") return Results.Unauthorized();
            return Results.Ok(new { status, weekId = reader.GetGuid(1), available = reader.GetInt64(2) });
        });

        app.MapGet("/api/v1/astrology-calendar/weeks", async (HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var token = AuthSession.TokenHash(context);
            if (token is null) return Results.Unauthorized();
            await using var cmd = db.CreateCommand($"""
                SELECT w.id, w.start_day, w.end_day FROM ({AuthSession.Query}) s
                CROSS JOIN LATERAL app.astrology_calendar_weeks(s.account_id) w
                """);
            cmd.Parameters.AddWithValue(token);
            var weeks = new List<object>();
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                weeks.Add(new { id = reader.GetGuid(0), startDay = reader.GetFieldValue<DateOnly>(1), endDay = reader.GetFieldValue<DateOnly>(2) });
            return Results.Ok(weeks);
        });

        app.MapGet("/api/v1/astrology-calendar/unread-count", async (HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var token = AuthSession.TokenHash(context);
            if (token is null) return Results.Unauthorized();
            await using var cmd = db.CreateCommand($"""
                SELECT app.astrology_calendar_unread_count(s.account_id) FROM ({AuthSession.Query}) s
                """);
            cmd.Parameters.AddWithValue(token);
            var scalar = await cmd.ExecuteScalarAsync(ct);
            if (scalar is null || scalar is DBNull) return Results.Unauthorized();
            return Results.Ok(new { unreadCount = Convert.ToInt32(scalar) });
        });

        app.MapGet("/api/v1/astrology-calendar/weeks/{weekId:guid}/days", async (Guid weekId, HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var token = AuthSession.TokenHash(context);
            if (token is null) return Results.Unauthorized();
            await using var cmd = db.CreateCommand($"""
                SELECT d.day, d.status, d.title, d.message FROM ({AuthSession.Query}) s
                CROSS JOIN LATERAL app.astrology_calendar_days(s.account_id, $2) d
                """);
            cmd.Parameters.AddWithValue(token);
            cmd.Parameters.AddWithValue(weekId);
            var days = new List<object>();
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                days.Add(new { day = reader.GetFieldValue<DateOnly>(0), status = reader.GetString(1), title = reader.IsDBNull(2) ? null : reader.GetString(2), message = reader.IsDBNull(3) ? null : reader.GetString(3) });
            return Results.Ok(days);
        });

        app.MapPost("/api/v1/astrology-calendar/weeks/{weekId:guid}/days/{day}/read", async (Guid weekId, DateOnly day, HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var token = AuthSession.TokenHash(context);
            if (token is null) return Results.Unauthorized();
            await using var cmd = db.CreateCommand($"""
                SELECT app.mark_astrology_calendar_read(s.account_id, $2, $3) FROM ({AuthSession.Query}) s
                """);
            cmd.Parameters.AddWithValue(token);
            cmd.Parameters.AddWithValue(weekId);
            cmd.Parameters.AddWithValue(day);
            var result = await cmd.ExecuteScalarAsync(ct);
            if (result is null) return Results.Unauthorized();
            return result is true ? Results.NoContent() : Results.NotFound();
        });

        app.MapPost("/api/v1/astrology-calendar/weeks/{weekId:guid}/days/{day}/retry", async (Guid weekId, DateOnly day, HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var token = AuthSession.TokenHash(context);
            if (token is null) return Results.Unauthorized();
            await using var cmd = db.CreateCommand($"""
                SELECT app.retry_astrology_calendar_day(s.account_id, $2, $3) FROM ({AuthSession.Query}) s
                """);
            cmd.Parameters.AddWithValue(token);
            cmd.Parameters.AddWithValue(weekId);
            cmd.Parameters.AddWithValue(day);
            var result = await cmd.ExecuteScalarAsync(ct);
            if (result is null) return Results.Unauthorized();
            return result is true ? Results.Ok(new { status = "pending" }) : Results.Conflict(new { message = "Yorum şu anda yeniden başlatılamıyor." });
        });
    }
}
