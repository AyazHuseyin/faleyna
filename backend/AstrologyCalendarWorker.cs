using System.Text.Json;
using Npgsql;
using NpgsqlTypes;

internal sealed class AstrologyCalendarWorker(ReadingRouter provider, NpgsqlDataSource db, ILogger<AstrologyCalendarWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        var pulse = new JobPulse("calendar");
        while (!stop.IsCancellationRequested)
        {
            try
            {
                var processed = await ProcessOne(stop);
                pulse.Touch();
                if (!processed) await Task.Delay(TimeSpan.FromSeconds(15), stop);
            }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { break; }
            catch (Exception error)
            {
                log.LogWarning("Astrology calendar processing failed: {ErrorType}", error.GetType().Name);
                await Task.Delay(TimeSpan.FromSeconds(15), stop);
            }
        }
    }

    private async Task<bool> ProcessOne(CancellationToken stop)
    {
        Guid week;
        DateOnly day;
        int attempt;
        string birthJson;
        await using (var command = db.CreateCommand("SELECT week_id, day, birth_chart, attempt FROM app.claim_astrology_calendar_day()"))
        await using (var reader = await command.ExecuteReaderAsync(stop))
        {
            if (!await reader.ReadAsync(stop)) return false;
            week = reader.GetGuid(0);
            day = reader.GetFieldValue<DateOnly>(1);
            birthJson = reader.GetString(2);
            attempt = reader.GetInt32(3);
        }

        string? title = null;
        string? message = null;
        string? factsJson = null;
        try
        {
            var birth = JsonSerializer.Deserialize<ChartInput>(birthJson) ?? throw new ArgumentException("birth_missing");
            var facts = AstroChart.CalculateTransit(new TransitInput(birth, day, day));
            factsJson = JsonSerializer.Serialize(facts);
            using var document = JsonDocument.Parse(factsJson);
            var material = new ReadingMaterial(
                Kind: "astrology_calendar", Version: 1,
                Instruction: $"Kişinin doğum haritası ve {day:yyyy-MM-dd} günü için verilen transit açılarını kullanarak bu güne özel sıcak bir Türkçe yorum yaz. Yalnızca verilen açıları kullan, olmayan konum veya süreleri uydurma. Kesin gelecek iddiası kurma. Açık, somut ve nazik bir öneriyle bitir.",
                Note: null, Cards: [], Chart: document.RootElement.Clone());
            var result = await provider.Read(material, stop);
            title = result?.Title;
            message = result?.Message;
        }
        catch (OperationCanceledException) when (stop.IsCancellationRequested) { throw; }
        catch (Exception error) { log.LogWarning("Astrology calendar generation failed: {ErrorType}", error.GetType().Name); }

        await using var finish = db.CreateCommand("SELECT app.finish_astrology_calendar_day($1,$2,$3,$4,$5,$6)");
        finish.Parameters.AddWithValue(week);
        finish.Parameters.AddWithValue(day);
        finish.Parameters.AddWithValue(attempt);
        finish.Parameters.AddWithValue(NpgsqlDbType.Jsonb, (object?)factsJson ?? DBNull.Value);
        finish.Parameters.AddWithValue(NpgsqlDbType.Text, (object?)title ?? DBNull.Value);
        finish.Parameters.AddWithValue(NpgsqlDbType.Text, (object?)message ?? DBNull.Value);
        await finish.ExecuteScalarAsync(stop);
        return true;
    }
}
