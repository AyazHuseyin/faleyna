internal static class PushCopy
{
    public const string GenericReadingReady = "Falın hazır! Yorumunu okumak için dokun.";

    public static string FormatReadingReady(string? kind, string? advisorDisplayName)
    {
        var advisor = SanitizeName(advisorDisplayName);
        var normKind = (kind ?? string.Empty).Trim().ToLowerInvariant();

        if (!string.IsNullOrEmpty(advisor))
        {
            return normKind switch
            {
                "coffee" => $"{advisor} kahve falını yorumladı.",
                "tarot" => $"{advisor} tarot yorumunu yaptı.",
                "katina" => $"{advisor} Katina aşk açılımını yorumladı.",
                "iskambil" => $"{advisor} iskambil falını yorumladı.",
                "angel" => $"{advisor} melek kartları yorumunu hazırladı.",
                "palm" => $"{advisor} el falını yorumladı.",
                "dream" => $"{advisor} rüya yorumunu tamamladı.",
                "numerology" => $"{advisor} numeroloji analizini hazırladı.",
                "natal" => $"{advisor} doğum haritanı hazırladı.",
                "solar" => $"{advisor} yıllık güneş dönüşü haritanı yorumladı.",
                "transit" => $"{advisor} transit yorumunu tamamladı.",
                "compatibility" => $"{advisor} aşk ve uyum haritanızı yorumladı.",
                "career_astro" => $"{advisor} kariyer ve para haritanı yorumladı.",
                "lunar" => $"{advisor} Yeniay & Dolunay yorumunu hazırladı.",
                "karmic" => $"{advisor} karmik astroloji yorumunu tamamladı.",
                _ => $"{advisor} fal yorumunu hazırladı."
            };
        }

        return normKind switch
        {
            "coffee" => "Kahve falın yorumlandı! Okumak için dokun.",
            "tarot" => "Tarot yorumun hazır! Okumak için dokun.",
            "katina" => "Katina aşk falın yorumlandı! Okumak için dokun.",
            "iskambil" => "İskambil falın yorumlandı! Okumak için dokun.",
            "angel" => "Melek kartları yorumun hazır! Okumak için dokun.",
            "palm" => "El falın yorumlandı! Okumak için dokun.",
            "dream" => "Rüya yorumun hazır! Okumak için dokun.",
            "numerology" => "Numeroloji analizin hazır! Okumak için dokun.",
            "natal" => "Doğum haritan hazır! Yorumunu okumak için dokun.",
            "solar" => "Güneş dönüşü haritan hazır! Okumak için dokun.",
            "transit" => "Transit haritan yorumlandı! Okumak için dokun.",
            "compatibility" => "Aşk ve uyum analizin hazır! Okumak için dokun.",
            "career_astro" => "Kariyer ve para haritan hazır! Okumak için dokun.",
            "lunar" => "Yeniay & Dolunay yorumun hazır! Okumak için dokun.",
            "karmic" => "Karmik astroloji yorumun hazır! Okumak için dokun.",
            _ => GenericReadingReady
        };
    }

    private static string SanitizeName(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
        var collapsed = string.Join(' ', raw.Trim().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        return collapsed.Length > 60 ? collapsed[..60] : collapsed;
    }
}
