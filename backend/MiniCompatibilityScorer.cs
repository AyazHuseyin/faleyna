using System.Globalization;

internal sealed record MiniCompatibilityResult(
    string CanonicalA,
    string CanonicalB,
    string SignATr,
    string SignBTr,
    int Score,
    string[] ActiveFactorsTr,
    string FallbackSummaryTr,
    AstroChart.LiveSkyFacts Sky);

internal static class MiniCompatibilityScorer
{
    private enum Element { Fire, Earth, Air, Water }
    private enum Modality { Cardinal, Fixed, Mutable }

    private sealed record SignMeta(
        string Slug,
        string NameTr,
        int Index,
        Element Element,
        Modality Modality,
        string RulerBody,
        string RulerTr,
        double MidpointLongitude);

    private static readonly IReadOnlyDictionary<string, SignMeta> Signs = new Dictionary<string, SignMeta>(StringComparer.OrdinalIgnoreCase)
    {
        ["koc"] = new("koc", "Koç", 0, Element.Fire, Modality.Cardinal, "Mars", "Mars", 15.0),
        ["boga"] = new("boga", "Boğa", 1, Element.Earth, Modality.Fixed, "Venus", "Venüs", 45.0),
        ["ikizler"] = new("ikizler", "İkizler", 2, Element.Air, Modality.Mutable, "Mercury", "Merkür", 75.0),
        ["yengec"] = new("yengec", "Yengeç", 3, Element.Water, Modality.Cardinal, "Moon", "Ay", 105.0),
        ["aslan"] = new("aslan", "Aslan", 4, Element.Fire, Modality.Fixed, "Sun", "Güneş", 135.0),
        ["basak"] = new("basak", "Başak", 5, Element.Earth, Modality.Mutable, "Mercury", "Merkür", 165.0),
        ["terazi"] = new("terazi", "Terazi", 6, Element.Air, Modality.Cardinal, "Venus", "Venüs", 195.0),
        ["akrep"] = new("akrep", "Akrep", 7, Element.Water, Modality.Fixed, "Mars", "Mars", 225.0),
        ["yay"] = new("yay", "Yay", 8, Element.Fire, Modality.Mutable, "Jupiter", "Jüpiter", 255.0),
        ["oglak"] = new("oglak", "Oğlak", 9, Element.Earth, Modality.Cardinal, "Saturn", "Satürn", 285.0),
        ["kova"] = new("kova", "Kova", 10, Element.Air, Modality.Fixed, "Saturn", "Satürn", 315.0),
        ["balik"] = new("balik", "Balık", 11, Element.Water, Modality.Mutable, "Jupiter", "Jüpiter", 345.0)
    };

    private static readonly (string Body, double Weight)[] FastPlanets =
    [
        ("Moon", 1.45),
        ("Venus", 1.25),
        ("Sun", 0.95),
        ("Mercury", 0.90),
        ("Mars", 0.80)
    ];

    private static readonly (string NameEn, string NameTr, double Angle, double HarmonySign)[] AspectTable =
    [
        ("Conjunction", "Kavuşum", 0.0, 1.0),
        ("Sextile", "Altmışlık", 60.0, 0.72),
        ("Square", "Kare", 90.0, -0.78),
        ("Trine", "Üçgen", 120.0, 0.92),
        ("Opposition", "Karşıt", 180.0, -0.48)
    ];

    public static bool IsSupportedSign(string? slug) =>
        !string.IsNullOrWhiteSpace(slug) && Signs.ContainsKey(slug.Trim());

    public static MiniCompatibilityResult Calculate(string slugA, string slugB, DateOnly istanbulDay)
    {
        var normA = slugA.Trim().ToLowerInvariant();
        var normB = slugB.Trim().ToLowerInvariant();
        if (!Signs.TryGetValue(normA, out var metaInputA) || !Signs.TryGetValue(normB, out var metaInputB))
            throw new ArgumentException("unknown_zodiac_sign");

        var swap = string.CompareOrdinal(metaInputA.Slug, metaInputB.Slug) > 0;
        var first = swap ? metaInputB : metaInputA;
        var second = swap ? metaInputA : metaInputB;

        // Canonical Istanbul noon (09:00 UTC) so the daily sky ephemeris is 100% deterministic for the same day.
        var canonicalUtc = istanbulDay.ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc);
        var sky = AstroChart.CalculateLiveSky(canonicalUtc);
        var planetMap = sky.Planets.ToDictionary(p => p.Body, StringComparer.OrdinalIgnoreCase);

