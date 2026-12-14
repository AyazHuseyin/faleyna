using System.Globalization;
using System.Text.Json;

internal sealed record CometPosition(string Name, double RaHours, double DecDegrees);

internal static class CometEphemeris
{
    private static readonly SemaphoreSlim Gate = new(1, 1);
    private static readonly (string Designation, string Name)[] Comets =
        [("1P", "Halley"), ("2P", "Encke"), ("12P", "Pons-Brooks")];
    private static DateTime expires;
    private static CometPosition[] cached = [];

    public static async Task<CometPosition[]> GetAsync(IHttpClientFactory factory, CancellationToken ct)
    {
        await Gate.WaitAsync(ct);
        try
        {
            if (DateTime.UtcNow < expires) return cached;
            var utc = DateTime.UtcNow;
            var hour = new DateTime(utc.Year, utc.Month, utc.Day, utc.Hour, 0, 0, DateTimeKind.Utc);
            using var client = factory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(5);
            client.DefaultRequestHeaders.UserAgent.ParseAdd("Faleyna/2.0 (destek@faleyna.com)");
            var results = new List<CometPosition>();
            foreach (var comet in Comets)
            {
                var position = await FetchAsync(client, comet.Designation, comet.Name, hour, utc, ct);
                if (position is not null) results.Add(position);
            }
            cached = results.ToArray();
            expires = DateTime.UtcNow.AddMinutes(cached.Length < Comets.Length ? 15 : 30);
            return cached;
        }
        finally { Gate.Release(); }
    }

    private static async Task<CometPosition?> FetchAsync(HttpClient client, string designation, string name, DateTime hour, DateTime now, CancellationToken ct)
    {
        var parameters = new Dictionary<string, string>
        {
            ["format"] = "json", ["COMMAND"] = $"'DES={designation};CAP;NOFRAG'", ["OBJ_DATA"] = "'NO'",
            ["MAKE_EPHEM"] = "'YES'", ["EPHEM_TYPE"] = "'OBSERVER'", ["CENTER"] = "'500@399'",
            ["START_TIME"] = $"'{hour:yyyy-MM-dd HH:mm}'", ["STOP_TIME"] = $"'{hour.AddHours(1):yyyy-MM-dd HH:mm}'",
            ["STEP_SIZE"] = "'1h'", ["QUANTITIES"] = "'1'", ["ANG_FORMAT"] = "'DEG'", ["CSV_FORMAT"] = "'YES'"
        };
        var query = string.Join("&", parameters.Select(p => $"{p.Key}={Uri.EscapeDataString(p.Value)}"));
        try
        {
            using var response = await client.GetAsync("https://ssd.jpl.nasa.gov/api/horizons.api?" + query, ct);
            response.EnsureSuccessStatusCode();
            using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
            if (!json.RootElement.TryGetProperty("signature", out var signature) ||
                !signature.TryGetProperty("version", out var version) || version.GetString() != "1.2") return null;
            if (!json.RootElement.TryGetProperty("result", out var property)) return null;
            var result = property.GetString() ?? "";
            var start = result.IndexOf("$$SOE", StringComparison.Ordinal);
            var end = result.IndexOf("$$EOE", StringComparison.Ordinal);
            if (start < 0 || end <= start) return null;
            var rows = result[(start + 5)..end].Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            if (rows.Length < 2) return null;
            var first = rows[0].Split(',');
            var second = rows[1].Split(',');
            if (first.Length < 5 || second.Length < 5 ||
                !double.TryParse(first[3], NumberStyles.Float, CultureInfo.InvariantCulture, out var ra1) ||
                !double.TryParse(first[4], NumberStyles.Float, CultureInfo.InvariantCulture, out var dec1) ||
                !double.TryParse(second[3], NumberStyles.Float, CultureInfo.InvariantCulture, out var ra2) ||
                !double.TryParse(second[4], NumberStyles.Float, CultureInfo.InvariantCulture, out var dec2)) return null;
            var fraction = (now - hour).TotalHours;
            var difference = ((ra2 - ra1 + 540) % 360) - 180;
            return new CometPosition(name, ((ra1 + difference * fraction + 360) % 360) / 15, dec1 + (dec2 - dec1) * fraction);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException) { return null; }
    }
}
