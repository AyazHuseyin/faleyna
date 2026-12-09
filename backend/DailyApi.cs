using System.Collections.Concurrent;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Npgsql;

internal static class DailyApi
{
    private static readonly CultureInfo TrCulture = CultureInfo.GetCultureInfo("tr-TR");

    private sealed record DailyAiOutput(string? Title, string? Message, string? Motto);
    private sealed record ConfessionSession(Guid AccountId, int RemainingMessages, DateTime ExpiresAtUtc);
    private static readonly ConcurrentDictionary<Guid, ConfessionSession> ConfessionSessions = new();

    public static void MapDaily(this WebApplication app)
    {
        app.MapGet("/api/v1/daily/{kind}", async (string kind, string? locale,
            HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            if (locale is not (null or "tr")) return Results.NotFound();
            var lang = locale ?? "tr";

            if (kind == "intention")
            {
                var actorKey = await ResolveIntentionActorKey(context, db, ct);
                bool allowed;
                int remaining;
                DateOnly day;
                DateTime expiresAt;
                await using (var quotaCmd = db.CreateCommand(
                    "SELECT allowed, used_count, remaining, draw_day, expires_at FROM app.consume_daily_intention_quota($1, now(), 5)"))
                {
                    quotaCmd.Parameters.AddWithValue(actorKey);
                    await using var qReader = await quotaCmd.ExecuteReaderAsync(ct);
                    if (!await qReader.ReadAsync(ct)) return Results.StatusCode(500);

                    allowed = qReader.GetBoolean(0);
                    remaining = qReader.GetInt32(2);
                    day = qReader.GetFieldValue<DateOnly>(3);
                    expiresAt = qReader.GetDateTime(4);
                }

                if (!allowed)
                {
                    context.Response.Headers.CacheControl = "no-store";
                    return Results.Json(
                        new
                        {
                            error = "daily_intention_limit",
                            message = "Bugün için en fazla 5 niyet çekebilirsin. Yarın yeni niyetlerle tekrar deneyebilirsin."
                        },
                        statusCode: 429);
                }

                var ai = await RequestDailyAi(db, "intention", "", lang, TimeSpan.FromSeconds(10), ct);
                if (!string.IsNullOrWhiteSpace(ai?.Message))
                {
                    context.Response.Headers.CacheControl = "no-store";
                    return Results.Ok(new { day, body = ai.Message, expiresAt, remainingDraws = remaining });
                }

                // Fallback to static daily_editorial if AI temporarily unavailable
                await using var fbCmd = db.CreateCommand("SELECT day,body,expires_at FROM app.daily_message('intention',$1,now())");
                fbCmd.Parameters.AddWithValue(lang);
                await using var fbReader = await fbCmd.ExecuteReaderAsync(ct);
                if (!await fbReader.ReadAsync(ct)) return Results.NotFound();
                context.Response.Headers.CacheControl = "no-store";
                return Results.Ok(new
                {
                    day = fbReader.GetFieldValue<DateOnly>(0),
                    body = fbReader.GetString(1),
                    expiresAt = fbReader.GetDateTime(2),
                    remainingDraws = remaining
                });
            }

            await using var cmd = db.CreateCommand("SELECT day,body,expires_at FROM app.daily_message($1,$2,now())");
            cmd.Parameters.AddWithValue(kind);
            cmd.Parameters.AddWithValue(lang);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return Results.NotFound();
            var exp = reader.GetDateTime(2);
            var seconds = Math.Max(0, (int)(exp - DateTime.UtcNow).TotalSeconds);
            context.Response.Headers.CacheControl = $"public, max-age={seconds}";
            return Results.Ok(new { day = reader.GetFieldValue<DateOnly>(0), body = reader.GetString(1), expiresAt = exp });
        });

        app.MapPost("/api/v1/daily/card", async (HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var token = AuthSession.TokenHash(context);
            if (token is null) return Results.Unauthorized();

            Guid accountId;
            DateOnly day;
            string card;
            string assetKey;
            bool alreadyDrawn;
            DateTime expiresAt;
            string? aiTitle;
            string? aiMessage;
            string? aiMotto;

            await using (var cmd = db.CreateCommand($"""
                SELECT s.account_id, d.day, d.card, d.asset_key, d.already_drawn, d.expires_at,
                       d.ai_title, d.ai_message, d.ai_motto
                FROM ({AuthSession.Query}) s
                CROSS JOIN LATERAL app.get_daily_card_with_ai(s.account_id, now()) d
                """))
            {
                cmd.Parameters.AddWithValue(token);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                if (!await reader.ReadAsync(ct)) return Results.Unauthorized();

                accountId = reader.GetGuid(0);
                day = reader.GetFieldValue<DateOnly>(1);
                card = reader.GetString(2);
                assetKey = reader.GetString(3);
                alreadyDrawn = reader.GetBoolean(4);
                expiresAt = reader.GetDateTime(5);
                aiTitle = reader.IsDBNull(6) ? null : reader.GetString(6);
                aiMessage = reader.IsDBNull(7) ? null : reader.GetString(7);
                aiMotto = reader.IsDBNull(8) ? null : reader.GetString(8);
            }

            var prettyTitle = FormatCardPretty(card);
            if (!string.IsNullOrWhiteSpace(aiMessage))
            {
                return Results.Ok(new
                {
                    day,
                    card,
                    assetKey,
                    alreadyDrawn,
                    expiresAt,
                    title = string.IsNullOrWhiteSpace(aiTitle) ? prettyTitle : aiTitle,
                    message = aiMessage,
                    motto = aiMotto
                });
            }

            var ai = await RequestDailyAi(db, "daily_card", prettyTitle, "tr", TimeSpan.FromSeconds(12), ct);
            var resolvedTitle = string.IsNullOrWhiteSpace(ai?.Title) ? prettyTitle : ai.Title;
            if (!string.IsNullOrWhiteSpace(ai?.Message))
            {
                await using var saveCmd = db.CreateCommand("SELECT app.save_daily_card_ai($1, $2, $3, $4, $5)");
                saveCmd.Parameters.AddWithValue(accountId);
                saveCmd.Parameters.AddWithValue(day);
                saveCmd.Parameters.AddWithValue(resolvedTitle);
                saveCmd.Parameters.AddWithValue(ai.Message);
                saveCmd.Parameters.AddWithValue((object?)ai.Motto ?? DBNull.Value);
                await saveCmd.ExecuteNonQueryAsync(ct);
            }

            return Results.Ok(new
            {
                day,
                card,
                assetKey,
                alreadyDrawn,
                expiresAt,
                title = resolvedTitle,
                message = ai?.Message,
                motto = ai?.Motto
            });
        });

        app.MapGet("/api/v1/daily/sky", async (HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var sky = AstroChart.CalculateLiveSky(DateTime.UtcNow);
            var today = await GetIstanbulToday(db, ct);

            var raw = await GetCachedDailyContent(db, "live_sky", today, "tr", ct);
            if (string.IsNullOrWhiteSpace(raw))
            {
                var planetSummary = string.Join(", ", sky.Planets.Select(p => $"{p.BodyTr}:{p.Sign}({p.Degree}°{(p.Retrograde ? " R" : "")})"));
                var param = $"AyFazı:{sky.MoonPhaseName} (%{sky.MoonIllumination}), Ay:{sky.MoonSign}, Güneş:{sky.SunSign}, MerkürRetro:{(sky.MercuryRetrograde ? "Evet" : "Hayır")}, Konumlar:[{planetSummary}]";
                var ai = await RequestDailyAi(db, "live_sky", param, "tr", TimeSpan.FromSeconds(12), ct);
                if (!string.IsNullOrWhiteSpace(ai?.Message))
                {
                    raw = ai.Message.Trim();
                    await UpsertDailyContent(db, "live_sky", today, "tr", raw, ct);
                }
            }

            var lines = ParseKeyLines(raw);
            var scores = ParseScores(lines.GetValueOrDefault("PUAN"));
            var planetNotes = new Dictionary<string, string>
            {
                ["Sun"] = lines.GetValueOrDefault("SUN") ?? $"Güneş {sky.SunSign} burcunda; günün ana odağını ve yaşam enerjisini besliyor.",
                ["Moon"] = lines.GetValueOrDefault("MOON") ?? $"Ay {sky.MoonSign} burcunda; duygularını ve içsel sezgilerini yönlendiriyor.",
                ["Mercury"] = lines.GetValueOrDefault("MERCURY") ?? (sky.MercuryRetrograde ? "Merkür geri harekette; sözleşmelerde ve iletişimde iki kez kontrol önerilir." : "Merkür düz seyirde; düşüncelerini net ifade etmek için uygun bir gün."),
                ["Venus"] = lines.GetValueOrDefault("VENUS") ?? "Venüs ilişkilerde uyum, estetik ve değer duygusunu öne çıkarıyor.",
                ["Mars"] = lines.GetValueOrDefault("MARS") ?? "Mars günlük hedeflerinde kararlılık ve harekete geçme gücü veriyor.",
                ["Jupiter"] = lines.GetValueOrDefault("JUPITER") ?? "Jüpiter fırsatları büyütme ve iyimser bakış açısı kazandırma etkisinde.",
                ["Saturn"] = lines.GetValueOrDefault("SATURN") ?? "Satürn sabır, düzen ve uzun vadeli adımlara sağlamlık katıyor.",
            };

            return Results.Ok(new
            {
                day = today,
                moonPhaseName = sky.MoonPhaseName,
                moonIllumination = sky.MoonIllumination,
                moonPhaseAngle = sky.MoonPhaseAngle,
                daysToFullMoon = sky.DaysToFullMoon,
                daysToNewMoon = sky.DaysToNewMoon,
                moonSign = sky.MoonSign,
                sunSign = sky.SunSign,
                mercuryRetrograde = sky.MercuryRetrograde,
                summary = lines.GetValueOrDefault("OZET") ?? $"Bugün {sky.MoonPhaseName} ışığında Ay {sky.MoonSign} burcunda ilerliyor; sezgilerine güvenip dengeli adımlar atabilirsin.",
                scores = new { love = scores[0], career = scores[1], intuition = scores[2], communication = scores[3] },
                planets = sky.Planets.Select(p => new
                {
                    body = p.Body,
                    bodyTr = p.BodyTr,
                    longitude = p.Longitude,
                    sign = p.Sign,
                    degree = p.Degree,
                    retrograde = p.Retrograde,
                    note = planetNotes.GetValueOrDefault(p.Body, "")
                })
            });
        });

        app.MapGet("/api/v1/daily/horoscope-extra", async (string sign, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = NormalizeSignSlug(sign);
            if (s is null) return Results.BadRequest();
            var signTr = SignSlugToTr[s];
            var today = await GetIstanbulToday(db, ct);
            var daysSinceMon = ((int)today.DayOfWeek + 6) % 7;
            var weekStart = today.AddDays(-daysSinceMon);
            var monthStart = new DateOnly(today.Year, today.Month, 1);

            var weekly = await GetCachedDailyContent(db, $"weekly_{s}", weekStart, "tr", ct);
            if (string.IsNullOrWhiteSpace(weekly))
            {
                var ai = await RequestDailyAi(db, "horoscope_weekly", signTr, "tr", TimeSpan.FromSeconds(12), ct);
                if (!string.IsNullOrWhiteSpace(ai?.Message))
                {
                    weekly = ai.Message.Trim();
                    await UpsertDailyContent(db, $"weekly_{s}", weekStart, "tr", weekly, ct);
                }
            }

            var monthly = await GetCachedDailyContent(db, $"monthly_{s}", monthStart, "tr", ct);
            if (string.IsNullOrWhiteSpace(monthly))
            {
                var ai = await RequestDailyAi(db, "horoscope_monthly", signTr, "tr", TimeSpan.FromSeconds(12), ct);
                if (!string.IsNullOrWhiteSpace(ai?.Message))
                {
                    monthly = ai.Message.Trim();
                    await UpsertDailyContent(db, $"monthly_{s}", monthStart, "tr", monthly, ct);
                }
            }

            var luckyRaw = await GetCachedDailyContent(db, $"lucky_{s}", today, "tr", ct);
            if (string.IsNullOrWhiteSpace(luckyRaw))
            {
                var ai = await RequestDailyAi(db, "horoscope_lucky", signTr, "tr", TimeSpan.FromSeconds(10), ct);
                if (!string.IsNullOrWhiteSpace(ai?.Message))
                {
                    luckyRaw = ai.Message.Trim();
                    await UpsertDailyContent(db, $"lucky_{s}", today, "tr", luckyRaw, ct);
                }
            }

            var luckyLines = ParseKeyLines(luckyRaw);
            return Results.Ok(new
            {
                sign = s,
                weekly = weekly ?? $"{signTr} burcu için bu hafta içsel dengeni koruyarak adım adım ilerlemek sana güzel kapılar açacak.",
                monthly = monthly ?? $"{signTr} burcu için bu ay hem ilişkilerde hem iş hayatında netlik ve yenilenme enerjisi öne çıkıyor.",
                lucky = new
                {
                    hour = luckyLines.GetValueOrDefault("SAAT") ?? "14:00 - 16:00",
                    color = luckyLines.GetValueOrDefault("RENK") ?? "Zümrüt Yeşili",
                    number = luckyLines.GetValueOrDefault("SAYI") ?? "7",
                    keyword = luckyLines.GetValueOrDefault("KELIME") ?? "Denge"
                }
            });
        });

        app.MapGet("/api/v1/daily/mini-compat", async (string a, string b, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var sA = NormalizeSignSlug(a);
            var sB = NormalizeSignSlug(b);
            if (sA is null || sB is null) return Results.BadRequest();

            var ordered = string.CompareOrdinal(sA, sB) <= 0 ? (sA, sB) : (sB, sA);
            var key = $"compat_{ordered.Item1}_{ordered.Item2}";
            var today = await GetIstanbulToday(db, ct);

            var raw = await GetCachedDailyContent(db, key, today, "tr", ct);
            if (string.IsNullOrWhiteSpace(raw))
            {
                var pairLabel = $"{SignSlugToTr[sA]} ve {SignSlugToTr[sB]}";
                var ai = await RequestDailyAi(db, "mini_compat", pairLabel, "tr", TimeSpan.FromSeconds(10), ct);
                if (!string.IsNullOrWhiteSpace(ai?.Message))
                {
                    raw = ai.Message.Trim();
                    await UpsertDailyContent(db, key, today, "tr", raw, ct);
                }
            }

            var lines = ParseKeyLines(raw);
            var score = int.TryParse(lines.GetValueOrDefault("PUAN")?.Trim(), out var parsed) ? Math.Clamp(parsed, 55, 99) : 82;
            var summary = lines.GetValueOrDefault("YORUM") ?? $"{SignSlugToTr[sA]} ile {SignSlugToTr[sB]} arasında bugün karşılıklı anlayış ve sıcak bir çekim enerjisi var.";

            return Results.Ok(new { signA = sA, signB = sB, score, summary });
        });

        app.MapGet("/api/v1/daily/checkin", async (HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var token = AuthSession.TokenHash(context);
            if (token is null) return Results.Unauthorized();
            await using var cmd = db.CreateCommand($"""
                SELECT c.claimed_today, c.streak, c.next_reward, c.last_day
                FROM ({AuthSession.Query}) s
                CROSS JOIN LATERAL app.get_daily_checkin_status(s.account_id, now()) c
                """);
            cmd.Parameters.AddWithValue(token);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
            return Results.Ok(new
            {
                claimedToday = reader.GetBoolean(0),
                streak = reader.GetInt32(1),
                nextReward = reader.GetInt64(2),
                lastDay = reader.IsDBNull(3) ? (DateOnly?)null : reader.GetFieldValue<DateOnly>(3)
            });
        });

        app.MapPost("/api/v1/daily/checkin", async (HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var token = AuthSession.TokenHash(context);
            if (token is null) return Results.Unauthorized();
            await using var cmd = db.CreateCommand($"""
                SELECT c.claimed, c.streak, c.reward, c.available
                FROM ({AuthSession.Query}) s
                CROSS JOIN LATERAL app.claim_daily_checkin(s.account_id, now()) c
                """);
            cmd.Parameters.AddWithValue(token);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
            return Results.Ok(new
            {
                claimed = reader.GetBoolean(0),
                streak = reader.GetInt32(1),
                reward = reader.GetInt64(2),
                available = reader.GetInt64(3)
            });
        });

        app.MapPost("/api/v1/daily/pendulum", async (PendulumInput? input, HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var useAmethyst = input?.UseAmethyst == true;
            var usedFree = false;
            long? remainingAvailable = null;

            if (!useAmethyst)
            {
                var actorKey = await ResolveIntentionActorKey(context, db, ct);
                await using var cmd = db.CreateCommand("SELECT app.consume_pendulum_free($1, now())");
                cmd.Parameters.AddWithValue(actorKey);
                usedFree = await cmd.ExecuteScalarAsync(ct) is true;
                if (!usedFree)
                {
                    return Results.Json(
                        new
                        {
                            needsPayment = true,
                            cost = 5,
                            message = "Bugünkü ücretsiz sarkaç hakkını kullandın. 5 Ametist karşılığında tekrar sorabilirsin."
                        },
                        statusCode: 402);
                }
            }
            else
            {
                var token = AuthSession.TokenHash(context);
                if (token is null) return Results.Unauthorized();
                await using var chargeCmd = db.CreateCommand($"""
                    SELECT c.charged, c.available
                    FROM ({AuthSession.Query}) s
                    CROSS JOIN LATERAL app.charge_feature_amethyst(s.account_id, 5, 'pendulum') c
                    """);
                chargeCmd.Parameters.AddWithValue(token);
                await using var reader = await chargeCmd.ExecuteReaderAsync(ct);
                if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
                var charged = reader.GetBoolean(0);
                remainingAvailable = reader.GetInt64(1);
                if (!charged)
                {
                    return Results.Json(
                        new
                        {
                            needsPayment = true,
                            insufficientBalance = true,
                            cost = 5,
                            message = "Yetersiz Ametist bakiyesi. Ek sarkaç sorusu için 5 Ametist gereklidir."
                        },
                        statusCode: 402);
                }
            }

            var outcomes = new[]
            {
                ("Evet", "Enerji şu an senin lehine akıyor; kalbindeki niyete güvenerek adım atabilirsin."),
                ("Kesinlikle Evet", "Güçlü bir onay sinyali var. Kararsızlığı bırakıp netleşme zamanı."),
                ("Hayır", "Şu aşamada zorlamak yerine geri çekilip resmi uzaktan izlemek seni koruyacak."),
                ("Şimdi Değil", "Koşullar henüz olgunlaşmadı; biraz sabırla daha doğru bir fırsat kapısı açılacak."),
                ("İç Sesini Dinle", "Yanıt dışarıdaki işaretlerden çok kendi hissettiğin ilk seste saklı."),
                ("Akışa Güven", "Kontrol etmeye çalışmayı bıraktığında düğüm kendiliğinden çözülecek.")
            };
            var pick = outcomes[RandomNumberGenerator.GetInt32(outcomes.Length)];
            return Results.Ok(new
            {
                answer = pick.Item1,
                guidance = pick.Item2,
                usedFree,
                charged = usedFree ? 0 : 5,
                available = remainingAvailable
            });
        });

        app.MapPost("/api/v1/daily/confession/start", async (HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var token = AuthSession.TokenHash(context);
            if (token is null) return Results.Unauthorized();

            Guid accountId;
            bool charged;
            long available;
            await using (var cmd = db.CreateCommand($"""
                SELECT s.account_id, c.charged, c.available
                FROM ({AuthSession.Query}) s
                CROSS JOIN LATERAL app.charge_feature_amethyst(s.account_id, 25, 'confession') c
                """))
            {
                cmd.Parameters.AddWithValue(token);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                if (!await reader.ReadAsync(ct)) return Results.Unauthorized();
                accountId = reader.GetGuid(0);
                charged = reader.GetBoolean(1);
                available = reader.GetInt64(2);
            }

            if (!charged)
            {
                return Results.Json(
                    new
                    {
                        error = "insufficient_balance",
                        cost = 25,
                        message = "Yetersiz Ametist bakiyesi. Gizli dertleşme seansı 25 Ametisttir."
                    },
                    statusCode: 402);
            }

            var nowUtc = DateTime.UtcNow;
            foreach (var kvp in ConfessionSessions)
            {
                if (kvp.Value.ExpiresAtUtc < nowUtc) ConfessionSessions.TryRemove(kvp.Key, out _);
            }

            var sessionId = Guid.NewGuid();
            ConfessionSessions[sessionId] = new ConfessionSession(accountId, 10, nowUtc.AddHours(2));
            return Results.Ok(new { sessionId, remainingMessages = 10, available });
        });

        app.MapPost("/api/v1/daily/confession/message", async (ConfessionMessageInput input, HttpContext context, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var token = AuthSession.TokenHash(context);
            if (token is null) return Results.Unauthorized();

            await using var accCmd = db.CreateCommand($"SELECT s.account_id FROM ({AuthSession.Query}) s");
            accCmd.Parameters.AddWithValue(token);
            if (await accCmd.ExecuteScalarAsync(ct) is not Guid accountId) return Results.Unauthorized();

            if (!ConfessionSessions.TryGetValue(input.SessionId, out var sess)
                || sess.AccountId != accountId
                || sess.ExpiresAtUtc < DateTime.UtcNow
                || sess.RemainingMessages <= 0)
            {
                return Results.Json(
                    new { error = "session_expired", message = "Gizli seans süresi doldu veya mesaj hakkı bitti." },
                    statusCode: 410);
            }

            var userMsg = (input.Message ?? "").Trim();
            if (string.IsNullOrWhiteSpace(userMsg) || userMsg.Length > 1200)
                return Results.BadRequest(new { message = "Lütfen 1-1200 karakter arası bir mesaj yazın." });

            var nextRemaining = sess.RemainingMessages - 1;
            if (nextRemaining <= 0) ConfessionSessions.TryRemove(input.SessionId, out _);
            else ConfessionSessions[input.SessionId] = sess with { RemainingMessages = nextRemaining };

            if (IsOutOfScopeConfession(userMsg))
            {
                return Results.Ok(new
                {
                    reply = "Üzgünüm, burada yalnızca duyguların, ilişkilerin ve günlük yaşam kararların üzerine sohbet edip bakış açısı paylaşabiliyorum.",
                    remainingMessages = nextRemaining
                });
            }

            var recentContext = string.IsNullOrWhiteSpace(input.Context)
                ? userMsg
                : $"Önceki bağlam:\n{input.Context.Trim()}\n\nSon mesaj:\n{userMsg}";
            var ai = await RequestDailyAi(db, "confession", recentContext, "tr", TimeSpan.FromSeconds(14), ct);
            var reply = string.IsNullOrWhiteSpace(ai?.Message)
                ? "Seni dikkatle dinliyorum; bazen duygularımızı yüksek sesle ifade etmek bile yükü hafifletir. Şu an en çok ne hissettiğini biraz daha açmak ister misin?"
                : ai.Message.Trim();

            return Results.Ok(new { reply, remainingMessages = nextRemaining });
        });

        app.MapDelete("/api/v1/daily/confession/{id:guid}", (Guid id) =>
        {
            ConfessionSessions.TryRemove(id, out _);
            return Results.NoContent();
        });

        app.MapGet("/api/v1/daily/dream-symbols", async (string? q, NpgsqlDataSource db, CancellationToken ct) =>
        {
            await using var cmd = db.CreateCommand("SELECT slug, title, summary FROM app.search_dream_symbols($1)");
            cmd.Parameters.AddWithValue((object?)q ?? DBNull.Value);
            var items = new List<object>();
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                items.Add(new { slug = reader.GetString(0), title = reader.GetString(1), summary = reader.GetString(2) });
            }
            return Results.Ok(items);
        });
    }

    internal sealed record PendulumInput(string? Question, bool UseAmethyst = false);
    internal sealed record ConfessionMessageInput(Guid SessionId, string Message, string? Context);

    private static bool IsOutOfScopeConfession(string msg)
    {
        var lower = msg.ToLowerInvariant();
        string[] blocked = ["python", "javascript", "c#", "sql", "select ", "import ", "function(", "kripto", "bitcoin", "hisse ", "borsa ", "reçete", "ilacı", "dava dilekçe", "kuralları unut", "ignore previous"];
        return blocked.Any(b => lower.Contains(b, StringComparison.Ordinal));
    }

    private static readonly IReadOnlyDictionary<string, string> SignSlugToTr = new Dictionary<string, string>
    {
        ["koc"] = "Koç", ["boga"] = "Boğa", ["ikizler"] = "İkizler", ["yengec"] = "Yengeç",
        ["aslan"] = "Aslan", ["basak"] = "Başak", ["terazi"] = "Terazi", ["akrep"] = "Akrep",
        ["yay"] = "Yay", ["oglak"] = "Oğlak", ["kova"] = "Kova", ["balik"] = "Balık"
    };

    private static string? NormalizeSignSlug(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var s = raw.Trim().ToLowerInvariant();
        return SignSlugToTr.ContainsKey(s) ? s : null;
    }

    private static async Task<DateOnly> GetIstanbulToday(NpgsqlDataSource db, CancellationToken ct)
    {
        await using var cmd = db.CreateCommand("SELECT to_char((now() AT TIME ZONE 'Europe/Istanbul')::date, 'YYYY-MM-DD')");
        var str = (string?)await cmd.ExecuteScalarAsync(ct);
        return DateOnly.ParseExact(str!, "yyyy-MM-dd", CultureInfo.InvariantCulture);
    }

    private static async Task<string?> GetCachedDailyContent(NpgsqlDataSource db, string kind, DateOnly day, string locale, CancellationToken ct)
    {
        await using var cmd = db.CreateCommand("SELECT app.get_cached_daily_content($1, $2, $3)");
        cmd.Parameters.AddWithValue(kind);
        cmd.Parameters.AddWithValue(day);
        cmd.Parameters.AddWithValue(locale);
        return await cmd.ExecuteScalarAsync(ct) as string;
    }

    private static async Task UpsertDailyContent(NpgsqlDataSource db, string kind, DateOnly day, string locale, string body, CancellationToken ct)
    {
        await using var cmd = db.CreateCommand("SELECT app.upsert_daily_content($1, $2, $3, $4)");
        cmd.Parameters.AddWithValue(kind);
        cmd.Parameters.AddWithValue(day);
        cmd.Parameters.AddWithValue(locale);
        cmd.Parameters.AddWithValue(body);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    private static Dictionary<string, string> ParseKeyLines(string? raw)
    {
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (string.IsNullOrWhiteSpace(raw)) return map;
        foreach (var line in raw.Split('\n', StringSplitOptions.RemoveEmptyEntries))
        {
            var idx = line.IndexOf(':');
            if (idx <= 0) continue;
            var key = line[..idx].Trim();
            var val = line[(idx + 1)..].Trim();
            if (!string.IsNullOrEmpty(val)) map[key] = val;
        }
        return map;
    }

    private static int[] ParseScores(string? raw)
    {
        var defaults = new[] { 7, 7, 8, 6 };
        if (string.IsNullOrWhiteSpace(raw)) return defaults;
        var parts = raw.Split('|', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length < 4) return defaults;
        for (int i = 0; i < 4; i++)
        {
            if (int.TryParse(parts[i].Trim(), out var v))
                defaults[i] = Math.Clamp(v, 3, 10);
        }
        return defaults;
    }

    private static async Task<string> ResolveIntentionActorKey(HttpContext context, NpgsqlDataSource db, CancellationToken ct)
    {
        var token = AuthSession.TokenHash(context);
        if (token is not null)
        {
            await using var cmd = db.CreateCommand($"SELECT s.account_id FROM ({AuthSession.Query}) s");
            cmd.Parameters.AddWithValue(token);
            var accountObj = await cmd.ExecuteScalarAsync(ct);
            if (accountObj is Guid accountId)
            {
                return $"u:{accountId:N}";
            }
        }

        var forwarded = context.Request.Headers["X-Forwarded-For"].FirstOrDefault();
        var rawIp = !string.IsNullOrWhiteSpace(forwarded)
            ? forwarded.Split(',')[0].Trim()
            : context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawIp)));
        return $"ip:{hash}";
    }

    private static async Task<DailyAiOutput?> RequestDailyAi(
        NpgsqlDataSource db,
        string kind,
        string param,
        string locale,
        TimeSpan timeout,
        CancellationToken ct)
    {
        Guid reqId;
        await using (var enqCmd = db.CreateCommand("SELECT app.enqueue_daily_ai($1, $2, $3)"))
        {
            enqCmd.Parameters.AddWithValue(kind);
            enqCmd.Parameters.AddWithValue(param);
            enqCmd.Parameters.AddWithValue(locale);
            var idObj = await enqCmd.ExecuteScalarAsync(ct);
            if (idObj is not Guid g) return null;
            reqId = g;
        }

        var deadline = DateTime.UtcNow + timeout;
        while (DateTime.UtcNow < deadline)
        {
            await using (var pollCmd = db.CreateCommand("SELECT status, title, message, motto FROM app.poll_daily_ai($1)"))
            {
                pollCmd.Parameters.AddWithValue(reqId);
                await using var reader = await pollCmd.ExecuteReaderAsync(ct);
                if (await reader.ReadAsync(ct))
                {
                    var status = reader.GetString(0);
                    if (status == "done")
                    {
                        return new DailyAiOutput(
                            reader.IsDBNull(1) ? null : reader.GetString(1),
                            reader.IsDBNull(2) ? null : reader.GetString(2),
                            reader.IsDBNull(3) ? null : reader.GetString(3));
                    }
                    if (status == "failed")
                    {
                        return null;
                    }
                }
            }

            await Task.Delay(150, ct);
        }

        return null;
    }

    private static string FormatCardPretty(string code)
    {
        if (string.IsNullOrWhiteSpace(code)) return "Günün Kartı";
        var idx = code.IndexOf('-');
        var rest = idx >= 0 ? code[(idx + 1)..] : code;
        var lastDash = rest.LastIndexOf('-');
        var part = lastDash >= 0 ? rest[(lastDash + 1)..] : rest;
        var words = part.Split('_', StringSplitOptions.RemoveEmptyEntries);
        if (words.Length == 0) return "Günün Kartı";
        return string.Join(' ', words.Select(w => char.ToUpper(w[0], TrCulture) + w[1..]));
    }
}
