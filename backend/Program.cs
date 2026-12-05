using Npgsql;

var builder = WebApplication.CreateBuilder(args);
var connection = builder.Configuration.GetConnectionString("Faleyna")
    ?? throw new InvalidOperationException("ConnectionStrings__Faleyna ayarlanmalı.");
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(connection));
if (builder.Configuration["ServiceRole"] == "maintenance")
{
    builder.Services.AddHostedService<MaintenanceWorker>();
    using var worker = builder.Build();
    await ((IHost)worker).RunAsync();
    return;
}
var app = builder.Build();
app.Use(async (context, next) =>
{
    try { await next(); }
    catch (PostgresException ex) when (ex.SqlState is "P0002" or "P1001" or "P1002" && !context.Response.HasStarted)
    {
        IResult result = ex.SqlState switch {
            "P0002" => Results.NotFound(),
            "P1001" => Results.Conflict(new {code=ex.MessageText}),
            _ => Results.UnprocessableEntity(new {code="invalid_input"})
        };
        await result.ExecuteAsync(context);
    }
    catch (NpgsqlException) when (!context.Response.HasStarted)
    {
        await Results.Problem(statusCode: 503, title: "Veritabanına ulaşılamadı.").ExecuteAsync(context);
    }
});
app.MapProductApi();
app.MapDaily();
app.MapGet("/openapi/v1.json", () => Results.Stream(
    typeof(ProductApi).Assembly.GetManifestResourceStream("Faleyna.Contract.V1")!, "application/json"));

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
app.MapGet("/health/ready", async (NpgsqlDataSource db, CancellationToken ct) =>
{
    await using var query = db.CreateCommand("SELECT EXISTS(SELECT FROM app.migration WHERE version=8)");
    return await query.ExecuteScalarAsync(ct) is true ? Results.Ok() : Results.StatusCode(503);
});
app.Run();
