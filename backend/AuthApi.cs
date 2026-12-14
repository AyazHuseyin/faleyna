using System.Collections.Concurrent;
using System.Net;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;
using Npgsql;

internal static class AuthSession
{
    public const string Query = """
        SELECT account_id FROM app.session WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now()
        """;

    public static byte[]? TokenHash(HttpContext context)
    {
        context.Response.Headers.CacheControl = "private, no-store";
        var header = context.Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)) return null;
        var token = header[7..];
        return token.Length is >= 32 and <= 256 ? SHA256.HashData(Encoding.UTF8.GetBytes(token)) : null;
    }

    public static byte[] HashSecret(string raw) => SHA256.HashData(Encoding.UTF8.GetBytes(raw));

    public static string NewSecret(int bytes = 32) =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(bytes)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}

internal static class PasswordHasher
{
    private const int Iterations = 120_000;
    public static string Hash(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var key = Rfc2898DeriveBytes.Pbkdf2(password, salt, Iterations, HashAlgorithmName.SHA256, 32);
        return $"pbkdf2_sha256${Iterations}${Convert.ToBase64String(salt)}${Convert.ToBase64String(key)}";
    }

    public static bool Verify(string password, string? encoded)
    {
        if (string.IsNullOrEmpty(encoded)) return false;
        var parts = encoded.Split('$');
        if (parts.Length != 4 || parts[0] != "pbkdf2_sha256" || !int.TryParse(parts[1], out var iter) || iter < 100_000)
            return false;
        try
        {
            var salt = Convert.FromBase64String(parts[2]);
            var expected = Convert.FromBase64String(parts[3]);
            var actual = Rfc2898DeriveBytes.Pbkdf2(password, salt, iter, HashAlgorithmName.SHA256, expected.Length);
            return CryptographicOperations.FixedTimeEquals(actual, expected);
        }
        catch (FormatException) { return false; }
    }
}

internal static class OidcVerifier
{
    private static readonly ConcurrentDictionary<string, (DateTimeOffset ExpiresAt, string JwksJson)> JwksCache = new();

