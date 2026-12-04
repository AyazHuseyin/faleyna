using Npgsql;

var builder = WebApplication.CreateBuilder(args);
var connection = builder.Configuration.GetConnectionString("Faleyna")
    ?? throw new InvalidOperationException("ConnectionStrings__Faleyna ayarlanmalı.");
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(connection));
var app = builder.Build();

// İlk teknik denemenin sentetik içeriği yalnızca geliştirme ortamında sunulur.
if (app.Environment.IsDevelopment())
{
    app.MapGet("/api/preview/intention", async (NpgsqlDataSource database, CancellationToken ct) =>
    {
        try
        {
            await using var query = database.CreateCommand("""
                SELECT message FROM preview.intentions
                WHERE enabled ORDER BY random() LIMIT 1
                """);
            var message = await query.ExecuteScalarAsync(ct) as string;
            return message is null ? Results.NoContent() : Results.Ok(new { message });
        }
        catch (NpgsqlException)
        {
            return Results.Problem(statusCode: 503, title: "İçerik şu anda alınamıyor.");
        }
    });
}
app.MapGet("/health/live", () => Results.Ok());
app.Run();
