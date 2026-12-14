using Npgsql;

internal sealed class AstrologyCalendarNotificationDispatcher(NpgsqlDataSource db, FirebasePush firebase, ApnsPush apns, ILogger<AstrologyCalendarNotificationDispatcher> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        var pulse = new JobPulse("calendar-push");
        while (!stop.IsCancellationRequested)
        {
            try { await Dispatch(stop); pulse.Touch(); }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { break; }
            catch (Exception error) { log.LogWarning("Astrology notification retry: {ErrorType}", error.GetType().Name); }
            await Task.Delay(TimeSpan.FromSeconds(15), stop);
        }
    }

    private async Task Dispatch(CancellationToken ct)
    {
        var events = new List<(Guid Week, DateOnly Day, Guid Owner)>();
        await using (var command = db.CreateCommand("SELECT week_id, day, owner_id FROM app.claim_astrology_calendar_notifications(25)"))
        await using (var reader = await command.ExecuteReaderAsync(ct))
            while (await reader.ReadAsync(ct)) events.Add((reader.GetGuid(0), reader.GetFieldValue<DateOnly>(1), reader.GetGuid(2)));

        foreach (var item in events)
        {
            var tokens = new List<(string Platform, string Token)>();
            await using (var command = db.CreateCommand("SELECT platform, push_token FROM app.account_push_tokens($1)"))
            {
                command.Parameters.AddWithValue(item.Owner);
                await using var reader = await command.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct))
                {
                    var platform = reader.GetString(0);
                    if (platform is "android" or "ios") tokens.Add((platform, reader.GetString(1)));
                }
            }

            var delivered = true;
            foreach (var device in tokens)
            {
                await using var unread = db.CreateCommand("SELECT app.astrology_calendar_notification_unread($1,$2)");
                unread.Parameters.AddWithValue(item.Week);
                unread.Parameters.AddWithValue(item.Day);
                if (await unread.ExecuteScalarAsync(ct) is not true) break;
                var result = device.Platform == "ios"
                    ? await apns.SendCalendar(device.Token, ct)
                    : await firebase.SendCalendar(device.Token, ct);
                if (result == PushResult.Retry) delivered = false;
                if (result == PushResult.InvalidToken)
                {
                    await using var clear = db.CreateCommand("SELECT app.clear_invalid_push_token($1,$2)");
                    clear.Parameters.AddWithValue(item.Owner);
                    clear.Parameters.AddWithValue(device.Token);
                    await clear.ExecuteNonQueryAsync(ct);
                }
            }
            await using var finish = db.CreateCommand("SELECT app.finish_astrology_calendar_notification($1,$2,$3)");
            finish.Parameters.AddWithValue(item.Week);
            finish.Parameters.AddWithValue(item.Day);
            finish.Parameters.AddWithValue(delivered);
            await finish.ExecuteNonQueryAsync(ct);
        }
    }
}
