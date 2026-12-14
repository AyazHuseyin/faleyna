using Npgsql;

internal sealed class MaintenanceWorker(NpgsqlDataSource database, ILogger<MaintenanceWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        var pulse = new JobPulse("maintenance");
        do
        {
            try
            {
                await using var cmd = database.CreateCommand("SELECT app.maintain_data()");
                await cmd.ExecuteNonQueryAsync(ct);
                pulse.Touch();
            }
            catch (NpgsqlException) when (!ct.IsCancellationRequested)
            {
                logger.LogWarning("Bakım işlemi bir sonraki dakikada yeniden denenecek.");
            }
        } while (await timer.WaitForNextTickAsync(ct));
    }
}
