using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

internal enum PushResult { Delivered, InvalidToken, Retry }

// Uses an Android Firebase service account supplied outside the repository.
internal sealed class FirebasePush(IConfiguration config, IHttpClientFactory factory, ILogger<FirebasePush> log)
{
    private readonly SemaphoreSlim tokenLock = new(1, 1);
    private string? accessToken;
    private DateTimeOffset expires;

    internal Task<PushResult> Send(string deviceToken, Guid readingId, CancellationToken ct) =>
        Send(deviceToken, readingId, null, ct);

    internal Task<PushResult> Send(string deviceToken, Guid readingId, string? customBody, CancellationToken ct) =>
        SendData(deviceToken, readingId.ToString(), "reading", string.IsNullOrWhiteSpace(customBody) ? PushCopy.GenericReadingReady : customBody.Trim(), ct);

    internal Task<PushResult> SendCalendar(string deviceToken, CancellationToken ct) =>
        SendData(deviceToken, "home", "calendar", "Faleyna", "Günlük astroloji yorumun hazır. Gökyüzünün bugün sana neler anlattığını keşfet.", ct);

    internal Task<PushResult> SendProactive(string deviceToken, string itemId, string kind, string title, string body, CancellationToken ct) =>
        SendData(deviceToken, itemId, kind, title, body, ct);

    private Task<PushResult> SendData(string deviceToken, string itemId, string kind, string body, CancellationToken ct) =>
        SendData(deviceToken, itemId, kind, "Faleyna", body, ct);

    private async Task<PushResult> SendData(string deviceToken, string itemId, string kind, string title, string body, CancellationToken ct)
    {
        var path = config["Push:FirebaseServiceAccountFile"];
        var project = config["Push:FirebaseProjectId"];
        if (string.IsNullOrWhiteSpace(path) || !File.Exists(path) || string.IsNullOrWhiteSpace(project) || !Regex.IsMatch(project, "^[a-z0-9-]+$"))
        {
            log.LogWarning("Firebase bildirim servis hesabı veya proje ayarı eksik; bildirim tekrar denenecek.");
            return PushResult.Retry;
        }
        try
        {
            var credentials = VertexServiceAccount.LoadFromJson(await File.ReadAllTextAsync(path, ct));
            var token = await AccessToken(credentials, ct);
            using var client = factory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(15);
            using var request = new HttpRequestMessage(HttpMethod.Post, $"https://fcm.googleapis.com/v1/projects/{project}/messages:send");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            request.Content = JsonContent.Create(new { message = new {
                token = deviceToken,
                data = new { readingId = itemId, kind, title, body },
                android = new { priority = "high", ttl = "86400s" }
            }});
            using var response = await client.SendAsync(request, ct);
            if (response.IsSuccessStatusCode) return PushResult.Delivered;
            if (response.StatusCode == HttpStatusCode.Unauthorized) { accessToken = null; expires = DateTimeOffset.MinValue; }
            if (response.StatusCode == HttpStatusCode.NotFound)
            {
                var responseBody = await response.Content.ReadAsStringAsync(ct);
                if (responseBody.Contains("UNREGISTERED", StringComparison.Ordinal)) return PushResult.InvalidToken;
            }
            log.LogWarning("Firebase bildirim isteği HTTP {Status} aldı; tekrar denenecek.", (int)response.StatusCode);
            return PushResult.Retry;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or IOException or InvalidOperationException or JsonException or CryptographicException)
        {
            log.LogWarning("Firebase bildirim gönderimi geçici hata aldı: {ErrorType}.", ex.GetType().Name);
            return PushResult.Retry;
        }
    }

    private async Task<string> AccessToken(VertexServiceAccount credentials, CancellationToken ct)
    {
        await tokenLock.WaitAsync(ct);
        try
        {
            if (accessToken is not null && DateTimeOffset.UtcNow < expires) return accessToken;
            static string B64(byte[] bytes) => Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
            var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            var header = B64(JsonSerializer.SerializeToUtf8Bytes(new { alg = "RS256", typ = "JWT" }));
            var payload = B64(JsonSerializer.SerializeToUtf8Bytes(new { iss = credentials.ClientEmail, scope = "https://www.googleapis.com/auth/firebase.messaging", aud = credentials.TokenUri, iat = now, exp = now + 3600 }));
            var unsigned = $"{header}.{payload}";
            using var rsa = RSA.Create();
            rsa.ImportFromPem(credentials.PrivateKeyPem);
            var assertion = $"{unsigned}.{B64(rsa.SignData(Encoding.ASCII.GetBytes(unsigned), HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1))}";
            using var client = factory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(15);
            using var content = new FormUrlEncodedContent(new Dictionary<string, string> { ["grant_type"] = "urn:ietf:params:oauth:grant-type:jwt-bearer", ["assertion"] = assertion });
            using var response = await client.PostAsync(credentials.TokenUri, content, ct);
            response.EnsureSuccessStatusCode();
            using var json = JsonDocument.Parse(await response.Content.ReadAsByteArrayAsync(ct));
            accessToken = json.RootElement.GetProperty("access_token").GetString() ?? throw new InvalidOperationException("Missing access token");
            var seconds = json.RootElement.TryGetProperty("expires_in", out var value) && value.TryGetInt32(out var n) ? n : 3600;
            expires = DateTimeOffset.UtcNow.AddSeconds(Math.Max(30, seconds - 300));
            return accessToken;
        }
        finally { tokenLock.Release(); }
    }
}