        var factors = new List<(double Impact, string Description)>();

        // 1. Base Synastry Harmony (sign distance & element/modality relationship)
        var stepDiff = Math.Abs(first.Index - second.Index);
        var aspectSteps = Math.Min(stepDiff, 12 - stepDiff);
        double score = aspectSteps switch
        {
            4 => 83.0,   // Trine (same element, 120°)
            2 => 80.0,   // Sextile (compatible Fire-Air / Earth-Water, 60°)
            0 => 78.0,   // Same sign conjunction (0°)
            6 => 76.0,   // Opposition polarity (180°)
            1 or 5 => 71.5, // Semisextile / Quincunx (30° / 150°)
            _ => 69.0    // Square (90°, same modality friction/attraction, e.g. Oglak-Terazi)
        };

        factors.Add((1.0, aspectSteps switch
        {
            4 => $"{first.NameTr} ve {second.NameTr} aynı elementte doğal üçgen uyum akışı taşıyor",
            2 => $"{first.NameTr} ve {second.NameTr} tamamlayıcı elementlerde destekleyici altmışlık açıda",
            0 => $"Aynı burç kavuşumu: ortak ritim ve güçlü aynalama",
            6 => $"{first.NameTr} ve {second.NameTr} karşıt burç ekseninde birbirini tamamlayan çekim sunuyor",
            1 or 5 => $"{first.NameTr} ve {second.NameTr} farklı ritimleri merakla dengelemeye açık",
            _ => $"{first.NameTr} ve {second.NameTr} dinamik kare açıda: güçlü çekimle birlikte ortak dil kurmak önemli"
        }));

        // 2. Daily fast-planet transits to both sign midpoints
        const double SignOrb = 14.0;
        bool sameSign = first.Slug == second.Slug;
        SignMeta[] targets = sameSign ? [first] : [first, second];
        double targetScale = sameSign ? 1.35 : 1.0;

        foreach (var (body, weight) in FastPlanets)
        {
            if (!planetMap.TryGetValue(body, out var planet)) continue;
            foreach (var sign in targets)
            {
                var sep = ShortestAngle(planet.Longitude, sign.MidpointLongitude);
                foreach (var (nameEn, nameTr, angle, baseHarmony) in AspectTable)
                {
                    var orb = Math.Abs(sep - angle);
                    if (orb > SignOrb) continue;

                    var closeness = 1.0 - (orb / SignOrb);
                    double delta;
                    if (nameEn == "Conjunction")
                    {
                        var boost = body == "Mars" ? 1.9 : 3.4;
                        delta = boost * weight * (0.45 + 0.55 * closeness);
                    }
                    else if (nameEn == "Opposition" && body == "Venus")
                    {
                        delta = 0.9 * weight * closeness;
                    }
                    else
                    {
                        delta = 3.2 * baseHarmony * weight * (0.42 + 0.58 * closeness);
                    }

                    delta *= targetScale;
                    score += delta;

                    if (Math.Abs(delta) >= 1.55)
                    {
                        var tone = delta >= 0 ? "destekleyici" : "dikkat isteyen";
                        factors.Add((Math.Abs(delta),
                            $"{planet.BodyTr} {planet.Sign} ({planet.Degree}°): {sign.NameTr} ile {tone} {nameTr.ToLower(CultureInfo.GetCultureInfo("tr-TR"))} görünümünde"));
                    }
                    break;
                }
            }
        }

        // 3. Ruling planets' live aspect in today's sky
        const double RulerOrb = 9.0;
        if (planetMap.TryGetValue(first.RulerBody, out var ruler1) &&
            planetMap.TryGetValue(second.RulerBody, out var ruler2))
        {
            var effectiveSecond = first.RulerBody == second.RulerBody
                ? planetMap.GetValueOrDefault(first.RulerBody == "Venus" ? "Moon" : "Venus")
                : ruler2;

            if (effectiveSecond is not null)
            {
                var rulerScale = first.RulerBody == second.RulerBody ? 0.70 : 1.0;
                var sep = ShortestAngle(ruler1.Longitude, effectiveSecond.Longitude);
                foreach (var (nameEn, nameTr, angle, _) in AspectTable)
                {
                    var orb = Math.Abs(sep - angle);
                    if (orb > RulerOrb) continue;

                    var closeness = 1.0 - (orb / RulerOrb);
                    double delta = nameEn switch
                    {
                        "Conjunction" or "Trine" => 3.8 * (0.40 + 0.60 * closeness),
                        "Sextile" => 2.6 * (0.40 + 0.60 * closeness),
                        _ => -2.8 * (0.40 + 0.60 * closeness)
                    } * rulerScale;

                    score += delta;
                    if (Math.Abs(delta) >= 1.1)
                    {
                        var pairDesc = first.RulerBody == second.RulerBody
                            ? $"Ortak yönetici {ruler1.BodyTr} ile {effectiveSecond.BodyTr}"
                            : $"Yönetici gezegenler {ruler1.BodyTr} ({ruler1.Sign}) ve {effectiveSecond.BodyTr} ({effectiveSecond.Sign})";
                        factors.Add((Math.Abs(delta) + 0.4,
                            $"{pairDesc} bugün {nameTr.ToLower(CultureInfo.GetCultureInfo("tr-TR"))} açısında"));
                    }
                    break;
                }
            }
        }

