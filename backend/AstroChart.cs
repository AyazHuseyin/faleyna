using CosineKitty;

internal sealed record ChartInput(DateOnly Date, TimeOnly? Time, double Latitude, double Longitude, string Zone, int? OffsetMinutes);
internal sealed record PlanetPosition(string Body, double Longitude);
internal sealed record SkyPosition(string Body, double Azimuth, double Altitude);
internal sealed record AspectHit(string FirstBody, string SecondBody, string Aspect, double Orb);
internal sealed record ChartFacts(bool Approximate, PlanetPosition[] Planets, double? Ascendant, int[]? WholeSignHouses, AspectHit[]? Aspects = null);

internal sealed record SolarReturnInput(ChartInput Birth, int Year, double Latitude, double Longitude, string Zone, int? OffsetMinutes);
internal sealed record SolarReturnFacts(DateTimeOffset ReturnUtc, ChartFacts Chart);

internal sealed record TransitInput(ChartInput Birth, DateOnly StartDate, DateOnly EndDate);
internal sealed record TransitDay(DateOnly Date, PlanetPosition[] Planets, AspectHit[] Aspects);
internal sealed record TransitFacts(ChartFacts Natal, TransitDay[] Samples);

internal sealed record CompatibilityInput(ChartInput First, ChartInput Second, bool SecondPersonConsent);
internal sealed record CompatibilityFacts(ChartFacts First, ChartFacts Second, AspectHit[] Aspects);

internal static class AstroChart
{
    private static readonly Body[] Bodies = [Body.Sun,Body.Moon,Body.Mercury,Body.Venus,Body.Mars,
        Body.Jupiter,Body.Saturn,Body.Uranus,Body.Neptune,Body.Pluto];
    private static readonly (string Name, double Angle)[] MajorAspects = [("Conjunction",0),("Sextile",60),("Square",90),("Trine",120),("Opposition",180)];
    private static double Wrap(double angle) => (angle%360+360)%360;

    public static SkyPosition[] CalculateSkyPositions(DateTime utc, double latitude, double longitude)
    {
        if (!double.IsFinite(latitude) || !double.IsFinite(longitude) || Math.Abs(latitude) > 90 || Math.Abs(longitude) > 180)
            throw new ArgumentException("invalid_location");
        var time = new AstroTime(utc);
        var observer = new Observer(latitude, longitude, 0);
        return Bodies.Where(body => body != Body.Pluto).Select(body =>
        {
            var equator = Astronomy.Equator(body, time, observer, EquatorEpoch.OfDate, Aberration.Corrected);
            var horizon = Astronomy.Horizon(time, observer, equator.ra, equator.dec, Refraction.None);
            return new SkyPosition(body.ToString(), horizon.azimuth, horizon.altitude);
        }).ToArray();
    }

    private static DateTime ResolveUtc(DateOnly date, TimeOnly? time, double latitude, double longitude, string zoneId, int? offsetMinutes)
    {
        if (date.Year is < 1900 or > 2100 || Math.Abs(latitude)>90 || Math.Abs(longitude)>180)
            throw new ArgumentException("invalid_location_or_date");
        if (string.IsNullOrWhiteSpace(zoneId) || zoneId.Length>80 || !TimeZoneInfo.TryFindSystemTimeZoneById(zoneId,out var zone))
            throw new ArgumentException("unknown_time_zone");
        var local=date.ToDateTime(time ?? new TimeOnly(12,0),DateTimeKind.Unspecified);
        if (zone.IsInvalidTime(local)) throw new ArgumentException("nonexistent_local_time");
        var offsets=zone.IsAmbiguousTime(local) ? zone.GetAmbiguousTimeOffsets(local) : [zone.GetUtcOffset(local)];
        var offset=offsetMinutes is int m && m is >= -840 and <= 840 ? TimeSpan.FromMinutes(m) : offsets[0];
        if (offsets.Length>1 && offsetMinutes is null || !offsets.Contains(offset) || offsetMinutes is < -840 or > 840)
            throw new ArgumentException("select_utc_offset");
        return new DateTimeOffset(local,offset).UtcDateTime;
    }

