using Npgsql;

internal sealed class MaintenanceWorker(NpgsqlDataSource database, ILogger<MaintenanceWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        do
        {
            try
            {
                await using var cmd = database.CreateCommand("SELECT app.maintain_data()");
                await cmd.ExecuteNonQueryAsync(ct);
            }
            catch (NpgsqlException) when (!ct.IsCancellationRequested)
            {
                logger.LogWarning("Bakım işlemi bir sonraki dakikada yeniden denenecek.");
            }
        } while (await timer.WaitForNextTickAsync(ct));
    }
}
