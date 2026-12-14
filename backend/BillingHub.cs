using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.SignalR;
using Npgsql;

internal sealed record WalletPack(string ProductId, string Title, long Amethyst);

internal static class BillingApi
{
    public static readonly WalletPack[] DefaultPacks =
    [
        new("purchase_50", "50 Ametist", 50),
        new("purchase_101", "100 Ametist", 100),
        new("purchase_250", "250 Ametist", 250),
        new("purchase_500", "500 Ametist", 500),
        new("purchase_1000", "1000 Ametist", 1000),
    ];

    public static void MapBillingApi(this WebApplication app)
    {
        var api = app.MapGroup("/api/v1");
        api.MapGet("/wallet/packs", (IConfiguration config) => Results.Ok(ResolvePacks(config)));
        api.MapPost("/webhooks/revenuecat", HandleRevenueCat);
    }

    private static WalletPack[] ResolvePacks(IConfiguration config)
    {
        var list = new List<WalletPack>(DefaultPacks.Length);
        foreach (var pack in DefaultPacks)
        {
            var overrideAmt = config.GetValue<long?>($"Billing:Packs:{pack.ProductId}");
            list.Add(overrideAmt is > 0 and <= 50000 ? pack with { Amethyst = overrideAmt.Value } : pack);
        }
        return [.. list];
    }

    private static string? ResolveWebhookSecret(IConfiguration config)
    {
        var direct = config["Billing:RevenueCatWebhookSecret"];
        if (!string.IsNullOrWhiteSpace(direct)) return direct.Trim();
        var file = config["Billing:RevenueCatWebhookSecretFile"];
        if (!string.IsNullOrWhiteSpace(file) && File.Exists(file))
            return File.ReadAllText(file).Trim();
        return null;
    }

    private static bool AuthorizedWebhook(HttpContext context, string expectedSecret)
    {
        var header = context.Request.Headers.Authorization.ToString();
        var presented = header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
            ? header[7..].Trim()
            : header.Trim();
        var left = Encoding.UTF8.GetBytes(presented);
        var right = Encoding.UTF8.GetBytes(expectedSecret);
        return left.Length == right.Length && CryptographicOperations.FixedTimeEquals(left, right);
    }