    private static ChartFacts CalculateAt(AstroTime time, double latitude, double longitude, bool hasTime, bool includeAspects = false)
    {
        var planets=Bodies.Select(body=>{
            var vector=Astronomy.GeoVector(body,time,Aberration.Corrected);
            return new PlanetPosition(body.ToString(),Math.Round(Wrap(Astronomy.EquatorialToEcliptic(vector).elon),5)%360);
        }).ToArray();
        double? asc=null;
        int[]? houses=null;
        if (hasTime && Math.Abs(latitude)<66)
        {
            const double rad=Math.PI/180;
            var theta=(15*Astronomy.SiderealTime(time)+longitude)*rad;
            // True obliquity of date from the ecliptic north pole rotated into equatorial coordinates.
            var pole=Astronomy.RotateVector(Astronomy.Rotation_ECT_EQD(time),new AstroVector(0,0,1,time));
            var eps=Math.Acos(Math.Clamp(pole.z,-1,1));
            asc=Wrap(Math.Atan2(-Math.Cos(theta),Math.Sin(theta)*Math.Cos(eps)+Math.Tan(latitude*rad)*Math.Sin(eps))/rad+180);
            var first=(int)(asc.Value/30);
            houses=Enumerable.Range(0,12).Select(i=>(first+i)%12*30).ToArray();
        }
        return new(!hasTime,planets,asc,houses,includeAspects ? FindInternalAspects(planets,4.0) : null);
    }

    public static ChartFacts Calculate(ChartInput input)
    {
        var utc = ResolveUtc(input.Date, input.Time, input.Latitude, input.Longitude, input.Zone, input.OffsetMinutes);
        return CalculateAt(new AstroTime(utc), input.Latitude, input.Longitude, input.Time.HasValue, true);
    }

    public static SolarReturnFacts CalculateSolarReturn(SolarReturnInput input)
    {
        if (input.Year is < 1900 or > 2100 || Math.Abs(input.Latitude)>90 || Math.Abs(input.Longitude)>180)
            throw new ArgumentException("invalid_location_or_date");
        if (string.IsNullOrWhiteSpace(input.Zone) || input.Zone.Length>80 || !TimeZoneInfo.TryFindSystemTimeZoneById(input.Zone,out _))
            throw new ArgumentException("unknown_time_zone");
        var natal=Calculate(input.Birth);
        var sunLon=natal.Planets.Single(p=>p.Body=="Sun").Longitude;
        var anchor=new DateTime(input.Year, input.Birth.Date.Month, Math.Min(input.Birth.Date.Day, DateTime.DaysInMonth(input.Year, input.Birth.Date.Month)), 0, 0, 0, DateTimeKind.Utc).AddDays(-5);
        var exact=Astronomy.SearchSunLongitude(sunLon, new AstroTime(anchor), 15);
        if (exact is null) throw new ArgumentException("solar_return_not_found");
        var returnUtc=new DateTimeOffset(exact.ToUtcDateTime(), TimeSpan.Zero);
        return new(returnUtc, CalculateAt(exact, input.Latitude, input.Longitude, true, true));
    }

    private static AspectHit[] FindInternalAspects(PlanetPosition[] planets, double maxOrb)
    {
        var hits=new List<AspectHit>();
        for (int i=0; i<planets.Length; i++)
        {
            for (int j=i+1; j<planets.Length; j++)
            {
                var diff=Math.Abs(planets[i].Longitude-planets[j].Longitude);
                if (diff>180) diff=360-diff;
                foreach (var (name, angle) in MajorAspects)
                {
                    var orb=Math.Abs(diff-angle);
                    if (orb<=maxOrb) hits.Add(new(planets[i].Body,planets[j].Body,name,Math.Round(orb,2)));
                }
            }
        }
        return hits.OrderBy(h=>h.Orb).Take(12).ToArray();
    }

