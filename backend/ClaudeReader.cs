using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;

internal static class ClaudeMessageCodec
{
    public static List<object>? BuildContent(ReadingMaterial m)
    {
        var data = ReadingSafety.PreparePayloadJson(m);
        var content = new List<object>();
        if (m.Kind is "coffee" or "palm")
        {
            var photos = ReadingSafety.CleanCoffeePhotos(m.Photos, m.Kind == "palm" ? m.Photos?.Length == 3 ? 3 : 1 : 3);
            if (photos is null) return null;
            foreach (var clean in photos)
            {
                content.Add(new
                {
                    type = "image",
                    source = new { type = "base64", media_type = "image/jpeg", data = Convert.ToBase64String(clean) }
                });
            }
        }
        content.Add(new { type = "text", text = data });
        return content;
    }

    public static string JsonContract(ReadingMaterial m) =>
        m.Kind == "coffee"
            ? " Yanıtı yalnızca geçerli bir JSON nesnesi olarak döndür: {\"title\":\"...\",\"message\":\"...\",\"isCoffee\":true|false}"
            : " Yanıtı yalnızca geçerli bir JSON nesnesi olarak döndür: {\"title\":\"...\",\"message\":\"...\"}";

    public static GenerationResult? ParseResponse(byte[] responseBytes, ReadingMaterial m, string activeModel)
    {
        try
        {
            using var outer = JsonDocument.Parse(responseBytes);
            var root = outer.RootElement;
            if (!root.TryGetProperty("stop_reason", out var stopReason) || stopReason.GetString() != "end_turn")
                return null;
            if (!root.TryGetProperty("content", out var blocks) || blocks.ValueKind != JsonValueKind.Array)
                return null;
            var output = string.Concat(blocks.EnumerateArray()
                .Where(b => b.TryGetProperty("type", out var t) && t.GetString() == "text")
                .Select(b => b.GetProperty("text").GetString()));
            return ReadingSafety.ParseAndValidateResult(output, m, activeModel);
        }
        catch (Exception e) when (e is JsonException or KeyNotFoundException or InvalidOperationException)
        {
            return null;
        }
    }
}

internal sealed class ClaudeReader(HttpClient http, string apiKey, string defaultModel = "claude-sonnet-5-5") : IReadingProvider
{
    public Task<GenerationResult?> Read(ReadingMaterial m, CancellationToken stop) =>
        Read(m, null, 1800, stop);

    public async Task<GenerationResult?> Read(ReadingMaterial m, string? modelOverride, int maxOutputTokens, CancellationToken stop)
    {
        var activeModel = string.IsNullOrWhiteSpace(modelOverride) ? defaultModel : modelOverride;
        if (!Regex.IsMatch(activeModel, @"^claude-[a-z0-9.\-]+$"))
            throw new InvalidOperationException("Invalid model configuration");
        if (!ReadingSafety.ValidateMaterial(m)) return null;

        var content = ClaudeMessageCodec.BuildContent(m);
        if (content is null) return null;

        var body = new
        {
            model = activeModel,
            max_tokens = Math.Clamp(maxOutputTokens, 400, 4096),
            temperature = 0.7,
            system = ReadingSafety.BuildSystemPrompt(m) + ClaudeMessageCodec.JsonContract(m),
            messages = new[] { new { role = "user", content } }
        };

        using var req = new HttpRequestMessage(HttpMethod.Post, "https://api.anthropic.com/v1/messages");
        req.Headers.Add("x-api-key", apiKey);
        req.Headers.Add("anthropic-version", "2023-06-01");
        req.Content = JsonContent.Create(body);
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(stop);
        timeout.CancelAfter(TimeSpan.FromSeconds(35));
        using var response = await http.SendAsync(req, timeout.Token);
        if (response.StatusCode is HttpStatusCode.TooManyRequests or HttpStatusCode.RequestTimeout || (int)response.StatusCode >= 500)
            throw new HttpRequestException("Temporary provider failure");
        if (!response.IsSuccessStatusCode) return null;

        return ClaudeMessageCodec.ParseResponse(await response.Content.ReadAsByteArrayAsync(timeout.Token), m, activeModel);
    }
}