    private static byte[] DecodeBase64Url(string input)
    {
        var s = input.Replace('-', '+').Replace('_', '/');
        return Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '='));
    }

    public static async Task<(string Subject, string Email)?> VerifyAsync(
        string idToken,
        string provider,
        IConfiguration config,
        IHttpClientFactory httpFactory,
        CancellationToken ct)
    {
        string? jwksJson = provider == "google" ? config["Auth:GoogleJwksJson"] : config["Auth:AppleJwksJson"];
        string? expectedAud = provider == "google"
            ? config["Auth:GoogleClientId"]
            : (config["Auth:AppleBundleId"] ?? config["Auth:AppleClientId"]);
        if (string.IsNullOrWhiteSpace(expectedAud)) return null;

        if (string.IsNullOrWhiteSpace(jwksJson))
        {
            var jwksUrl = provider == "google"
                ? (config["Auth:GoogleJwksUrl"] ?? "https://www.googleapis.com/oauth2/v3/certs")
                : (config["Auth:AppleJwksUrl"] ?? "https://appleid.apple.com/auth/keys");
            if (JwksCache.TryGetValue(jwksUrl, out var cached) && cached.ExpiresAt > DateTimeOffset.UtcNow)
            {
                jwksJson = cached.JwksJson;
            }
            else
            {
                try
                {
                    using var client = httpFactory.CreateClient();
                    client.Timeout = TimeSpan.FromSeconds(5);
                    jwksJson = await client.GetStringAsync(jwksUrl, ct);
                    JwksCache[jwksUrl] = (DateTimeOffset.UtcNow.AddHours(1), jwksJson);
                }
                catch
                {
                    return null;
                }
            }
        }
        return VerifyTokenJson(idToken, provider, jwksJson, expectedAud);
    }

    public static (string Subject, string Email)? Verify(string idToken, string provider, IConfiguration config)
    {
        string? jwksJson = provider == "google" ? config["Auth:GoogleJwksJson"] : config["Auth:AppleJwksJson"];
        string? expectedAud = provider == "google"
            ? config["Auth:GoogleClientId"]
            : (config["Auth:AppleBundleId"] ?? config["Auth:AppleClientId"]);
        return VerifyTokenJson(idToken, provider, jwksJson, expectedAud);
    }

    private static (string Subject, string Email)? VerifyTokenJson(string idToken, string provider, string? jwksJson, string? expectedAud)
    {
        var parts = idToken.Split('.');
        if (parts.Length != 3) return null;
        if (string.IsNullOrWhiteSpace(jwksJson) || string.IsNullOrWhiteSpace(expectedAud)) return null;

        try
        {
            using var headerDoc = JsonDocument.Parse(DecodeBase64Url(parts[0]));
            using var payloadDoc = JsonDocument.Parse(DecodeBase64Url(parts[1]));
            var alg = headerDoc.RootElement.TryGetProperty("alg", out var a) ? a.GetString() : null;
            var kid = headerDoc.RootElement.TryGetProperty("kid", out var k) ? k.GetString() : null;
            if (alg != "RS256" || string.IsNullOrEmpty(kid)) return null;

            using var jwksDoc = JsonDocument.Parse(jwksJson);
            if (!jwksDoc.RootElement.TryGetProperty("keys", out var keys)) return null;
            JsonElement? match = null;
            foreach (var key in keys.EnumerateArray())
                if (key.TryGetProperty("kid", out var kProp) && kProp.GetString() == kid) { match = key; break; }
            if (match is null || match.Value.GetProperty("kty").GetString() != "RSA") return null;

            using var rsa = RSA.Create();
            rsa.ImportParameters(new RSAParameters
            {
                Modulus = DecodeBase64Url(match.Value.GetProperty("n").GetString()!),
                Exponent = DecodeBase64Url(match.Value.GetProperty("e").GetString()!)
            });
            var signed = Encoding.ASCII.GetBytes($"{parts[0]}.{parts[1]}");
            var sig = DecodeBase64Url(parts[2]);
            if (!rsa.VerifyData(signed, sig, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1)) return null;

            var p = payloadDoc.RootElement;
            var iss = p.TryGetProperty("iss", out var issProp) ? issProp.GetString() : null;
            var validIss = provider == "google"
                ? iss is "https://accounts.google.com" or "accounts.google.com"
                : iss == "https://appleid.apple.com";
            if (!validIss) return null;

            var aud = p.TryGetProperty("aud", out var audProp) ? audProp.GetString() : null;
            var allowedAuds = expectedAud.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            if (string.IsNullOrEmpty(aud) || !allowedAuds.Contains(aud, StringComparer.Ordinal)) return null;
            if (!p.TryGetProperty("exp", out var expProp) || DateTimeOffset.FromUnixTimeSeconds(expProp.GetInt64()) <= DateTimeOffset.UtcNow)
                return null;
            if (p.TryGetProperty("email_verified", out var ev) &&
                (ev.ValueKind == JsonValueKind.False ||
                 (ev.ValueKind == JsonValueKind.String && string.Equals(ev.GetString(), "false", StringComparison.OrdinalIgnoreCase))))
                return null;

            var sub = p.TryGetProperty("sub", out var subProp) ? subProp.GetString() : null;
            var email = p.TryGetProperty("email", out var mailProp) ? mailProp.GetString() : null;
            if (string.IsNullOrWhiteSpace(sub) || string.IsNullOrWhiteSpace(email)) return null;
            return (sub, email);
        }
        catch (Exception e) when (e is FormatException or JsonException or CryptographicException or KeyNotFoundException)
        {
            return null;
        }
    }
}

internal sealed record EmailDispatch(string To, string Subject, string Body);

internal sealed class EmailQueue
{
    private readonly Channel<EmailDispatch> _channel = Channel.CreateBounded<EmailDispatch>(
        new BoundedChannelOptions(250) { FullMode = BoundedChannelFullMode.DropOldest });

