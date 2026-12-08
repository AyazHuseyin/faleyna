using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

internal sealed record VertexServiceAccount(
    string ProjectId,
    string ClientEmail,
    string PrivateKeyPem,
    string TokenUri = "https://oauth2.googleapis.com/token")
{
    public static VertexServiceAccount LoadFromJson(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            var type = root.TryGetProperty("type", out var t) ? t.GetString() : null;
            if (!string.Equals(type, "service_account", StringComparison.Ordinal))
                throw new InvalidOperationException("Vertex service account JSON must have type='service_account'.");

            var projectId = root.GetProperty("project_id").GetString()?.Trim();
            var clientEmail = root.GetProperty("client_email").GetString()?.Trim();
            var privateKey = root.GetProperty("private_key").GetString();
            var tokenUri = root.TryGetProperty("token_uri", out var u) && !string.IsNullOrWhiteSpace(u.GetString())
                ? u.GetString()!.Trim()
                : "https://oauth2.googleapis.com/token";

            if (string.IsNullOrWhiteSpace(projectId)
                || string.IsNullOrWhiteSpace(clientEmail)
                || string.IsNullOrWhiteSpace(privateKey))
            {
                throw new InvalidOperationException("Vertex service account JSON is missing required fields.");
            }

            return new VertexServiceAccount(projectId, clientEmail, privateKey, tokenUri);
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException)
        {
            throw new InvalidOperationException("Invalid Vertex service account JSON.", ex);
        }
    }
}

internal sealed class VertexClaudeReader : IReadingProvider
{
    private readonly HttpClient _http;
    private readonly VertexServiceAccount _credentials;
    private readonly string _location;
    private readonly string _defaultModel;
    private readonly ILogger<VertexClaudeReader>? _log;
    private readonly SemaphoreSlim _tokenLock = new(1, 1);
    private string? _accessToken;
    private DateTimeOffset _expiresAtUtc = DateTimeOffset.MinValue;

    public VertexClaudeReader(
        HttpClient http,
        VertexServiceAccount credentials,
        string location = "global",
        string defaultModel = "claude-sonnet-5-5",
        ILogger<VertexClaudeReader>? log = null)
    {
        var normalizedLocation = string.IsNullOrWhiteSpace(location) ? "global" : location.Trim().ToLowerInvariant();
        if (!Regex.IsMatch(normalizedLocation, @"^[a-z0-9-]+$"))
            throw new InvalidOperationException("Invalid Vertex AI location.");

        _http = http;
        _credentials = credentials;
        _location = normalizedLocation;
        _defaultModel = defaultModel;
        _log = log;
    }

    public Task<GenerationResult?> Read(ReadingMaterial m, CancellationToken stop) =>
        Read(m, null, 1800, stop);

    public async Task<GenerationResult?> Read(ReadingMaterial m, string? modelOverride, int maxOutputTokens, CancellationToken stop)
    {
        var activeModel = string.IsNullOrWhiteSpace(modelOverride) ? _defaultModel : modelOverride;
        if (!Regex.IsMatch(activeModel, @"^claude-[a-z0-9.\-@]+$"))
            throw new InvalidOperationException("Invalid model configuration");
        if (!ReadingSafety.ValidateMaterial(m)) return null;

        var content = ClaudeMessageCodec.BuildContent(m);
        if (content is null) return null;

        var body = new
        {
            anthropic_version = "vertex-2023-10-16",
            max_tokens = Math.Clamp(maxOutputTokens, 400, 4096),
            temperature = 0.7,
            system = ReadingSafety.BuildSystemPrompt(m) + ClaudeMessageCodec.JsonContract(m),
            messages = new[] { new { role = "user", content } }
        };

        var endpoint = BuildEndpointUrl(activeModel);

        for (var attempt = 0; attempt < 2; attempt++)
        {
            var token = await GetAccessTokenAsync(forceRefresh: attempt > 0, stop);
            using var req = new HttpRequestMessage(HttpMethod.Post, endpoint);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            req.Content = JsonContent.Create(body);

            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(stop);
            timeout.CancelAfter(TimeSpan.FromSeconds(45));
            using var response = await _http.SendAsync(req, timeout.Token);

            if (response.StatusCode == HttpStatusCode.Unauthorized && attempt == 0)
            {
                InvalidateCachedToken();
                continue;
            }

            if (response.StatusCode is HttpStatusCode.TooManyRequests or HttpStatusCode.RequestTimeout || (int)response.StatusCode >= 500)
                throw new HttpRequestException("Temporary provider failure");

            if (!response.IsSuccessStatusCode)
            {
                _log?.LogWarning("Vertex AI Claude isteği başarısız oldu: HTTP {StatusCode} ({Model}).", (int)response.StatusCode, activeModel);
                return null;
            }

            var bytes = await response.Content.ReadAsByteArrayAsync(timeout.Token);
            return ClaudeMessageCodec.ParseResponse(bytes, m, activeModel);
        }

        return null;
    }

