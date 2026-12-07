using Npgsql;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.AddFilter("Microsoft.AspNetCore.Hosting.Diagnostics",LogLevel.Warning);
builder.Logging.AddFilter("Npgsql.Command",LogLevel.None);
builder.WebHost.ConfigureKestrel(options=>options.Limits.MaxRequestBodySize=32*1024);
builder.Services.AddRateLimiter(options=>{
    options.RejectionStatusCode=429;
    options.AddConcurrencyLimiter("chart",policy=>{policy.PermitLimit=4;policy.QueueLimit=0;});
});
var connection = builder.Configuration.GetConnectionString("Faleyna")
    ?? throw new InvalidOperationException("ConnectionStrings__Faleyna ayarlanmalı.");
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(connection));
if (builder.Configuration["ServiceRole"] == "generation")
{
    var path=builder.Configuration["GeminiKeyFile"] ?? throw new InvalidOperationException("Gemini anahtar dosyası gerekli.");
    var secret=File.ReadAllText(path).Trim();
    if(secret.Length==0) throw new InvalidOperationException("Gemini anahtarı boş.");
    builder.Services.AddSingleton(new HttpClient(new HttpClientHandler{AllowAutoRedirect=false}) {MaxResponseContentBufferSize=65536});
    builder.Services.AddSingleton(s=>new GeminiReader(s.GetRequiredService<HttpClient>(),secret,
        builder.Configuration["GeminiModel"] ?? "gemini-2.5-flash-lite"));
    builder.Services.AddHostedService<GenerationWorker>();
    using var generation=builder.Build();
    await ((IHost)generation).RunAsync();
    return;
}
if (builder.Configuration["ServiceRole"] == "maintenance")
{
    builder.Services.AddHostedService<MaintenanceWorker>();
    using var worker = builder.Build();
    await ((IHost)worker).RunAsync();
    return;
}
builder.Services.AddHttpClient();
builder.Services.AddSingleton<EmailQueue>();
builder.Services.AddHostedService<SmtpEmailDispatcher>();
builder.Services.AddSignalR();
builder.Services.AddHostedService<OutboxDispatcher>();
var app = builder.Build();
app.UseRateLimiter();
app.Use(async (context, next) =>
{
    try { await next(); }
    catch (PostgresException ex) when (ex.SqlState is "P0002" or "P1001" or "P1002" or "P1029" && !context.Response.HasStarted)
    {
        IResult result = ex.SqlState switch {
            "P0002" => Results.NotFound(),
            "P1001" => Results.Conflict(new {code=ex.MessageText}),
            "P1029" => Results.StatusCode(429),
            _ => Results.UnprocessableEntity(new {code="invalid_input"})
        };
        await result.ExecuteAsync(context);
    }
    catch (NpgsqlException) when (!context.Response.HasStarted)
    {
        await Results.Problem(statusCode: 503, title: "Veritabanına ulaşılamadı.").ExecuteAsync(context);
    }
});
app.MapAuthApi();
app.MapProductApi();
app.MapBillingApi();
app.MapDaily();
app.MapHub<ReadingsHub>("/hubs/readings");
app.MapPost("/api/v1/astrology/chart", AstroChart.Endpoint).RequireRateLimiting("chart");
app.MapPost("/api/v1/astrology/solar-return", AstroChart.SolarReturnEndpoint).RequireRateLimiting("chart");
app.MapPost("/api/v1/astrology/transit", AstroChart.TransitEndpoint).RequireRateLimiting("chart");
app.MapPost("/api/v1/astrology/compatibility", AstroChart.CompatibilityEndpoint).RequireRateLimiting("chart");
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
    await using var query = db.CreateCommand("SELECT EXISTS(SELECT FROM app.migration WHERE version=15)");
    return await query.ExecuteScalarAsync(ct) is true ? Results.Ok() : Results.StatusCode(503);
});
app.Run();
