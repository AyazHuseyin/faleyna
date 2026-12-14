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
    static string? ReadOptionalSecret(string? path)
    {
        if (string.IsNullOrWhiteSpace(path) || !File.Exists(path)) return null;
        var val = File.ReadAllText(path).Trim();
        return val.Length == 0 ? null : val;
    }

    var vertexJson = ReadOptionalSecret(builder.Configuration["VertexServiceAccountFile"] ?? "/run/secrets/vertex-sa.json");
    var anthropicSecret = ReadOptionalSecret(builder.Configuration["AnthropicKeyFile"] ?? "/run/secrets/anthropic.key");
    var geminiSecret = ReadOptionalSecret(builder.Configuration["GeminiKeyFile"] ?? "/run/secrets/gemini.key");
    if (vertexJson is null && anthropicSecret is null && geminiSecret is null)
        throw new InvalidOperationException("En az bir yapay zeka kimlik bilgisi gerekli (VertexServiceAccountFile, AnthropicKeyFile veya GeminiKeyFile).");

    var vertexAccount = vertexJson is null ? null : VertexServiceAccount.LoadFromJson(vertexJson);
    var vertexLocation = builder.Configuration["AI:VertexLocation"] ?? "global";
    var httpClient = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false }) { MaxResponseContentBufferSize = 262144 };
    builder.Services.AddSingleton(httpClient);
    var routing = new ReadingRoutingConfig(
        PrimaryProvider: builder.Configuration["AI:Provider"] ?? "auto",
        CoffeeFreeModel: builder.Configuration["AI:Models:CoffeeFree"] ?? "claude-haiku-5-5",
        CoffeePaidModel: builder.Configuration["AI:Models:CoffeePaid"] ?? "claude-haiku-5-5",
        DreamModel: builder.Configuration["AI:Models:Dream"] ?? "claude-haiku-5-5",
        TarotModel: builder.Configuration["AI:Models:Tarot"] ?? "claude-haiku-5-5",
        AstroStandardModel: builder.Configuration["AI:Models:AstroStandard"] ?? "claude-haiku-5-5",
        AstroDeepModel: builder.Configuration["AI:Models:AstroDeep"] ?? "claude-sonnet-5-5",
        GeminiBurnModel: builder.Configuration["AI:Models:GeminiBurn"] ?? "gemini-3.5-flash-lite",
        FallbackModel: builder.Configuration["AI:FallbackModel"] ?? builder.Configuration["GeminiModel"] ?? "gemini-3.5-flash-lite",
        PreferGeminiWhileCreditAvailable: builder.Configuration.GetValue<bool?>("AI:PreferGeminiWhileCreditAvailable") ?? true,
        GeminiExhaustionThreshold: builder.Configuration.GetValue<int?>("AI:GeminiExhaustionThreshold") ?? 3,
        StateDir: builder.Configuration["AI:StateDir"]);

    builder.Services.AddSingleton(s =>
    {
        IReadingProvider? claudeReader = vertexAccount is not null
            ? new VertexClaudeReader(httpClient, vertexAccount, vertexLocation, routing.AstroDeepModel, s.GetService<ILogger<VertexClaudeReader>>())
            : anthropicSecret is null ? null : new ClaudeReader(httpClient, anthropicSecret, routing.AstroDeepModel);
        var geminiReader = geminiSecret is null
            ? null
            : new GeminiReader(httpClient, geminiSecret, routing.GeminiBurnModel, s.GetService<ILogger<GeminiReader>>());
        return new ReadingRouter(claudeReader, geminiReader, routing, s.GetService<ILogger<ReadingRouter>>());
    });
    builder.Services.AddHostedService<GenerationWorker>();
    builder.Services.AddHostedService<DailyHoroscopeWorker>();
    builder.Services.AddHostedService<DailyAiRequestWorker>();
    builder.Services.AddHostedService<AstrologyCalendarWorker>();
    using var generation = builder.Build();
    generation.MapPost("/internal/pendulum", async (PendulumAiRequest input, HttpContext context, ReadingRouter router, CancellationToken ct) =>
    {
        var expected = builder.Configuration["Pendulum:Secret"] ?? "";
        var provided = context.Request.Headers["X-Faleyna-Internal"].ToString();
        if (!PendulumAi.ValidSecret(expected, provided)) return Results.Unauthorized();
        var question = (input.Question ?? "").Trim();
        if (question.Length > 500) return Results.BadRequest();
        try
        {
            var result = PendulumAi.Validate(await router.Read(PendulumAi.Material(question), ct), question.Length > 0);
            return result is null ? Results.StatusCode(503) : Results.Ok(result);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            return Results.StatusCode(503);
        }
    });
    generation.MapPost("/internal/confession", async (ConfessionAiRequest input, HttpContext context, ReadingRouter router, CancellationToken ct) =>
    {
        var expected = builder.Configuration["Pendulum:Secret"] ?? "";
        var provided = context.Request.Headers["X-Faleyna-Internal"].ToString();
        if (!PendulumAi.ValidSecret(expected, provided)) return Results.Unauthorized();
        var recentContext = (input.Context ?? "").Trim();
        if (recentContext.Length is 0 or > 6000) return Results.BadRequest();
        try
        {
            var material = DailyAiRequestWorker.BuildMaterial("confession", recentContext, "tr");
            var result = material is null ? null : await router.Read(material, ct);
            return string.IsNullOrWhiteSpace(result?.Message)
                ? Results.StatusCode(503)
                : Results.Ok(new ConfessionAiResponse(result.Message.Trim()));
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            return Results.StatusCode(503);
        }
    });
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
builder.Services.AddSingleton<FirebasePush>();
builder.Services.AddSingleton<ApnsPush>();
builder.Services.AddHostedService<OutboxDispatcher>();
builder.Services.AddHostedService<AstrologyCalendarNotificationDispatcher>();
builder.Services.AddHostedService<ProactiveNotificationDispatcher>();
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
app.MapAstrologyCalendar();
app.MapHub<ReadingsHub>("/hubs/readings");
app.MapPost("/api/v1/astrology/chart", AstroChart.Endpoint).RequireRateLimiting("chart");
app.MapPost("/api/v1/astrology/solar-return", AstroChart.SolarReturnEndpoint).RequireRateLimiting("chart");
app.MapPost("/api/v1/astrology/transit", AstroChart.TransitEndpoint).RequireRateLimiting("chart");
app.MapPost("/api/v1/astrology/compatibility", AstroChart.CompatibilityEndpoint).RequireRateLimiting("chart");
app.MapPost("/api/v1/astrology/rising-calc", AstroChart.RisingCalcEndpoint).RequireRateLimiting("chart");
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
    await using var query = db.CreateCommand("SELECT EXISTS(SELECT FROM app.migration WHERE version=18)");
    return await query.ExecuteScalarAsync(ct) is true ? Results.Ok() : Results.StatusCode(503);
});
app.Run();
