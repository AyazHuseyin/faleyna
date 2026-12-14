using System.Globalization;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Npgsql;

internal sealed class DailyHoroscopeWorker(
    ReadingRouter provider,
    NpgsqlDataSource db,
    ILogger<DailyHoroscopeWorker> log) : BackgroundService
{
    private static readonly IReadOnlyDictionary<string, string> SignNames = new Dictionary<string, string>
    {
        ["koc"] = "Koç",
        ["boga"] = "Boğa",
        ["ikizler"] = "İkizler",
        ["yengec"] = "Yengeç",
        ["aslan"] = "Aslan",
        ["basak"] = "Başak",
        ["terazi"] = "Terazi",
        ["akrep"] = "Akrep",
        ["yay"] = "Yay",
        ["oglak"] = "Oğlak",
        ["kova"] = "Kova",
        ["balik"] = "Balık",
    };

    private static readonly CultureInfo TrCulture = CultureInfo.GetCultureInfo("tr-TR");
    private readonly JobPulse pulse = new("horoscope");

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        log.LogInformation("DailyHoroscopeWorker started");
        await Task.Delay(TimeSpan.FromSeconds(2), stop);
        await EnsureTodayHoroscopes(stop);

        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(15));
        while (await timer.WaitForNextTickAsync(stop))
        {
            await EnsureTodayHoroscopes(stop);
        }
    }

    private async Task EnsureTodayHoroscopes(CancellationToken stop)
    {
        try
        {
            await using var todayCmd = db.CreateCommand("SELECT to_char((now() AT TIME ZONE 'Europe/Istanbul')::date, 'YYYY-MM-DD')");
            var todayStr = (string?)await todayCmd.ExecuteScalarAsync(stop);
            if (string.IsNullOrWhiteSpace(todayStr))
            {
                log.LogWarning("Could not determine Istanbul today date");
                return;
            }
            var today = DateOnly.ParseExact(todayStr, "yyyy-MM-dd", CultureInfo.InvariantCulture);

            var missing = new List<string>();
            await using (var missingCmd = db.CreateCommand("SELECT kind FROM app.missing_daily_horoscopes($1)"))
            {
                missingCmd.Parameters.AddWithValue(today);
                await using var reader = await missingCmd.ExecuteReaderAsync(stop);
                while (await reader.ReadAsync(stop))
                {
                    missing.Add(reader.GetString(0));
                }
            }

            pulse.Touch();
            if (missing.Count == 0)
            {
                return;
            }

            log.LogInformation("Generating AI daily horoscopes for {Count} missing sign(s) on {Day}", missing.Count, today);
            var formattedDate = today.ToDateTime(TimeOnly.MinValue).ToString("d MMMM yyyy", TrCulture);

            foreach (var kind in missing)
            {
                stop.ThrowIfCancellationRequested();
                if (!SignNames.TryGetValue(kind, out var signName))
                {
                    continue;
                }

                try
                {
                    var material = new ReadingMaterial(
                        Kind: "horoscope",
                        Version: 1,
                        Instruction:
                            $"Sen sıcak, akıcı ve içgörülü bir Türkçe astrologsun. {signName} burcu için {formattedDate} tarihli günlük burç yorumunu yaz. " +
                            "Yorum 3 paragraftan oluşsun ve toplam 700-1100 karakter aralığında olsun: " +
                            "1) Günün genel enerjisi, iş/odak ve kararlar, " +
                            "2) Aşk, ilişkiler ve iletişim, " +
                            "3) Günün küçük tavsiyesi ve dikkat edilmesi gereken nokta. " +
                            "Markdown başlığı, madde işareti veya emoji kullanma; yalnızca doğal, akıcı Türkçe paragraflar yaz. " +
                            "Yanıtı yalnızca {\"title\":\"...\",\"message\":\"...\"} JSON formatında döndür.",
                        Note: $"{signName} burcu - {today:yyyy-MM-dd} günlük burç yorumu",
                        Cards: [],
                        Chart: null);

                    var result = await provider.Read(material, stop);
                    if (result is not { Message.Length: >= 220 })
                    {
                        log.LogWarning("AI horoscope generation returned empty or too-short result for {Kind} on {Day}", kind, today);
                        continue;
                    }

                    await using var upsertCmd = db.CreateCommand("SELECT app.upsert_daily_content($1, $2, 'tr', $3)");
                    upsertCmd.Parameters.AddWithValue(kind);
                    upsertCmd.Parameters.AddWithValue(today);
                    upsertCmd.Parameters.AddWithValue(result.Message.Trim());
                    await upsertCmd.ExecuteNonQueryAsync(stop);

                    log.LogInformation("Saved AI daily horoscope for {Kind} on {Day} ({Length} chars, model={Model})",
                        kind, today, result.Message.Trim().Length, result.Model);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    log.LogWarning(ex, "Failed to generate AI daily horoscope for {Kind} on {Day}", kind, today);
                }
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            log.LogWarning(ex, "Daily horoscope generation cycle failed");
        }
    }
}
