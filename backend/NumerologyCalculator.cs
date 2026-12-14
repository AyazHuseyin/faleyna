using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

internal sealed record NumerologyResult(
    string? FirstName,
    DateOnly BirthDate,
    int ReferenceYear,
    string? Focus,
    int LifePath,
    int Destiny,
    int SoulUrge,
    int Personality,
    int PersonalYear,
    string LifePathMeaning,
    string DestinyMeaning,
    string SoulUrgeMeaning,
    string PersonalityMeaning,
    string PersonalYearMeaning,
    string CalculationSummary);

internal static class NumerologyCalculator
{
    private static readonly CultureInfo TrCulture = CultureInfo.GetCultureInfo("tr-TR");

    private static readonly HashSet<char> TrVowels = ['A', 'E', 'I', 'İ', 'O', 'Ö', 'U', 'Ü'];

    private static readonly IReadOnlyDictionary<char, int> LetterValues = new Dictionary<char, int>
    {
        ['A'] = 1, ['J'] = 1, ['S'] = 1, ['Ş'] = 1,
        ['B'] = 2, ['K'] = 2, ['T'] = 2,
        ['C'] = 3, ['Ç'] = 3, ['L'] = 3, ['U'] = 3, ['Ü'] = 3,
        ['D'] = 4, ['M'] = 4, ['V'] = 4,
        ['E'] = 5, ['N'] = 5, ['W'] = 5,
        ['F'] = 6, ['O'] = 6, ['Ö'] = 6, ['X'] = 6,
        ['G'] = 7, ['Ğ'] = 7, ['P'] = 7, ['Y'] = 7,
        ['H'] = 8, ['Q'] = 8, ['Z'] = 8,
        ['I'] = 9, ['İ'] = 9, ['R'] = 9
    };

    private static readonly IReadOnlyDictionary<int, string> Archetypes = new Dictionary<int, string>
    {
        [1] = "Öncülük, bağımsızlık, kararlı irade ve kendi yolunu çizme enerjisi",
        [2] = "Uyum, diplomasi, empati, incelik ve ortaklıkta denge kurma becerisi",
        [3] = "İfade gücü, yaratıcılık, sosyallik, neşe ve sözel/sanatsal üretim",
        [4] = "Düzen, emek, güvenilirlik, sabırlı inşa ve somut temeller kurma",
        [5] = "Özgürlük, değişim, merak, esneklik ve yeni deneyimlerle beslenme",
        [6] = "Sorumluluk, şefkat, aile/yuva sıcaklığı, estetik ve iyileştirici koruma",
        [7] = "Derin düşünme, analiz, sezgi, içsel arayış ve bilgiyle olgunlaşma",
        [8] = "Yönetim, maddi-manevi güç dengesi, hedef odaklılık ve otorite",
        [9] = "Bütüncül bakış, merhamet, bilgelik, tamamlama ve paylaşımcı idealizm",
        [11] = "Ana Sayı 11 (kök 2): Yüksek sezgi, ilham, hassas algı ve rehberlik potansiyeli",
        [22] = "Ana Sayı 22 (kök 4): Büyük fikirleri gerçek hayata indiren usta kurucu enerjisi",
        [33] = "Ana Sayı 33 (kök 6): Koşulsuz şefkat, öğreticilik ve topluluğu besleyen sorumluluk"
    };

    private static readonly Regex IsoDateRegex = new(@"\b(19\d{2}|20\d{2})-(\d{1,2})-(\d{1,2})\b", RegexOptions.Compiled);
    private static readonly Regex TrDateRegex = new(@"\b(\d{1,2})\.(\d{1,2})\.(19\d{2}|20\d{2})\b", RegexOptions.Compiled);

    public static int? GetLetterValue(char ch)
    {
        var normalized = ch.ToString().Normalize(NormalizationForm.FormC);
        var upper = normalized.ToUpper(TrCulture)[0];
        return LetterValues.TryGetValue(upper, out var val) ? val : null;
    }

    public static bool IsTurkishVowel(char ch)
    {
        var upper = ch.ToString().Normalize(NormalizationForm.FormC).ToUpper(TrCulture)[0];
        return TrVowels.Contains(upper);
    }

    public static int ReduceWithMasters(int value)
    {
        var current = Math.Abs(value);
        while (current > 9 && current is not (11 or 22 or 33))
        {
            var sum = 0;
            while (current > 0)
            {
                sum += current % 10;
                current /= 10;
            }
            current = sum;
        }
        return current;
    }