    private static Guid DeterministicGuid(string seed)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(seed));
        return new Guid(hash[..16]);
    }

    private static async Task<IResult> HandleRevenueCat(
        RevenueCatEnvelope payload,
        HttpContext context,
        IConfiguration config,
        NpgsqlDataSource db,
        EmailQueue emailQueue,
        CancellationToken ct)
    {
        var secret = ResolveWebhookSecret(config);
        if (string.IsNullOrEmpty(secret))
            return Results.Problem(statusCode: 503, title: "RevenueCat webhook sırrı yapılandırılmadı.");
        if (!AuthorizedWebhook(context, secret))
            return Results.Unauthorized();

        var ev = payload.Event;
        if (ev is null || string.IsNullOrWhiteSpace(ev.Type))
            return Results.UnprocessableEntity(new { code = "invalid_webhook" });

        var type = ev.Type.Trim().ToUpperInvariant();
        if (type == "TEST")
            return Results.Ok(new { handled = false, type });

        if (!Guid.TryParse(ev.AppUserId, out var ownerId))
            return Results.UnprocessableEntity(new { code = "invalid_app_user_id" });

        var pack = ResolvePacks(config).FirstOrDefault(p => string.Equals(p.ProductId, ev.ProductId, StringComparison.OrdinalIgnoreCase));
        if (pack is null)
            return Results.UnprocessableEntity(new { code = "unknown_product" });

        var store = ev.Store?.Trim().ToUpperInvariant() switch
        {
            "PLAY_STORE" => "google_play",
            "APP_STORE" => "app_store",
            "STRIPE" => "stripe",
            "TEST_STORE" => "test",
            _ => null
        };
        if (store is null)
            return Results.UnprocessableEntity(new { code = "unknown_store" });

        var txId = !string.IsNullOrWhiteSpace(ev.TransactionId) ? ev.TransactionId.Trim() : ev.OriginalTransactionId?.Trim();
        if (string.IsNullOrWhiteSpace(txId))
            return Results.UnprocessableEntity(new { code = "missing_transaction_id" });

        if (type is "INITIAL_PURCHASE" or "NON_RENEWING_PURCHASE" or "RENEWAL")
        {
            var opId = DeterministicGuid($"rc-buy:{store}:{txId}");
            await using var cmd = db.CreateCommand("SELECT app.record_store_purchase($1,$2,$3,$4,$5)");
            cmd.Parameters.AddWithValue(store);
            cmd.Parameters.AddWithValue(txId);
            cmd.Parameters.AddWithValue(ownerId);
            cmd.Parameters.AddWithValue(opId);
            cmd.Parameters.AddWithValue(pack.Amethyst);
            var applied = await cmd.ExecuteScalarAsync(ct) is true;
            if (applied)
            {
                await TryEnqueuePurchaseThankYouAsync(db, emailQueue, ownerId, pack, ct);
            }
            return Results.Ok(new { handled = true, type, applied, credited = applied ? pack.Amethyst : 0 });
        }

        if (type is "CANCELLATION" or "REFUND")
        {
            var refundKey = !string.IsNullOrWhiteSpace(ev.Id) ? ev.Id.Trim() : $"refund:{txId}";
            var opId = DeterministicGuid($"rc-refund:{store}:{txId}:{refundKey}");
            await using var cmd = db.CreateCommand("SELECT applied,reversed,owed FROM app.record_store_refund($1,$2,$3,$4,$5)");
            cmd.Parameters.AddWithValue(store);
            cmd.Parameters.AddWithValue(txId);
            cmd.Parameters.AddWithValue(refundKey);
            cmd.Parameters.AddWithValue(opId);
            cmd.Parameters.AddWithValue(pack.Amethyst);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            await reader.ReadAsync(ct);
            return Results.Ok(new { handled = true, type, applied = reader.GetBoolean(0), reversed = reader.GetInt64(1), owed = reader.GetInt64(2) });
        }

        return Results.Ok(new { handled = false, type });
    }

    private static async Task TryEnqueuePurchaseThankYouAsync(
        NpgsqlDataSource db,
        EmailQueue emailQueue,
        Guid ownerId,
        WalletPack pack,
        CancellationToken ct)
    {
        try
        {
            await using var profCmd = db.CreateCommand("SELECT email, display_name, available FROM app.get_profile($1)");
            profCmd.Parameters.AddWithValue(ownerId);
            await using var reader = await profCmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return;
            var email = reader.IsDBNull(0) ? null : reader.GetString(0);
            if (string.IsNullOrWhiteSpace(email)) return;
            var displayName = reader.IsDBNull(1) || string.IsNullOrWhiteSpace(reader.GetString(1))
                ? "Değerli Kullanıcımız"
                : reader.GetString(1).Trim();
            var available = reader.GetInt64(2);

            emailQueue.Enqueue(
                email,
                "Faleyna — Ametist Satın Alımınız Tamamlandı",
                $"Merhaba {displayName},\n\n" +
                $"Faleyna'dan yaptığınız {pack.Title} ({pack.Amethyst} Ametist) satın alımınız başarıyla tamamlandı ve hesabınıza tanımlandı.\n" +
                $"Güncel kullanılabilir bakiyeniz: {available} Ametist.\n\n" +
                $"Keyifli fallar dileriz,\nFaleyna Ekibi\nhttps://faleyna.com/support.html");
        }
        catch
        {
            // E-posta kuyruğu hatası mağaza webhook onayını engellememelidir.
        }
    }

    internal sealed record RevenueCatEnvelope(RevenueCatEvent? Event);
    internal sealed record RevenueCatEvent(
        string? Id,
        string? Type,
        [property: JsonPropertyName("app_user_id")] string? AppUserId,
        [property: JsonPropertyName("product_id")] string? ProductId,
        string? Store,
        [property: JsonPropertyName("transaction_id")] string? TransactionId,
        [property: JsonPropertyName("original_transaction_id")] string? OriginalTransactionId
    );
}

