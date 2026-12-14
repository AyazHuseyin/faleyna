using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

// Native Apple Push Notification service (APNs) HTTP/2 JWT ES256 push client.
internal sealed class ApnsPush(IConfiguration config, IHttpClientFactory factory, ILogger<ApnsPush> log)
{
    private readonly SemaphoreSlim tokenLock = new(1, 1);
    private string? cachedJwt;
    private DateTimeOffset jwtExpires;

    internal Task<PushResult> Send(string deviceToken, Guid readingId, string? customBody, CancellationToken ct) =>
        SendAlert(
            deviceToken,
            readingId.ToString(),
            "reading",
            "Faleyna",
            string.IsNullOrWhiteSpace(customBody) ? PushCopy.GenericReadingReady : customBody.Trim(),
            ct);

    internal Task<PushResult> SendCalendar(string deviceToken, CancellationToken ct) =>
        SendAlert(
            deviceToken,
            "home",
            "calendar",
            "Faleyna",
            "Günlük astroloji yorumun hazır. Gökyüzünün bugün sana neler anlattığını keşfet.",
            ct);

    internal Task<PushResult> SendProactive(string deviceToken, string itemId, string kind, string title, string body, CancellationToken ct) =>
        SendAlert(deviceToken, itemId, kind, title, body, ct);

    internal static string BuildJwt(string privateKeyPem, string keyId, string teamId, DateTimeOffset now)
    {
        static string B64Url(byte[] bytes) => Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        var header = B64Url(JsonSerializer.SerializeToUtf8Bytes(new { alg = "ES256", kid = keyId.Trim() }));
        var payload = B64Url(JsonSerializer.SerializeToUtf8Bytes(new { iss = teamId.Trim(), iat = now.ToUnixTimeSeconds() }));
        var unsigned = $"{header}.{payload}";
        using var ecdsa = ECDsa.Create();
        ecdsa.ImportFromPem(privateKeyPem);
        var signature = ecdsa.SignData(
            Encoding.ASCII.GetBytes(unsigned),
            HashAlgorithmName.SHA256,
            DSASignatureFormat.IeeeP1363FixedFieldConcatenation);
        return $"{unsigned}.{B64Url(signature)}";
    }

    private async Task<PushResult> SendAlert(string deviceToken, string itemId, string kind, string title, string body, CancellationToken ct)
    {
        var cleanToken = (deviceToken ?? "").Trim().ToLowerInvariant();
        if (cleanToken.Length < 32 || !Regex.IsMatch(cleanToken, "^[0-9a-f]+$"))
            return PushResult.InvalidToken;

        var keyPath = config["Push:ApnsKeyFile"];
        var keyId = config["Push:ApnsKeyId"];
        var teamId = config["Push:ApnsTeamId"];
        var bundleId = config["Push:ApnsBundleId"] ?? "com.faleyna.app";
        if (string.IsNullOrWhiteSpace(keyPath) || !File.Exists(keyPath) || string.IsNullOrWhiteSpace(keyId) || string.IsNullOrWhiteSpace(teamId))
        {
            log.LogWarning("APNs anahtar veya kimlik ayarları eksik; iOS bildirimi tekrar denenecek.");
            return PushResult.Retry;
        }

        var useSandbox = string.Equals(config["Push:ApnsSandbox"], "true", StringComparison.OrdinalIgnoreCase);
        var host = useSandbox ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com";

        try
        {
            var jwt = await GetOrRefreshJwtAsync(keyPath, keyId, teamId, ct);
            using var client = factory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(15);
            using var request = new HttpRequestMessage(HttpMethod.Post, $"{host}/3/device/{cleanToken}")
            {
                Version = HttpVersion.Version20,
                VersionPolicy = HttpVersionPolicy.RequestVersionExact,
                Content = JsonContent.Create(new
                {
                    aps = new
                    {
                        alert = new { title, body },
                        sound = "default"
                    },
                    readingId = itemId,
                    kind
                })
            };
            request.Headers.Authorization = new AuthenticationHeaderValue("bearer", jwt);
            request.Headers.TryAddWithoutValidation("apns-topic", bundleId.Trim());
            request.Headers.TryAddWithoutValidation("apns-push-type", "alert");
            request.Headers.TryAddWithoutValidation("apns-priority", "10");

            using var response = await client.SendAsync(request, ct);
            if (response.IsSuccessStatusCode) return PushResult.Delivered;

            var reasonBody = await response.Content.ReadAsStringAsync(ct);
            if (response.StatusCode == HttpStatusCode.Gone) return PushResult.InvalidToken;
            if (response.StatusCode == HttpStatusCode.BadRequest &&
                (reasonBody.Contains("BadDeviceToken", StringComparison.Ordinal) ||
                 reasonBody.Contains("Unregistered", StringComparison.Ordinal) ||
                 reasonBody.Contains("DeviceTokenNotForTopic", StringComparison.Ordinal)))
            {
                return PushResult.InvalidToken;
            }
            if (response.StatusCode == HttpStatusCode.Forbidden &&
                reasonBody.Contains("ExpiredProviderToken", StringComparison.Ordinal))
            {
                cachedJwt = null;
                jwtExpires = DateTimeOffset.MinValue;
            }
            log.LogWarning("APNs bildirim isteği HTTP {Status} aldı; tekrar denenecek.", (int)response.StatusCode);
            return PushResult.Retry;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or IOException or InvalidOperationException or JsonException or CryptographicException)
        {
            log.LogWarning("APNs bildirim gönderimi geçici hata aldı: {ErrorType}.", ex.GetType().Name);
            return PushResult.Retry;
        }
    }

    private async Task<string> GetOrRefreshJwtAsync(string keyPath, string keyId, string teamId, CancellationToken ct)
    {
        await tokenLock.WaitAsync(ct);
        try
        {
            if (cachedJwt is not null && DateTimeOffset.UtcNow < jwtExpires) return cachedJwt;
            var pem = await File.ReadAllTextAsync(keyPath, ct);
            var now = DateTimeOffset.UtcNow;
            cachedJwt = BuildJwt(pem, keyId, teamId, now);
            jwtExpires = now.AddMinutes(45);
            return cachedJwt;
        }
        finally { tokenLock.Release(); }
    }
}