    internal string BuildEndpointUrl(string activeModel)
    {
        var host = _location == "global"
            ? "https://aiplatform.googleapis.com"
            : $"https://{_location}-aiplatform.googleapis.com";
        return $"{host}/v1/projects/{Uri.EscapeDataString(_credentials.ProjectId)}/locations/{_location}/publishers/anthropic/models/{activeModel}:rawPredict";
    }

    private void InvalidateCachedToken()
    {
        _tokenLock.Wait();
        try
        {
            _accessToken = null;
            _expiresAtUtc = DateTimeOffset.MinValue;
        }
        finally
        {
            _tokenLock.Release();
        }
    }

    private async Task<string> GetAccessTokenAsync(bool forceRefresh, CancellationToken stop)
    {
        if (!forceRefresh && _accessToken is not null && DateTimeOffset.UtcNow < _expiresAtUtc)
            return _accessToken;

        await _tokenLock.WaitAsync(stop);
        try
        {
            if (!forceRefresh && _accessToken is not null && DateTimeOffset.UtcNow < _expiresAtUtc)
                return _accessToken;

            var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            var header = Base64Url(JsonSerializer.SerializeToUtf8Bytes(new { alg = "RS256", typ = "JWT" }));
            var payload = Base64Url(JsonSerializer.SerializeToUtf8Bytes(new
            {
                iss = _credentials.ClientEmail,
                scope = "https://www.googleapis.com/auth/cloud-platform",
                aud = _credentials.TokenUri,
                iat = now,
                exp = now + 3600
            }));

            var signingInput = $"{header}.{payload}";
            using var rsa = RSA.Create();
            rsa.ImportFromPem(_credentials.PrivateKeyPem.AsSpan());
            var signature = rsa.SignData(Encoding.ASCII.GetBytes(signingInput), HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
            var assertion = $"{signingInput}.{Base64Url(signature)}";

            using var req = new HttpRequestMessage(HttpMethod.Post, _credentials.TokenUri)
            {
                Content = new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    ["grant_type"] = "urn:ietf:params:oauth:grant-type:jwt-bearer",
                    ["assertion"] = assertion
                })
            };

            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(stop);
            timeout.CancelAfter(TimeSpan.FromSeconds(15));
            using var response = await _http.SendAsync(req, timeout.Token);
            if (!response.IsSuccessStatusCode)
                throw new HttpRequestException($"OAuth token exchange failed with HTTP {(int)response.StatusCode}.");

            using var doc = JsonDocument.Parse(await response.Content.ReadAsByteArrayAsync(timeout.Token));
            var accessToken = doc.RootElement.GetProperty("access_token").GetString();
            if (string.IsNullOrWhiteSpace(accessToken))
                throw new HttpRequestException("OAuth token response missing access_token.");

            var expiresIn = doc.RootElement.TryGetProperty("expires_in", out var exp) && exp.TryGetInt32(out var secs)
                ? secs
                : 3600;
            _accessToken = accessToken;
            _expiresAtUtc = DateTimeOffset.UtcNow.AddSeconds(Math.Max(60, expiresIn - 300));
            return accessToken;
        }
        finally
        {
            _tokenLock.Release();
        }
    }

    private static string Base64Url(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
