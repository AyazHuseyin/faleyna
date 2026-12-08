using System.Security.Cryptography;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Npgsql;

internal sealed class DailyAiRequestWorker(
    ReadingRouter provider,
    NpgsqlDataSource db,
    ILogger<DailyAiRequestWorker> log) : BackgroundService
{
    private static readonly string[] IntentionThemes =
    [
        "içsel dinginlik", "cesur küçük adımlar", "kendine şefkat", "berraklık ve odak",
        "merak ve keşif", "kalpten iletişim", "akışa güvenmek", "sınırlarını korumak",
        "şükran ve farkındalık", "yaratıcı kıvılcım", "denge ve sabır", "yenilenme"
    ];

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        log.LogInformation("DailyAiRequestWorker started");

        while (!stop.IsCancellationRequested)
        {
            try
            {
                await using var listenConn = await db.OpenConnectionAsync(stop);
                await using (var listenCmd = new NpgsqlCommand("LISTEN daily_ai_req", listenConn))
                {
                    await listenCmd.ExecuteNonQueryAsync(stop);
                }

                while (!stop.IsCancellationRequested)
                {
                    while (await ProcessOne(stop)) { }

                    using var waitCts = CancellationTokenSource.CreateLinkedTokenSource(stop);
                    waitCts.CancelAfter(TimeSpan.FromSeconds(2));
                    try
                    {
                        await listenConn.WaitAsync(waitCts.Token);
                    }
                    catch (OperationCanceledException) when (!stop.IsCancellationRequested)
                    {
                        // Periodic wakeup
                    }
                }
            }
            catch (Exception ex) when (!stop.IsCancellationRequested)
            {
                log.LogWarning(ex, "DailyAiRequestWorker listener reconnecting");
                await Task.Delay(TimeSpan.FromSeconds(2), stop);
            }
        }
    }

    private async Task<bool> ProcessOne(CancellationToken stop)
    {
        Guid reqId;
        string kind;
        string param;
        string locale;

        await using (var claimCmd = db.CreateCommand("SELECT id, kind, param, locale FROM app.claim_daily_ai()"))
        await using (var reader = await claimCmd.ExecuteReaderAsync(stop))
        {
            if (!await reader.ReadAsync(stop))
            {
                return false;
            }
            reqId = reader.GetGuid(0);
            kind = reader.GetString(1);
            param = reader.GetString(2);
            locale = reader.GetString(3);
        }

        try
        {
            var material = BuildMaterial(kind, param, locale);
            var result = material is null ? null : await provider.Read(material, stop);

            if (result is null)
            {
                await Complete(reqId, "failed", null, null, null, stop);
                return true;
            }

            if (kind == "daily_card")
            {
                var motto = result.Title.Trim();
                var bulletIdx = motto.IndexOf('•');
                var prettyTurkishTitle = bulletIdx > 0 ? motto[..bulletIdx].Trim() : param;
                await Complete(reqId, "done", prettyTurkishTitle, result.Message.Trim(), motto, stop);
            }
            else
            {
                await Complete(reqId, "done", result.Title.Trim(), result.Message.Trim(), null, stop);
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            log.LogWarning(ex, "Daily AI request {Id} ({Kind}) failed", reqId, kind);
            await Complete(reqId, "failed", null, null, null, stop);
        }

        return true;
    }

    private static ReadingMaterial? BuildMaterial(string kind, string param, string locale)
    {
        if (kind == "intention")
        {
            var theme = IntentionThemes[RandomNumberGenerator.GetInt32(IntentionThemes.Length)];
            var seed = RandomNumberGenerator.GetInt32(100000, 999999);
            return new ReadingMaterial(
                Kind: "intention",
                Version: 1,
                Instruction:
                    "Sen sıcak, bilge ve içten bir Türkçe yaşam rehberisin. Kullanıcı 'Niyet Çek' butonuna bastı; ona bugün kalbinde taşıyabileceği özgün ve ilham verici tek bir günlük niyet cümlesi yaz. " +
                    $"Tema: {theme}. " +
                    "Tarz örnekleri: 'Bugün kendime acele etmeden başlayacak zaman veriyorum.' veya 'Bugün merak ettiğim bir sorunun peşinden gidiyorum.' gibi birinci tekil şahıs ('Bugün...' veya 'Kendime...') cümleleri olsun ama bunları birebir tekrarlama; daha edebi, samimi ve taze bir niyet üret. " +
                    "1-2 cümle ve toplam 85-210 karakter arasında olsun. Tırnak işareti, emoji veya markdown kullanma. " +
                    "Yanıtı yalnızca {\"title\":\"Bugünkü Niyetin\",\"message\":\"...\"} JSON formatında döndür.",
                Note: $"niyet-{seed}-{theme}-{locale}",
                Cards: [],
                Chart: null);
        }

        if (kind == "daily_card")
        {
            var cardName = string.IsNullOrWhiteSpace(param) ? "Günün Kartı" : param.Trim();
            return new ReadingMaterial(
                Kind: "daily_card",
                Version: 1,
                Instruction:
                    $"Sen yaratıcı, sezgisel ve derin bir Türkçe Tarot rehberisin. Kullanıcının bugünkü rehber kartı: \"{cardName}\" (kart kodu ASCII olabilir; adını mutlaka doğru Türkçe karakterlerle yaz, örneğin 'Dokuz Kilic' -> 'Dokuz Kılıç', 'Yildiz' -> 'Yıldız', 'Imparatorice' -> 'İmparatoriçe', 'Asiklar' -> 'Aşıklar'). " +
                    "Bu kartın sembolizmini bugünün ruh hali, kararlar, ilişkiler ve içsel farkındalıkla ustaca birleştiren özgün ve şiirsel bir günlük rehberlik yaz. " +
                    "Sıradan veya basmakalıp cümleler kurma; kartın kendi enerjisini ve hikayesini hissettir. " +
                    "JSON içindeki 'title' alanı Günün Mottosu olacak: mutlaka \"<Doğru Türkçe Kart Adı> • <5-8 kelimelik çarpıcı Türkçe motto>\" formatında olsun (toplam en fazla 90 karakter). " +
                    "JSON içindeki 'message' alanı 2 akıcı Türkçe paragraftan oluşsun (toplam 450-750 karakter): ilk paragraf kartın bugünkü mesajını ve enerjisini anlatsın, ikinci paragraf günlük hayata ve kalbe dokunan yaratıcı bir tavsiye versin. " +
                    "Emoji, madde işareti veya markdown başlığı kullanma. Tüm metinlerde Türkçe karakterleri (ç, ğ, ı, İ, ö, ş, ü) eksiksiz kullan. Yanıtı yalnızca {\"title\":\"...\",\"message\":\"...\"} JSON formatında döndür.",
                Note: $"gunluk-rehber-{cardName}-{locale}",
                Cards: [],
                Chart: null);
        }

        return null;
    }

    private async Task Complete(Guid id, string status, string? title, string? message, string? motto, CancellationToken stop)
    {
        await using var cmd = db.CreateCommand("SELECT app.complete_daily_ai($1, $2, $3, $4, $5)");
        cmd.Parameters.AddWithValue(id);
        cmd.Parameters.AddWithValue(status);
        cmd.Parameters.AddWithValue((object?)title ?? DBNull.Value);
        cmd.Parameters.AddWithValue((object?)message ?? DBNull.Value);
        cmd.Parameters.AddWithValue((object?)motto ?? DBNull.Value);
        await cmd.ExecuteNonQueryAsync(stop);
    }
}
