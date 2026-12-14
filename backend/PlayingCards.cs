internal static class PlayingCards
{
    private static readonly IReadOnlyDictionary<string, string> Suits = new Dictionary<string, string>
    {
        ["kupa"] = "Kupa", ["karo"] = "Karo", ["maca"] = "Maça", ["sinek"] = "Sinek"
    };
    private static readonly IReadOnlyDictionary<string, string> Ranks = new Dictionary<string, string>
    {
        ["asi"] = "Ası", ["ikilisi"] = "İkilisi", ["uclu"] = "Üçlüsü", ["dortlu"] = "Dörtlüsü",
        ["besli"] = "Beşlisi", ["altilisi"] = "Altılısı", ["yedilisi"] = "Yedilisi",
        ["sekizlisi"] = "Sekizlisi", ["dokuzlusu"] = "Dokuzlusu", ["onlusu"] = "Onlusu",
        ["valesi"] = "Valesi", ["kizi"] = "Kızı", ["papazi"] = "Papazı"
    };

    public static string DisplayName(string code)
    {
        var parts = code.StartsWith("iskambil-", StringComparison.Ordinal) ? code[9..].Split('_') : [];
        return parts.Length == 2 && Suits.TryGetValue(parts[0], out var suit) && Ranks.TryGetValue(parts[1], out var rank)
            ? $"{suit} {rank}" : code;
    }
}