    public void Enqueue(string to, string subject, string body)
    {
        if (!string.IsNullOrWhiteSpace(to))
            _channel.Writer.TryWrite(new EmailDispatch(to.Trim(), subject, body));
    }

    public IAsyncEnumerable<EmailDispatch> ReadAllAsync(CancellationToken ct) => _channel.Reader.ReadAllAsync(ct);
}

internal sealed class SmtpEmailDispatcher(EmailQueue queue, IConfiguration config, ILogger<SmtpEmailDispatcher> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var pulse = new JobPulse("email");
        var failure = new JobPulse("email-failure");
        await using var reader = queue.ReadAllAsync(stoppingToken).GetAsyncEnumerator(stoppingToken);
        while (!stoppingToken.IsCancellationRequested)
        {
            pulse.Touch();
            var next = reader.MoveNextAsync().AsTask();
            while (!next.IsCompleted)
            {
                try { await next.WaitAsync(TimeSpan.FromMinutes(1), stoppingToken); }
                catch (TimeoutException) { pulse.Touch(); }
            }
            if (!await next) break;
            var item = reader.Current;
            var host = config["Email:SmtpHost"];
            if (string.IsNullOrWhiteSpace(host)) { failure.Touch(); continue; }

            try
            {
                var port = config.GetValue<int?>("Email:SmtpPort") ?? 587;
                var fromAddress = (config["Email:FromAddress"] ?? "destek@faleyna.com").Trim();
                var fromName = (config["Email:FromName"] ?? "Faleyna").Trim();
                var user = config["Email:SmtpUser"];
                var pass = config["Email:SmtpPassword"];
                var passFile = config["Email:SmtpPasswordFile"];
                if (string.IsNullOrWhiteSpace(pass) && !string.IsNullOrWhiteSpace(passFile) && File.Exists(passFile))
                    pass = File.ReadAllText(passFile).Trim();

                using var client = new SmtpClient(host.Trim(), port) { EnableSsl = port != 25 };
                if (!string.IsNullOrWhiteSpace(user) && !string.IsNullOrWhiteSpace(pass))
                    client.Credentials = new NetworkCredential(user.Trim(), pass);

                var sender = new MailAddress(fromAddress, fromName, System.Text.Encoding.UTF8);
                var recipient = new MailAddress(item.To.Trim());
                using var mail = new MailMessage(sender, recipient)
                {
                    Subject = item.Subject,
                    SubjectEncoding = System.Text.Encoding.UTF8,
                    BodyEncoding = System.Text.Encoding.UTF8,
                    HeadersEncoding = System.Text.Encoding.UTF8,
                    Body = item.Body,
                    IsBodyHtml = false
                };
                mail.ReplyToList.Add(sender);
                var domain = fromAddress.Contains('@') ? fromAddress.Split('@')[1] : "faleyna.com";
                mail.Headers.Add("Message-ID", $"<{Guid.NewGuid():N}@{domain}>");
                mail.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(
                    item.Body, System.Text.Encoding.UTF8, System.Net.Mime.MediaTypeNames.Text.Plain));
                mail.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(
                    BuildHtmlBody(item.Subject, item.Body), System.Text.Encoding.UTF8, System.Net.Mime.MediaTypeNames.Text.Html));

                await client.SendMailAsync(mail, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch
            {
                log.LogWarning("E-posta gönderimi geçici bir hata aldı.");
                failure.Touch();
            }
        }
    }

    private static string BuildHtmlBody(string subject, string plainText)
    {
        var encodedSubject = System.Net.WebUtility.HtmlEncode(subject);
        var paragraphs = string.Join("",
            plainText.Split('\n', StringSplitOptions.None)
                .Select(line => string.IsNullOrWhiteSpace(line)
                    ? "<br/>"
                    : $"<p style=\"margin:0 0 12px 0;line-height:1.6;color:#2b2338;\">{System.Net.WebUtility.HtmlEncode(line)}</p>"));

        return $"""
            <!DOCTYPE html>
            <html lang="tr">
            <head><meta charset="utf-8"><title>{encodedSubject}</title></head>
            <body style="margin:0;padding:24px;background:#f7f4fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
              <div style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:14px;padding:28px;border:1px solid #eadff6;">
                <div style="font-size:18px;font-weight:700;color:#4a2574;margin-bottom:16px;">Faleyna</div>
                <div style="font-size:15px;">{paragraphs}</div>
                <hr style="border:none;border-top:1px solid #efe7f7;margin:20px 0 12px 0;"/>
                <div style="font-size:12px;color:#7b6f8d;">Faleyna • https://faleyna.com</div>
              </div>
            </body>
            </html>
            """;
    }
}

