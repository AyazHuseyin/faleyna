internal sealed record ReadingRoutingConfig(
    string PrimaryProvider = "auto",
    string CoffeeFreeModel = "claude-haiku-5-5",
    string CoffeePaidModel = "claude-sonnet-5-5",
    string DreamModel = "claude-haiku-5-5",
    string TarotModel = "claude-sonnet-5-5",
    string AstroStandardModel = "claude-sonnet-5-5",
    string AstroDeepModel = "claude-sonnet-5-5",
    string FallbackModel = "gemini-3.8-flash");

internal sealed class ReadingRouter(
    ClaudeReader? claude,
    GeminiReader? gemini,
    ReadingRoutingConfig config,
    ILogger<ReadingRouter>? log = null)
{
    public (string Model, int MaxOutputTokens) SelectRoute(ReadingMaterial m)
    {
        if (m.Kind == "coffee")
            return m.QuoteAmount == 0 ? (config.CoffeeFreeModel, 1200) : (config.CoffeePaidModel, 1800);
        if (m.Kind == "dream")
            return (config.DreamModel, 1200);
        if (m.Kind == "tarot")
            return (config.TarotModel, 1800);
        if (m.Kind is "solar" or "transit")
            return (config.AstroStandardModel, 1800);
        if (m.Kind is "natal" or "compatibility")
            return (config.AstroDeepModel, 2400);
        return (config.CoffeePaidModel, 1800);
    }

    public async Task<GenerationResult?> Read(ReadingMaterial m, CancellationToken stop)
    {
        var (model, maxTokens) = SelectRoute(m);
        bool useClaude = !string.Equals(config.PrimaryProvider, "gemini", StringComparison.OrdinalIgnoreCase)
            && claude is not null
            && model.StartsWith("claude-", StringComparison.OrdinalIgnoreCase);

        if (useClaude)
        {
            try
            {
                return await claude!.Read(m, model, maxTokens, stop);
            }
            catch (HttpRequestException) when (gemini is not null)
            {
                log?.LogWarning("Birincil yorum sağlayıcısı geçici hata verdi; yedek sağlayıcı deneniyor.");
                return await gemini.Read(m, config.FallbackModel, maxTokens, stop);
            }
        }

        if (gemini is not null)
        {
            var gemModel = model.StartsWith("gemini-", StringComparison.OrdinalIgnoreCase) ? model : config.FallbackModel;
            return await gemini.Read(m, gemModel, maxTokens, stop);
        }

        throw new InvalidOperationException("No AI provider configured.");
    }
}