    private static AspectHit[] FindAspects(PlanetPosition[] first, PlanetPosition[] second, double maxOrb)
    {
        var hits=new List<AspectHit>();
        foreach (var a in first)
        {
            foreach (var b in second)
            {
                var diff=Math.Abs(a.Longitude-b.Longitude);
                if (diff>180) diff=360-diff;
                foreach (var (name, angle) in MajorAspects)
                {
                    var orb=Math.Abs(diff-angle);
                    if (orb<=maxOrb) hits.Add(new(a.Body,b.Body,name,Math.Round(orb,2)));
                }
            }
        }
        return hits.OrderBy(h=>h.Orb).Take(20).ToArray();
    }

    public static TransitFacts CalculateTransit(TransitInput input)
    {
        if (input.StartDate.Year is < 1900 or > 2100 || input.EndDate.Year is < 1900 or > 2100 ||
            input.EndDate < input.StartDate || input.EndDate.DayNumber - input.StartDate.DayNumber > 90)
            throw new ArgumentException("invalid_date_range");
        var natal=Calculate(input.Birth);
        var dates=new SortedSet<DateOnly>{input.StartDate, input.EndDate};
        if (input.EndDate.DayNumber - input.StartDate.DayNumber > 1)
            dates.Add(input.StartDate.AddDays((input.EndDate.DayNumber - input.StartDate.DayNumber)/2));
        var samples=dates.Select(d=>{
            var utc=d.ToDateTime(new TimeOnly(12,0), DateTimeKind.Utc);
            var tPlanets=CalculateAt(new AstroTime(utc), 0, 0, false).Planets;
            return new TransitDay(d, tPlanets, FindAspects(tPlanets, natal.Planets, 3.0));
        }).ToArray();
        return new(natal, samples);
    }

    public static CompatibilityFacts CalculateCompatibility(CompatibilityInput input)
    {
        if (!input.SecondPersonConsent) throw new ArgumentException("consent_required");
        var first=Calculate(input.First);
        var second=Calculate(input.Second);
        return new(first, second, FindAspects(first.Planets, second.Planets, 5.0));
    }

    public static IResult Endpoint(ChartInput input)
    {
        try {return Results.Ok(Calculate(input));}
        catch(ArgumentException e){return Results.BadRequest(new {code=e.Message});}
    }

    public static IResult SolarReturnEndpoint(SolarReturnInput input)
    {
        try {return Results.Ok(CalculateSolarReturn(input));}
        catch(ArgumentException e){return Results.BadRequest(new {code=e.Message});}
    }

    public static IResult TransitEndpoint(TransitInput input)
    {
        try {return Results.Ok(CalculateTransit(input));}
        catch(ArgumentException e){return Results.BadRequest(new {code=e.Message});}
    }

    public static IResult CompatibilityEndpoint(CompatibilityInput input)
    {
        try {return Results.Ok(CalculateCompatibility(input));}
        catch(ArgumentException e){return Results.BadRequest(new {code=e.Message});}
    }

    private static readonly string[] ZodiacTr =
    [
        "Koç", "Boğa", "İkizler", "Yengeç", "Aslan", "Başak",
        "Terazi", "Akrep", "Yay", "Oğlak", "Kova", "Balık"
    ];

    public static string SignNameTr(double longitude) => ZodiacTr[((int)(Wrap(longitude) / 30)) % 12];
    public static int SignDegree(double longitude) => (int)(Wrap(longitude) % 30);

    public sealed record SkyPlanet(string Body, string BodyTr, double Longitude, string Sign, int Degree, bool Retrograde);
    public sealed record LiveSkyFacts(
        string MoonPhaseName,
        int MoonIllumination,
        double MoonPhaseAngle,
        int DaysToFullMoon,
        int DaysToNewMoon,
        string MoonSign,
        string SunSign,
        bool MercuryRetrograde,
        SkyPlanet[] Planets);