internal static class AuthApi
{
    private static readonly TimeSpan SessionTtl = TimeSpan.FromHours(12);
    private static readonly TimeSpan RefreshTtl = TimeSpan.FromDays(30);
    private static readonly TimeSpan CodeTtl = TimeSpan.FromMinutes(15);

    internal sealed record RegisterInput(string Email, string Password, string? DisplayName, string[] Policies);
    internal sealed record VerifyInput(string Email, string Code);
    internal sealed record EmailOnlyInput(string Email);
    internal sealed record LoginInput(string Email, string Password);
    internal sealed record OAuthInput(string Provider, string IdToken, string? DisplayName, string[]? Policies);
    internal sealed record RefreshInput(string RefreshToken);
    internal sealed record ResetInput(string Email, string Code, string NewPassword);
    internal sealed record UpdateProfileInput(string? DisplayName);
    internal sealed record ConsentInput(string Code, int Version, bool Granted);
    internal sealed record SupportInput(string Subject, string Message);
    internal sealed record DeviceInput(Guid DeviceId, string Platform, string? PushToken);

    public static void MapAuthApi(this WebApplication app)
    {
        var api = app.MapGroup("/api/v1");
        api.MapPost("/auth/register", Register);
        api.MapPost("/auth/verify-email", VerifyEmail);
        api.MapPost("/auth/resend-verification", ResendVerification);
        api.MapPost("/auth/login", Login);
        api.MapPost("/auth/oauth", OAuth);
        api.MapPost("/auth/refresh", Refresh);
        api.MapPost("/auth/logout", Logout);
        api.MapPost("/auth/forgot-password", ForgotPassword);
        api.MapPost("/auth/reset-password", ResetPassword);
        api.MapGet("/profile", GetProfile);
        api.MapPatch("/profile", UpdateProfile);
        api.MapPost("/profile/consents", SetConsent);
        api.MapDelete("/profile", DeleteProfile);
        api.MapPost("/support", CreateSupport);
        api.MapPost("/devices", UpsertDevice);
        api.MapDelete("/devices/{id:guid}", DeleteDevice);
    }

    private static async Task<object> IssueSession(Guid accountId, NpgsqlDataSource db, CancellationToken ct)
    {
        var access = AuthSession.NewSecret();
        var refresh = AuthSession.NewSecret(40);
        await using var cmd = db.CreateCommand("SELECT app.create_session($1,$2,$3,$4,$5)");
        cmd.Parameters.AddWithValue(accountId);
        cmd.Parameters.AddWithValue(AuthSession.HashSecret(access));
        cmd.Parameters.AddWithValue(AuthSession.HashSecret(refresh));
        cmd.Parameters.AddWithValue(SessionTtl);
        cmd.Parameters.AddWithValue(RefreshTtl);
        await cmd.ExecuteNonQueryAsync(ct);
        return new { accessToken = access, refreshToken = refresh, expiresAt = DateTimeOffset.UtcNow.Add(SessionTtl) };
    }

