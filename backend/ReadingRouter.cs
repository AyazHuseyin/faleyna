internal sealed record ReadingRoutingConfig(
    string PrimaryProvider = "auto",
    string CoffeeFreeModel = "claude-haiku-5-5",
    string CoffeePaidModel = "claude-haiku-5-5",
    string DreamModel = "claude-haiku-5-5",
    string TarotModel = "claude-haiku-5-5",
    string AstroStandardModel = "claude-haiku-5-5",
    string AstroDeepModel = "claude-sonnet-5-5",
    string GeminiBurnModel = "gemini-3.5-flash-lite",
    string FallbackModel = "gemini-3.5-flash-lite",
    bool PreferGeminiWhileCreditAvailable = true,
    int GeminiExhaustionThreshold = 3,
    string? StateDir = null);

internal sealed class ReadingRouter
{
    private const string ExhaustedMarkerFile = "gemini-credit-exhausted";
    private readonly IReadingProvider? _claude;
    private readonly IReadingProvider? _gemini;
    private readonly ReadingRoutingConfig _config;
    private readonly ILogger<ReadingRouter>? _log;
    private int _geminiCreditExhausted;
    private int _consecutiveGemini429;

    public ReadingRouter(
        IReadingProvider? claude,
        IReadingProvider? gemini,
        ReadingRoutingConfig config,
        ILogger<ReadingRouter>? log = null)
    {
        _claude = claude;
        _gemini = gemini;
        _config = config;
        _log = log;

        if (!string.IsNullOrWhiteSpace(config.StateDir))
        {
            try
            {
                if (File.Exists(Path.Combine(config.StateDir, ExhaustedMarkerFile)))
                    _geminiCreditExhausted = 1;
            }
            catch
            {
                // Ignore read-only or unavailable state directory errors at startup.
            }
        }
    }

    public bool IsGeminiCreditExhausted => Volatile.Read(ref _geminiCreditExhausted) != 0;

    public (string Model, int MaxOutputTokens) SelectRoute(ReadingMaterial m)
    {
        var (baseModel, maxTokens, isDeepAstro) = SelectBaseRoute(m);
        if (!isDeepAstro && ShouldUseGeminiFirst())
            return (_config.GeminiBurnModel, maxTokens);
        if (isDeepAstro && string.Equals(_config.PrimaryProvider, "gemini", StringComparison.OrdinalIgnoreCase) && _gemini is not null)
            return (_config.FallbackModel, maxTokens);
        return (baseModel, maxTokens);
    }

    public async Task<GenerationResult?> Read(ReadingMaterial m, CancellationToken stop)
    {
        var (baseModel, maxTokens, isDeepAstro) = SelectBaseRoute(m);

        if (isDeepAstro)
        {
            if (_claude is not null && !string.Equals(_config.PrimaryProvider, "gemini", StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    return await _claude.Read(m, baseModel, maxTokens, stop);
                }
                catch (HttpRequestException) when (_gemini is not null && !IsGeminiCreditExhausted)
                {
                    _log?.LogWarning("Birincil derin astroloji sağlayıcısı geçici hata verdi; Gemini yedek deneniyor.");
                    return await TryGeminiWithTracking(m, _config.FallbackModel, maxTokens, stop);
                }
            }

            if (_gemini is not null && !IsGeminiCreditExhausted)
                return await TryGeminiWithTracking(m, _config.FallbackModel, maxTokens, stop);

            throw new InvalidOperationException("No AI provider configured for deep astrology reading.");
        }

        if (ShouldUseGeminiFirst())
        {
            try
            {
                var geminiResult = await _gemini!.Read(m, _config.GeminiBurnModel, maxTokens, stop);
                Interlocked.Exchange(ref _consecutiveGemini429, 0);
                return geminiResult;
            }
            catch (GeminiCreditExhaustedException ex)
            {
                var threshold = Math.Max(1, _config.GeminiExhaustionThreshold);
                if (ex.Permanent || Interlocked.Increment(ref _consecutiveGemini429) >= threshold)
                    MarkGeminiCreditExhausted(ex.Message);

                if (_claude is not null)
                {
                    _log?.LogWarning("Gemini isteği kredi/kota nedeniyle Claude Haiku ile kurtarılıyor.");
                    return await _claude.Read(m, baseModel, maxTokens, stop);
                }
                throw;
            }
            catch (HttpRequestException) when (_claude is not null)
            {
                _log?.LogWarning("Gemini geçici hata verdi; istek Claude Haiku ile tamamlanıyor.");
                return await _claude.Read(m, baseModel, maxTokens, stop);
            }
        }

        if (_claude is not null)
            return await _claude.Read(m, baseModel, maxTokens, stop);

        if (_gemini is not null)
            return await TryGeminiWithTracking(m, _config.FallbackModel, maxTokens, stop);

        throw new InvalidOperationException("No AI provider configured.");
    }

