using Npgsql;

internal sealed record SkyPushEvent(string EventKey, string Title, string MoonSign, string KindCode);

internal static class ProactivePushRules
{
    private static readonly IReadOnlyDictionary<string, string> SignSlugToTr = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        ["koc"] = "Koç", ["boga"] = "Boğa", ["ikizler"] = "İkizler", ["yengec"] = "Yengeç",
        ["aslan"] = "Aslan", ["basak"] = "Başak", ["terazi"] = "Terazi", ["akrep"] = "Akrep",
        ["yay"] = "Yay", ["oglak"] = "Oğlak", ["kova"] = "Kova", ["balik"] = "Balık"
    };

    public static (string Title, string Body) FormatStreakRescue(int streak, long nextReward) =>
        ("Faleyna • Serini Kaybetme",
         $"{streak} günlük serin devam ediyor! Bugünkü +{nextReward} Ametist ödülünü almak için gece yarısından önce uğra.");

    public static SkyPushEvent? EvaluateSkyEvent(DateOnly istanbulDay)
    {
        var todaySky = AstroChart.CalculateLiveSky(istanbulDay.ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc));
        var yesterdaySky = AstroChart.CalculateLiveSky(istanbulDay.AddDays(-1).ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc));

        if (todaySky.MoonPhaseName == "Dolunay" && yesterdaySky.MoonPhaseName != "Dolunay")
            return new("sky_full_moon", "Faleyna • Dolunay Gecesi", todaySky.MoonSign, "full_moon");

        if (todaySky.MoonPhaseName == "Yeniay" && yesterdaySky.MoonPhaseName != "Yeniay")
            return new("sky_new_moon", "Faleyna • Yeniay Başlangıcı", todaySky.MoonSign, "new_moon");

        if (todaySky.MercuryRetrograde && !yesterdaySky.MercuryRetrograde)
            return new("sky_mercury_retro", "Faleyna • Merkür Retrosu Başlıyor", todaySky.MoonSign, "mercury_retro");

        return null;
    }

    public static string FormatSkyEventBody(SkyPushEvent ev, string? sunSignSlug)
    {
        var hasSign = !string.IsNullOrWhiteSpace(sunSignSlug) && SignSlugToTr.TryGetValue(sunSignSlug.Trim(), out var signTr);
        var signName = hasSign ? SignSlugToTr[sunSignSlug!.Trim()] : null;

        return ev.KindCode switch
        {
            "full_moon" => signName is not null
                ? $"Dolunay bugün {ev.MoonSign} burcunda parlıyor! {signName} burcuna özel günlük rehberini ve gökyüzü etkisini aç."
                : $"Bugün {ev.MoonSign} burcunda Dolunay! Gökyüzünün enerjisini ve günün rehberini keşfet.",
            "new_moon" => signName is not null
                ? $"Yeniay {ev.MoonSign} burcunda yeni niyetlere kapı açıyor. {signName} burcun için bugünün mesajını gör."
                : $"Bugün {ev.MoonSign} burcunda Yeniay! Yeni bir niyet çekip günün rehberini aç.",
            _ => signName is not null
                ? $"Merkür retrosu bugün başlıyor. {signName} burcun için iletişim ve karar önerilerini incele."
                : "Merkür retrosu bugün başlıyor. Canlı Gökyüzü ekranından burcuna etkisini gör."
        };
    }
}