internal sealed class ReadingsHub(NpgsqlDataSource db) : Hub
{
    public override async Task OnConnectedAsync()
    {
        var http = Context.GetHttpContext();
        string? token = null;
        if (http is not null)
        {
            var auth = http.Request.Headers.Authorization.ToString();
            if (auth.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                token = auth[7..].Trim();
            else if (http.Request.Query.TryGetValue("access_token", out var qs))
                token = qs.ToString().Trim();
        }
        if (string.IsNullOrEmpty(token) || token.Length is < 32 or > 256)
        {
            Context.Abort();
            return;
        }

        await using var cmd = db.CreateCommand(AuthSession.Query);
        cmd.Parameters.AddWithValue(AuthSession.HashSecret(token));
        var accountId = await cmd.ExecuteScalarAsync(Context.ConnectionAborted);
        if (accountId is not Guid ownerId)
        {
            Context.Abort();
            return;
        }

        Context.Items["ownerId"] = ownerId;
        await Groups.AddToGroupAsync(Context.ConnectionId, GroupName(ownerId));
        await base.OnConnectedAsync();
    }

    public static string GroupName(Guid ownerId) => $"owner:{ownerId:D}";
}

internal sealed class OutboxDispatcher(
    NpgsqlDataSource db,
    IHubContext<ReadingsHub> hub,
    IConfiguration config,
    IHttpClientFactory httpFactory,
    FirebasePush firebase,
    ApnsPush apns,
    ILogger<OutboxDispatcher> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var pulse = new JobPulse("reading-push");
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await DispatchBatch(stoppingToken);
                pulse.Touch();
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (PostgresException) { }
            catch (NpgsqlException) { }
            catch (Exception ex)
            {
                log.LogWarning(ex, "Outbox bildirim dağıtımı geçici hata aldı.");
            }
            try { await Task.Delay(TimeSpan.FromSeconds(2), stoppingToken); }
            catch (OperationCanceledException) { break; }
        }
    }

    private async Task DispatchBatch(CancellationToken ct)
    {
        var events = new List<(Guid Id, Guid? OwnerId, Guid ReadingId, string Event)>();
        await using (var cmd = db.CreateCommand("SELECT id,owner_id,reading_id,event FROM app.claim_due_outbox(25)"))
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct))
            {
                events.Add((reader.GetGuid(0), reader.IsDBNull(1) ? null : reader.GetGuid(1), reader.GetGuid(2), reader.GetString(3)));
            }
        }

        foreach (var item in events)
        {
            var delivered = item.OwnerId is null;
            try
            {
                if (item.OwnerId is Guid owner)
                {
                    await hub.Clients.Group(ReadingsHub.GroupName(owner)).SendAsync("reading_ready", new { readingId = item.ReadingId, eventType = item.Event }, ct);
                    delivered = item.Event != "complete" || await TryDispatchPushAsync(owner, item.ReadingId, item.Event, ct);
                }
                await using var finish = db.CreateCommand("SELECT app.finish_outbox($1,$2)");
                finish.Parameters.AddWithValue(item.Id);
                finish.Parameters.AddWithValue(delivered);
                await finish.ExecuteNonQueryAsync(ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
            catch (Exception ex) { log.LogWarning("Bildirim işlemi yeniden denenecek: {ErrorType}.", ex.GetType().Name); }
        }
    }

    private async Task<bool> TryDispatchPushAsync(Guid ownerId, Guid readingId, string eventType, CancellationToken ct)
    {
        var webhookUrl = config["Push:WebhookUrl"];

        var tokens = new List<(string Platform, string Token)>();
        await using (var cmd = db.CreateCommand("SELECT platform, push_token FROM app.account_push_tokens($1)"))
        {
            cmd.Parameters.AddWithValue(ownerId);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                tokens.Add((reader.GetString(0), reader.GetString(1)));
        }
        if (tokens.Count == 0) return true;

        var pushBody = await ResolveReadingPushBodyAsync(readingId, ct);
        var pushSecret = config["Push:WebhookSecret"];
        using var client = httpFactory.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(5);
        var allDelivered = true;
        foreach (var device in tokens)
        {
            if (device.Platform == "android" || device.Platform == "ios")
            {
                var result = device.Platform == "ios"
                    ? await apns.Send(device.Token, readingId, pushBody, ct)
                    : await firebase.Send(device.Token, readingId, pushBody, ct);
                if (result == PushResult.InvalidToken)
                {
                    await using var clear = db.CreateCommand("SELECT app.clear_invalid_push_token($1,$2)");
                    clear.Parameters.AddWithValue(ownerId);
                    clear.Parameters.AddWithValue(device.Token);
                    await clear.ExecuteNonQueryAsync(ct);
                }
                else if (result == PushResult.Retry) allDelivered = false;
                continue;
            }
            if (string.IsNullOrWhiteSpace(webhookUrl)) { allDelivered = false; continue; }
            try
            {
                using var req = new HttpRequestMessage(HttpMethod.Post, webhookUrl);
                if (!string.IsNullOrWhiteSpace(pushSecret))
                    req.Headers.TryAddWithoutValidation("Authorization", $"Bearer {pushSecret.Trim()}");
                req.Content = JsonContent.Create(new
                {
                    platform = device.Platform,
                    pushToken = device.Token,
                    readingId,
                    eventType,
                    title = "Faleyna",
                    body = pushBody,
                    deepLink = $"faleyna://reading/{readingId}"
                });
                using var response = await client.SendAsync(req, ct);
                if (!response.IsSuccessStatusCode) allDelivered = false;
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
            catch
            {
                allDelivered = false;
                log.LogWarning("Anlık bildirim iletimi geçici hata aldı.");
            }
        }
        return allDelivered;
    }

    private async Task<string> ResolveReadingPushBodyAsync(Guid readingId, CancellationToken ct)
    {
        try
        {
            await using var cmd = db.CreateCommand("SELECT kind, advisor_name FROM app.reading_push_context($1)");
            cmd.Parameters.AddWithValue(readingId);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct))
            {
                var kind = reader.IsDBNull(0) ? null : reader.GetString(0);
                var advisorName = reader.IsDBNull(1) ? null : reader.GetString(1);
                return PushCopy.FormatReadingReady(kind, advisorName);
            }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch
        {
            // Eski veya eksik kayıt durumunda güvenli genel metne dön.
        }
        return PushCopy.GenericReadingReady;
    }
}