    private bool ShouldUseGeminiFirst()
    {
        if (_gemini is null) return false;
        if (string.Equals(_config.PrimaryProvider, "gemini", StringComparison.OrdinalIgnoreCase)) return true;
        if (string.Equals(_config.PrimaryProvider, "claude", StringComparison.OrdinalIgnoreCase)) return false;
        return _config.PreferGeminiWhileCreditAvailable && !IsGeminiCreditExhausted;
    }

    private (string BaseModel, int MaxOutputTokens, bool IsDeepAstro) SelectBaseRoute(ReadingMaterial m)
    {
        if (m.Kind == "astrology_calendar") return (_config.CoffeeFreeModel, 1000, false);
        if (m.Kind == "pendulum") return (_config.CoffeeFreeModel, 400, false);
        if (m.Kind is "natal" or "compatibility" or "karmic")
            return (_config.AstroDeepModel, 2400, true);
        if (m.Kind == "palm")
            return m.QuoteAmount == 0 ? (_config.CoffeeFreeModel, 1600, false) : (_config.CoffeePaidModel, 2200, false);
        if (m.Kind == "coffee")
            return m.QuoteAmount == 0 ? (_config.CoffeeFreeModel, 1200, false) : (_config.CoffeePaidModel, 1800, false);
        if (m.Kind == "dream")
            return (_config.DreamModel, 1200, false);
        if (m.Kind is "tarot" or "katina" or "iskambil" or "angel")
            return (_config.TarotModel, 1800, false);
        if (m.Kind is "solar" or "transit" or "lunar")
            return (_config.AstroStandardModel, 1800, false);
        if (m.Kind is "career_astro" or "numerology")
            return (_config.AstroStandardModel, 2000, false);
        return (_config.CoffeePaidModel, 1800, false);
    }

    private async Task<GenerationResult?> TryGeminiWithTracking(ReadingMaterial m, string model, int maxTokens, CancellationToken stop)
    {
        try
        {
            var result = await _gemini!.Read(m, model, maxTokens, stop);
            Interlocked.Exchange(ref _consecutiveGemini429, 0);
            return result;
        }
        catch (GeminiCreditExhaustedException ex)
        {
            var threshold = Math.Max(1, _config.GeminiExhaustionThreshold);
            if (ex.Permanent || Interlocked.Increment(ref _consecutiveGemini429) >= threshold)
                MarkGeminiCreditExhausted(ex.Message);
            throw;
        }
    }

    private void MarkGeminiCreditExhausted(string reason)
    {
        if (Interlocked.Exchange(ref _geminiCreditExhausted, 1) == 0)
        {
            _log?.LogWarning(
                "Gemini ön ödemeli kredisi tükendi ({Reason}); standart fallar otomatik olarak Claude Haiku modeline geçirildi.",
                reason);
        }

        if (string.IsNullOrWhiteSpace(_config.StateDir)) return;
        try
        {
            Directory.CreateDirectory(_config.StateDir);
            File.WriteAllText(
                Path.Combine(_config.StateDir, ExhaustedMarkerFile),
                $"{DateTimeOffset.UtcNow:O} {reason}");
        }
        catch
        {
            // Ignore state persistence failure so inference can proceed unimpeded.
        }
    }
}