internal sealed class ProactiveNotificationDispatcher(
    NpgsqlDataSource db,
    FirebasePush firebase,
    ApnsPush apns,
    ILogger<ProactiveNotificationDispatcher> log) : BackgroundService
{
    private static readonly TimeZoneInfo IstanbulTz = TimeZoneInfo.FindSystemTimeZoneById("Europe/Istanbul");

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        var pulse = new JobPulse("proactive-push");
        while (!stop.IsCancellationRequested)
        {
            try
            {
                await DispatchCycleAsync(stop);
                pulse.Touch();
            }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { break; }
            catch (Exception ex)
            {
                log.LogWarning("Proaktif bildirim döngüsü yeniden denenecek: {ErrorType}.", ex.GetType().Name);
            }

            try { await Task.Delay(TimeSpan.FromMinutes(10), stop); }
            catch (OperationCanceledException) { break; }
        }
    }

    private async Task DispatchCycleAsync(CancellationToken ct)
    {
        var istNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, IstanbulTz);
        var today = DateOnly.FromDateTime(istNow);
        var minuteOfDay = istNow.Hour * 60 + istNow.Minute;

        // 19:30 - 21:30 İstanbul saati: Seri Kurtarma bildirimi
        if (minuteOfDay is >= 1170 and <= 1290)
            await DispatchStreakRescuesAsync(today, ct);

        // 11:00 - 13:30 İstanbul saati: Dolunay / Yeniay / Merkür Retrosu başlangıcı
        if (minuteOfDay is >= 660 and <= 810)
        {
            var skyEvent = ProactivePushRules.EvaluateSkyEvent(today);
            if (skyEvent is not null)
                await DispatchSkyEventsAsync(today, skyEvent, ct);
        }
    }

    private async Task DispatchStreakRescuesAsync(DateOnly today, CancellationToken ct)
    {
        var candidates = new List<(Guid AccountId, int Streak, long NextReward)>();
        await using (var cmd = db.CreateCommand("SELECT account_id, streak, next_reward FROM app.streak_rescue_candidates($1, 50)"))
        {
            cmd.Parameters.AddWithValue(today);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                candidates.Add((reader.GetGuid(0), reader.GetInt32(1), reader.GetInt64(2)));
        }

        foreach (var item in candidates)
        {
            if (!await ClaimLogAsync(item.AccountId, "streak_rescue", today, ct)) continue;
            var (title, body) = ProactivePushRules.FormatStreakRescue(item.Streak, item.NextReward);
            await SendToAccountTokensAsync(item.AccountId, "home", "streak_rescue", title, body, ct);
        }
    }

    private async Task DispatchSkyEventsAsync(DateOnly today, SkyPushEvent skyEvent, CancellationToken ct)
    {
        var candidates = new List<(Guid AccountId, string? SunSign)>();
        await using (var cmd = db.CreateCommand("SELECT account_id, sun_sign FROM app.sky_event_candidates($1, $2, 50)"))
        {
            cmd.Parameters.AddWithValue(today);
            cmd.Parameters.AddWithValue(skyEvent.EventKey);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                candidates.Add((reader.GetGuid(0), reader.IsDBNull(1) ? null : reader.GetString(1)));
        }

        foreach (var item in candidates)
        {
            if (!await ClaimLogAsync(item.AccountId, skyEvent.EventKey, today, ct)) continue;
            var body = ProactivePushRules.FormatSkyEventBody(skyEvent, item.SunSign);
            await SendToAccountTokensAsync(item.AccountId, "sky", "sky_event", skyEvent.Title, body, ct);
        }
    }

    private async Task<bool> ClaimLogAsync(Guid accountId, string kind, DateOnly today, CancellationToken ct)
    {
        await using var cmd = db.CreateCommand("SELECT app.record_proactive_push($1, $2, $3)");
        cmd.Parameters.AddWithValue(accountId);
        cmd.Parameters.AddWithValue(kind);
        cmd.Parameters.AddWithValue(today);
        return await cmd.ExecuteScalarAsync(ct) is true;
    }

    private async Task SendToAccountTokensAsync(Guid accountId, string itemId, string kind, string title, string body, CancellationToken ct)
    {
        var tokens = new List<(string Platform, string Token)>();
        await using (var cmd = db.CreateCommand("SELECT platform, push_token FROM app.account_push_tokens($1)"))
        {
            cmd.Parameters.AddWithValue(accountId);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var platform = reader.GetString(0);
                if (platform is "android" or "ios") tokens.Add((platform, reader.GetString(1)));
            }
        }

        foreach (var device in tokens)
        {
            var result = device.Platform == "ios"
                ? await apns.SendProactive(device.Token, itemId, kind, title, body, ct)
                : await firebase.SendProactive(device.Token, itemId, kind, title, body, ct);
            if (result == PushResult.InvalidToken)
            {
                await using var clear = db.CreateCommand("SELECT app.clear_invalid_push_token($1,$2)");
                clear.Parameters.AddWithValue(accountId);
                clear.Parameters.AddWithValue(device.Token);
                await clear.ExecuteNonQueryAsync(ct);
            }
        }
    }
}