    private static bool IsRetrograde(Body body, AstroTime time)
    {
        if (body is Body.Sun or Body.Moon) return false;
        var l1 = Wrap(Astronomy.EquatorialToEcliptic(Astronomy.GeoVector(body, time, Aberration.Corrected)).elon);
        var l2 = Wrap(Astronomy.EquatorialToEcliptic(Astronomy.GeoVector(body, time.AddDays(1), Aberration.Corrected)).elon);
        var diff = ((l2 - l1 + 540) % 360) - 180;
        return diff < 0;
    }

    public static LiveSkyFacts CalculateLiveSky(DateTime utcNow)
    {
        var t = new AstroTime(utcNow);
        var chart = CalculateAt(t, 41.0082, 28.9784, false, false);
        var phaseAngle = Astronomy.MoonPhase(t);
        var illumination = (int)Math.Round((1.0 - Math.Cos(phaseAngle * Math.PI / 180.0)) / 2.0 * 100.0);

        string phaseName = phaseAngle switch
        {
            < 22.5 or >= 337.5 => "Yeniay",
            < 67.5 => "Hilal (Büyüyen)",
            < 112.5 => "İlk Dördün",
            < 157.5 => "Büyüyen Ay",
            < 202.5 => "Dolunay",
            < 247.5 => "Küçülen Ay",
            < 292.5 => "Son Dördün",
            _ => "Hilal (Küçülen)"
        };

        var daysToFull = (int)Math.Ceiling(((180.0 - phaseAngle + 360.0) % 360.0) / 12.19);
        var daysToNew = (int)Math.Ceiling(((360.0 - phaseAngle) % 360.0) / 12.19);
        if (daysToFull == 0) daysToFull = 29;
        if (daysToNew == 0) daysToNew = 29;

        var bodyNamesTr = new Dictionary<string, string>
        {
            ["Sun"] = "Güneş", ["Moon"] = "Ay", ["Mercury"] = "Merkür",
            ["Venus"] = "Venüs", ["Mars"] = "Mars", ["Jupiter"] = "Jüpiter", ["Saturn"] = "Satürn",
            ["Uranus"] = "Uranüs", ["Neptune"] = "Neptün"
        };

        var skyPlanets = chart.Planets
            .Where(p => bodyNamesTr.ContainsKey(p.Body))
            .Select(p =>
            {
                var bodyEnum = Enum.Parse<Body>(p.Body);
                return new SkyPlanet(
                    p.Body,
                    bodyNamesTr[p.Body],
                    Math.Round(p.Longitude, 2),
                    SignNameTr(p.Longitude),
                    SignDegree(p.Longitude),
                    IsRetrograde(bodyEnum, t));
            })
            .ToArray();

        var moon = skyPlanets.First(p => p.Body == "Moon");
        var sun = skyPlanets.First(p => p.Body == "Sun");
        var mercuryRetro = skyPlanets.FirstOrDefault(p => p.Body == "Mercury")?.Retrograde ?? false;

        return new LiveSkyFacts(
            phaseName,
            illumination,
            Math.Round(phaseAngle, 1),
            daysToFull,
            daysToNew,
            moon.Sign,
            sun.Sign,
            mercuryRetro,
            skyPlanets);
    }

    public static IResult RisingCalcEndpoint(ChartInput input)
    {
        try
        {
            var facts = Calculate(input);
            var sun = facts.Planets.First(p => p.Body == "Sun");
            var moon = facts.Planets.First(p => p.Body == "Moon");
            return Results.Ok(new
            {
                approximate = facts.Approximate,
                sunSign = SignNameTr(sun.Longitude),
                sunDegree = SignDegree(sun.Longitude),
                moonSign = SignNameTr(moon.Longitude),
                moonDegree = SignDegree(moon.Longitude),
                risingSign = facts.Ascendant is double asc ? SignNameTr(asc) : null,
                risingDegree = facts.Ascendant is double asc2 ? SignDegree(asc2) : (int?)null
            });
        }
        catch (ArgumentException e)
        {
            return Results.BadRequest(new { code = e.Message });
        }
    }
}