    public static NumerologyResult Calculate(string fullName, DateOnly birthDate, int referenceYear, string? focus = null)
    {
        var cleanName = (fullName ?? string.Empty).Trim().Normalize(NormalizationForm.FormC);
        var words = cleanName
            .Split([' ', '\t', '-', '\r', '\n'], StringSplitOptions.RemoveEmptyEntries);

        var firstName = words.Length > 0 ? words[0] : null;

        int lifePath = ReduceWithMasters(
            ReduceWithMasters(birthDate.Year) +
            ReduceWithMasters(birthDate.Month) +
            ReduceWithMasters(birthDate.Day));

        int personalYear = ReduceWithMasters(
            ReduceWithMasters(birthDate.Month) +
            ReduceWithMasters(birthDate.Day) +
            ReduceWithMasters(referenceYear));

        int destinyWordSum = 0;
        int soulWordSum = 0;
        int personalityWordSum = 0;
        int rawLetters = 0;
        int rawVowels = 0;
        int rawConsonants = 0;

        foreach (var word in words)
        {
            int wAll = 0;
            int wVowel = 0;
            int wConsonant = 0;
            foreach (var ch in word)
            {
                var val = GetLetterValue(ch);
                if (val is null) continue;
                wAll += val.Value;
                rawLetters += val.Value;
                if (IsTurkishVowel(ch))
                {
                    wVowel += val.Value;
                    rawVowels += val.Value;
                }
                else
                {
                    wConsonant += val.Value;
                    rawConsonants += val.Value;
                }
            }
            if (wAll > 0) destinyWordSum += ReduceWithMasters(wAll);
            if (wVowel > 0) soulWordSum += ReduceWithMasters(wVowel);
            if (wConsonant > 0) personalityWordSum += ReduceWithMasters(wConsonant);
        }

        int destiny = destinyWordSum > 0 ? ReduceWithMasters(destinyWordSum) : lifePath;
        int soulUrge = soulWordSum > 0 ? ReduceWithMasters(soulWordSum) : ReduceWithMasters(rawVowels > 0 ? rawVowels : 1);
        int personality = personalityWordSum > 0 ? ReduceWithMasters(personalityWordSum) : ReduceWithMasters(rawConsonants > 0 ? rawConsonants : 1);

        var summary =
            $"Pisagor Ekolü Hesap Özeti (Referans Yıl {referenceYear}): " +
            $"Doğum tarihi ({birthDate:dd.MM.yyyy}) -> Yaşam Yolu {FormatNumber(lifePath)}; " +
            $"Ad toplamı ({rawLetters}) -> Kader/İfade {FormatNumber(destiny)}; " +
            $"Sesli harf toplamı ({rawVowels}) -> Ruh Güdüsü {FormatNumber(soulUrge)}; " +
            $"Sessiz harf toplamı ({rawConsonants}) -> Kişilik {FormatNumber(personality)}; " +
            $"Kişisel Yıl ({birthDate.Day:D2}.{birthDate.Month:D2}.{referenceYear}) -> {FormatNumber(personalYear)}.";

        return new NumerologyResult(
            firstName,
            birthDate,
            referenceYear,
            string.IsNullOrWhiteSpace(focus) ? null : focus.Trim(),
            lifePath,
            destiny,
            soulUrge,
            personality,
            personalYear,
            MeaningFor(lifePath),
            MeaningFor(destiny),
            MeaningFor(soulUrge),
            MeaningFor(personality),
            MeaningFor(personalYear),
            summary);
    }

    public static NumerologyResult? TryCalculateFromNote(string? note, int referenceYear)
    {
        if (string.IsNullOrWhiteSpace(note)) return null;

        string? fullName = null;
        string? dateStr = null;
        string? focus = null;

        foreach (var rawLine in note.Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries))
        {
            var line = rawLine.Trim();
            if (line.StartsWith("Ad Soyad:", StringComparison.OrdinalIgnoreCase))
                fullName = line["Ad Soyad:".Length..].Trim();
            else if (line.StartsWith("Doğum Tarihi:", StringComparison.OrdinalIgnoreCase))
                dateStr = line["Doğum Tarihi:".Length..].Trim();
            else if (line.StartsWith("Odak / Niyet:", StringComparison.OrdinalIgnoreCase))
                focus = line["Odak / Niyet:".Length..].Trim();
        }

        if (!TryParseDate(dateStr ?? note, out var birthDate))
            return null;

        if (string.IsNullOrWhiteSpace(fullName))
        {
            var fallbackText = Regex.Replace(note, @"Doğum Tarihi:.*|Odak / Niyet:.*", "", RegexOptions.IgnoreCase).Trim();
            fullName = string.IsNullOrWhiteSpace(fallbackText) ? "Danışan" : fallbackText;
        }

        return Calculate(fullName, birthDate, referenceYear, focus);
    }

    private static bool TryParseDate(string input, out DateOnly date)
    {
        if (DateOnly.TryParseExact(input.Trim(), ["yyyy-MM-dd", "dd.MM.yyyy", "d.M.yyyy", "yyyy/MM/dd"],
            CultureInfo.InvariantCulture, DateTimeStyles.None, out date))
            return true;

        var isoMatch = IsoDateRegex.Match(input);
        if (isoMatch.Success &&
            int.TryParse(isoMatch.Groups[1].Value, out var y) &&
            int.TryParse(isoMatch.Groups[2].Value, out var m) &&
            int.TryParse(isoMatch.Groups[3].Value, out var d) &&
            DateOnly.TryParse($"{y:D4}-{m:D2}-{d:D2}", CultureInfo.InvariantCulture, DateTimeStyles.None, out date))
            return true;

        var trMatch = TrDateRegex.Match(input);
        if (trMatch.Success &&
            int.TryParse(trMatch.Groups[1].Value, out d) &&
            int.TryParse(trMatch.Groups[2].Value, out m) &&
            int.TryParse(trMatch.Groups[3].Value, out y) &&
            DateOnly.TryParse($"{y:D4}-{m:D2}-{d:D2}", CultureInfo.InvariantCulture, DateTimeStyles.None, out date))
            return true;

        date = default;
        return false;
    }

    private static string MeaningFor(int number) =>
        Archetypes.TryGetValue(number, out var m) ? m : Archetypes.GetValueOrDefault(ReduceWithMasters(number), "İçsel denge ve kişisel farkındalık");

    private static string FormatNumber(int n) => n is 11 or 22 or 33 ? $"{n} (Ana Sayı)" : n.ToString(CultureInfo.InvariantCulture);
}