        // 4. Lunar phase & retrograde daily sensitivity
        var isWarmPair = IsWarmElement(first.Element) && IsWarmElement(second.Element);
        var isCoolPair = !IsWarmElement(first.Element) && !IsWarmElement(second.Element);
        var phaseRad = sky.MoonPhaseAngle * Math.PI / 180.0;
        double phaseWave = isWarmPair
            ? Math.Sin(phaseRad)
            : isCoolPair
                ? Math.Cos((sky.MoonPhaseAngle - 120.0) * Math.PI / 180.0)
                : 0.5 * (Math.Sin(phaseRad) + Math.Cos((sky.MoonPhaseAngle - 120.0) * Math.PI / 180.0));
        score += 1.65 * phaseWave;

        if (sky.MercuryRetrograde)
        {
            score -= 1.8;
            factors.Add((2.5, "Merkür retrosu aktif: konuşurken varsayımlardan kaçınıp netleşmek iyi gelir"));
        }

        var venusRetro = planetMap.TryGetValue("Venus", out var venus) && venus.Retrograde;
        if (venusRetro)
        {
            score -= 2.2;
            factors.Add((2.6, "Venüs retrosu aktif: duygusal beklentilerde eski meseleleri sakinlikle konuşmak gerekir"));
        }

        var finalScore = Math.Clamp((int)Math.Round(score, MidpointRounding.AwayFromZero), 55, 98);

        var topFactors = factors
            .OrderByDescending(f => f.Impact)
            .Select(f => f.Description)
            .Distinct()
            .Take(5)
            .ToArray();

        var moon = planetMap["Moon"];
        var venusSign = planetMap.TryGetValue("Venus", out var v) ? v.Sign : sky.SunSign;
        var fallback = BuildFallbackSummary(metaInputA.NameTr, metaInputB.NameTr, finalScore, sky, moon, venusSign, venusRetro);

        return new MiniCompatibilityResult(
            first.Slug,
            second.Slug,
            metaInputA.NameTr,
            metaInputB.NameTr,
            finalScore,
            topFactors,
            fallback,
            sky);
    }

    private static bool IsWarmElement(Element element) => element is Element.Fire or Element.Air;

    private static double ShortestAngle(double a, double b)
    {
        var diff = Math.Abs(a - b) % 360.0;
        return diff > 180.0 ? 360.0 - diff : diff;
    }

    private static string BuildFallbackSummary(
        string signATr,
        string signBTr,
        int score,
        AstroChart.LiveSkyFacts sky,
        AstroChart.SkyPlanet moon,
        string venusSign,
        bool venusRetro)
    {
        var tone = score switch
        {
            >= 86 => "doğal bir sıcaklık ve kolay anlaşma akışı getiriyor",
            >= 75 => "karşılıklı merakı besleyen dengeli bir çekim alanı açıyor",
            _ => "farklı beklentileri konuşarak ortak paydada buluşturmayı ödüllendiriyor"
        };
        var extra = sky.MercuryRetrograde || venusRetro
            ? "Sözleri yarıda kesmeden dinlemek küçük yanlış anlaşılmaları kolayca çözer."
            : "Küçük bir kahve molası ya da içten bir mesaj bağı güçlendirmek için yeterli.";
        return $"{sky.MoonPhaseName} fazında Ay {moon.Sign} ({moon.Degree}°), Venüs ise {venusSign} burcunda ilerlerken bugün {signATr} ile {signBTr} arasındaki uyum %{score} seviyesinde {tone}. {extra}";
    }
}