    private static async Task<IResult> Register(RegisterInput input, NpgsqlDataSource db, EmailQueue emailQueue, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Email) || input.Email.Length > 254 ||
            input.Password is not { Length: >= 8 and <= 128 } || input.DisplayName?.Length > 100)
            return Results.BadRequest(new { code = "invalid_input" });
        var code = RandomNumberGenerator.GetInt32(100_000, 1_000_000).ToString();
        await using var cmd = db.CreateCommand("SELECT app.register_email($1,$2,$3,$4,$5,$6)");
        cmd.Parameters.AddWithValue(input.Email);
        cmd.Parameters.AddWithValue(PasswordHasher.Hash(input.Password));
        cmd.Parameters.AddWithValue((object?)input.DisplayName ?? DBNull.Value);
        cmd.Parameters.AddWithValue(input.Policies ?? Array.Empty<string>());
        cmd.Parameters.AddWithValue(AuthSession.HashSecret(code));
        cmd.Parameters.AddWithValue(CodeTtl);
        var accountId = (Guid)(await cmd.ExecuteScalarAsync(ct))!;
        emailQueue.Enqueue(
            input.Email,
            "Faleyna E-posta Doğrulama Kodunuz",
            $"Merhaba,\n\nFaleyna hesabınızı doğrulamak için tek kullanımlık kodunuz: {code}\nBu kod 15 dakika boyunca geçerlidir.\n\nBu işlemi siz başlatmadıysanız bu e-postayı güvenle yok sayabilirsiniz.\n\nFaleyna Ekibi");
        return Results.Created($"/api/v1/profile", new { accountId, verificationRequired = true });
    }

    private static async Task<IResult> VerifyEmail(VerifyInput input, NpgsqlDataSource db, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Email) || string.IsNullOrWhiteSpace(input.Code))
            return Results.BadRequest(new { code = "invalid_input" });
        await using var cmd = db.CreateCommand("SELECT app.consume_auth_code($1,'verify_email',$2,NULL)");
        cmd.Parameters.AddWithValue(input.Email);
        cmd.Parameters.AddWithValue(AuthSession.HashSecret(input.Code.Trim()));
        var ok = await cmd.ExecuteScalarAsync(ct) is true;
        return ok ? Results.NoContent() : Results.BadRequest(new { code = "invalid_or_expired_code" });
    }

    private static async Task<IResult> ResendVerification(EmailOnlyInput input, NpgsqlDataSource db, EmailQueue emailQueue, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Email)) return Results.BadRequest();
        var code = RandomNumberGenerator.GetInt32(100_000, 1_000_000).ToString();
        await using var cmd = db.CreateCommand("SELECT app.create_auth_code($1,'verify_email',$2,$3)");
        cmd.Parameters.AddWithValue(input.Email);
        cmd.Parameters.AddWithValue(AuthSession.HashSecret(code));
        cmd.Parameters.AddWithValue(CodeTtl);
        if (await cmd.ExecuteScalarAsync(ct) is Guid)
            emailQueue.Enqueue(
            input.Email,
            "Faleyna E-posta Doğrulama Kodunuz",
            $"Merhaba,\n\nFaleyna hesabınızı doğrulamak için tek kullanımlık kodunuz: {code}\nBu kod 15 dakika boyunca geçerlidir.\n\nBu işlemi siz başlatmadıysanız bu e-postayı güvenle yok sayabilirsiniz.\n\nFaleyna Ekibi");
        return Results.NoContent();
    }

    private static async Task<IResult> Login(LoginInput input, NpgsqlDataSource db, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Email) || string.IsNullOrEmpty(input.Password))
            return Results.BadRequest();
        await using var cmd = db.CreateCommand("SELECT account_id,password_hash,email_verified_at FROM app.login_email($1)");
        cmd.Parameters.AddWithValue(input.Email);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
        var id = reader.GetGuid(0);
        var hash = reader.IsDBNull(1) ? null : reader.GetString(1);
        var verified = !reader.IsDBNull(2);
        if (!PasswordHasher.Verify(input.Password, hash)) return Results.Unauthorized();
        if (!verified) return Results.Json(new { code = "email_not_verified" }, statusCode: 403);
        return Results.Ok(await IssueSession(id, db, ct));
    }

    private static async Task<IResult> OAuth(OAuthInput input, IConfiguration config, IHttpClientFactory httpFactory, NpgsqlDataSource db, CancellationToken ct)
    {
        if (input.Provider is not ("google" or "apple") || string.IsNullOrWhiteSpace(input.IdToken))
            return Results.BadRequest();
        var claims = await OidcVerifier.VerifyAsync(input.IdToken, input.Provider, config, httpFactory, ct);
        if (claims is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand("SELECT account_id FROM app.oauth_login($1,$2,$3,$4,$5)");
        cmd.Parameters.AddWithValue(input.Provider);
        cmd.Parameters.AddWithValue(claims.Value.Subject);
        cmd.Parameters.AddWithValue(claims.Value.Email);
        cmd.Parameters.AddWithValue((object?)input.DisplayName ?? DBNull.Value);
        cmd.Parameters.AddWithValue(input.Policies ?? Array.Empty<string>());
        var id = (Guid)(await cmd.ExecuteScalarAsync(ct))!;
        return Results.Ok(await IssueSession(id, db, ct));
    }

    private static async Task<IResult> Refresh(RefreshInput input, NpgsqlDataSource db, CancellationToken ct)
    {
        if (input.RefreshToken is not { Length: >= 32 and <= 256 }) return Results.Unauthorized();
        var nextAccess = AuthSession.NewSecret();
        var nextRefresh = AuthSession.NewSecret(40);
        await using var cmd = db.CreateCommand("SELECT app.refresh_session($1,$2,$3,$4,$5)");
        cmd.Parameters.AddWithValue(AuthSession.HashSecret(input.RefreshToken));
        cmd.Parameters.AddWithValue(AuthSession.HashSecret(nextAccess));
        cmd.Parameters.AddWithValue(AuthSession.HashSecret(nextRefresh));
        cmd.Parameters.AddWithValue(SessionTtl);
        cmd.Parameters.AddWithValue(RefreshTtl);
        var result = await cmd.ExecuteScalarAsync(ct);
        if (result is not Guid) return Results.Unauthorized();
        return Results.Ok(new { accessToken = nextAccess, refreshToken = nextRefresh, expiresAt = DateTimeOffset.UtcNow.Add(SessionTtl) });
    }

    private static async Task<IResult> Logout(HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand("SELECT app.revoke_session($1)");
        cmd.Parameters.AddWithValue(token);
        return await cmd.ExecuteScalarAsync(ct) is true ? Results.NoContent() : Results.Unauthorized();
    }

    private static async Task<IResult> ForgotPassword(EmailOnlyInput input, NpgsqlDataSource db, EmailQueue emailQueue, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Email)) return Results.BadRequest();
        var code = RandomNumberGenerator.GetInt32(100_000, 1_000_000).ToString();
        await using var cmd = db.CreateCommand("SELECT app.create_auth_code($1,'password_reset',$2,$3)");
        cmd.Parameters.AddWithValue(input.Email);
        cmd.Parameters.AddWithValue(AuthSession.HashSecret(code));
        cmd.Parameters.AddWithValue(CodeTtl);
        if (await cmd.ExecuteScalarAsync(ct) is Guid)
            emailQueue.Enqueue(
                input.Email,
                "Faleyna Parola Sıfırlama Kodunuz",
                $"Merhaba,\n\nFaleyna hesap parolanızı sıfırlamak için tek kullanımlık kodunuz: {code}\nBu kod 15 dakika boyunca geçerlidir.\n\nBu talebi siz oluşturmadıysanız parolanız değişmeyecektir.\n\nFaleyna Ekibi");
        return Results.NoContent();
    }

    private static async Task<IResult> ResetPassword(ResetInput input, NpgsqlDataSource db, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Email) || string.IsNullOrWhiteSpace(input.Code) ||
            input.NewPassword is not { Length: >= 8 and <= 128 })
            return Results.BadRequest(new { code = "invalid_input" });
        await using var cmd = db.CreateCommand("SELECT app.consume_auth_code($1,'password_reset',$2,$3)");
        cmd.Parameters.AddWithValue(input.Email);
        cmd.Parameters.AddWithValue(AuthSession.HashSecret(input.Code.Trim()));
        cmd.Parameters.AddWithValue(PasswordHasher.Hash(input.NewPassword));
        return await cmd.ExecuteScalarAsync(ct) is true
            ? Results.NoContent()
            : Results.BadRequest(new { code = "invalid_or_expired_code" });
    }

    private static async Task<IResult> GetProfile(HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand($"""
            SELECT s.account_id,p.email,p.display_name,p.email_verified,p.available,p.held,p.consents
            FROM ({AuthSession.Query}) s CROSS JOIN LATERAL app.get_profile(s.account_id) p
            """);
        cmd.Parameters.AddWithValue(token);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
        return Results.Ok(new
        {
            accountId = reader.GetGuid(0),
            email = reader.GetString(1),
            displayName = reader.IsDBNull(2) ? null : reader.GetString(2),
            emailVerified = reader.GetBoolean(3),
            wallet = new { available = reader.GetInt64(4), held = reader.GetInt64(5) },
            consents = reader.GetFieldValue<string[]>(6)
        });
    }

    private static async Task<IResult> UpdateProfile(UpdateProfileInput input, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        if (input.DisplayName?.Length > 100) return Results.BadRequest();
        await using var cmd = db.CreateCommand($"SELECT app.update_profile(s.account_id,$2) FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue((object?)input.DisplayName ?? DBNull.Value);
        return await cmd.ExecuteScalarAsync(ct) is true ? Results.NoContent() : Results.Unauthorized();
    }

    private static async Task<IResult> SetConsent(ConsentInput input, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        if (string.IsNullOrWhiteSpace(input.Code) || input.Version < 1) return Results.BadRequest();
        await using var cmd = db.CreateCommand($"SELECT app.set_consent(s.account_id,$2,$3,$4) FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(input.Code);
        cmd.Parameters.AddWithValue(input.Version);
        cmd.Parameters.AddWithValue(input.Granted);
        var res = await cmd.ExecuteScalarAsync(ct);
        if (res is null) return Results.Unauthorized();
        return res is true ? Results.NoContent() : Results.NotFound();
    }

    private static async Task<IResult> DeleteProfile(HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand($"SELECT app.delete_account(s.account_id) FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        return await cmd.ExecuteScalarAsync(ct) is true ? Results.NoContent() : Results.Unauthorized();
    }

    private static async Task<IResult> CreateSupport(SupportInput input, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        await using var cmd = token is null
            ? db.CreateCommand("SELECT app.create_support_ticket(NULL,$1,$2)")
            : db.CreateCommand($"SELECT app.create_support_ticket((SELECT account_id FROM ({AuthSession.Query}) s),$2,$3)");
        if (token is not null) cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(input.Subject ?? "");
        cmd.Parameters.AddWithValue(input.Message ?? "");
        var ticketId = (Guid)(await cmd.ExecuteScalarAsync(ct))!;
        return Results.Created($"/api/v1/support/{ticketId}", new { ticketId });
    }

    private static async Task<IResult> UpsertDevice(DeviceInput input, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        if (input.DeviceId == Guid.Empty || input.Platform is not ("android" or "ios") || input.PushToken?.Length > 512)
            return Results.BadRequest();
        await using var cmd = db.CreateCommand($"SELECT app.upsert_device(s.account_id,$2,$3,$4) FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(input.DeviceId);
        cmd.Parameters.AddWithValue(input.Platform);
        cmd.Parameters.AddWithValue((object?)input.PushToken ?? DBNull.Value);
        var ok = await cmd.ExecuteScalarAsync(ct) is true;
        return ok ? Results.NoContent() : Results.Unauthorized();
    }

    private static async Task<IResult> DeleteDevice(Guid id, HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is null) return Results.Unauthorized();
        await using var cmd = db.CreateCommand($"SELECT app.remove_device(s.account_id,$2) FROM ({AuthSession.Query}) s");
        cmd.Parameters.AddWithValue(token);
        cmd.Parameters.AddWithValue(id);
        var res = await cmd.ExecuteScalarAsync(ct);
        if (res is null) return Results.Unauthorized();
        return res is true ? Results.NoContent() : Results.NotFound();
    }
}
