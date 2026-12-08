using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;

void Check(bool ok,string label){if(!ok)throw new Exception(label);}
var handler=new Recorder();
var provider=new GeminiReader(new HttpClient(handler),"fixture-only","gemini-test");
var note="Bir kuş gördüm. mail@example.invalid +90 532 111 22 33";
var dream=new ReadingMaterial("dream",1,"Rüya sembolleri",note,[],null);
var result=await provider.Read(dream,default);
Check(result?.PromptVersion==1 && !handler.Data.Contains("example.invalid") && !handler.Data.Contains("532"),"identifier removal");
var chart=new ChartInput(new DateOnly(2024,3,20),new TimeOnly(3,6),51.48,0,"UTC",null);
foreach(var (date,time,expected) in new[]{("2024-03-20","03:06",0),("2024-06-20","20:51",90),("2024-09-22","12:44",180),("2024-12-21","09:20",270)}){
    var facts=AstroChart.Calculate(chart with {Date=DateOnly.Parse(date),Time=TimeOnly.Parse(time)});
    var longitude=facts.Planets.Single(p=>p.Body=="Sun").Longitude;
    var diff=Math.Abs(longitude-expected);
    Check(Math.Min(diff,360-diff)<0.002 && facts.WholeSignHouses?.Distinct().Count()==12,"USNO "+date);
}
var unknown=AstroChart.Calculate(chart with {Time=null});
Check(unknown.Ascendant is null && unknown.WholeSignHouses is null && unknown.Approximate,"unspecified time");
var fold=chart with {Date=new DateOnly(2024,11,3),Time=new TimeOnly(1,30),Zone="America/New_York",Longitude=-74,Latitude=40.7};
void Reject(ChartInput c){try{AstroChart.Calculate(c);}catch(ArgumentException){return;}throw new Exception("invalid chart accepted");}
Reject(fold); Reject(fold with {Date=new DateOnly(2024,3,10),Time=new TimeOnly(2,30)});
Reject(chart with {Latitude=92}); Reject(chart with {Zone="Invalid/Zone"});
Check(AstroChart.Calculate(fold with{OffsetMinutes=-240}).Ascendant!=AstroChart.Calculate(fold with{OffsetMinutes=-300}).Ascendant,"DST fold offsets");
var utc=chart with {Date=new DateOnly(2000,1,3),Time=new TimeOnly(10,0)};
var ist=utc with {Time=new TimeOnly(12,0),Zone="Europe/Istanbul"};
Check(AstroChart.Calculate(utc).Planets.SequenceEqual(AstroChart.Calculate(ist).Planets),"historical Istanbul UTC+2");

// Solar Return, Transit ve Aşk Uyumu doğrulamaları
var natalFacts = AstroChart.Calculate(ist);
Check(natalFacts.Aspects is { Length: > 0 }, "natal internal aspects");
var srLondon=AstroChart.CalculateSolarReturn(new(ist,2026,51.5,-0.1,"Europe/London",null));
var srTokyo=AstroChart.CalculateSolarReturn(new(ist,2026,35.68,139.69,"Asia/Tokyo",null));
Check(srLondon.ReturnUtc==srTokyo.ReturnUtc && srLondon.Chart.Ascendant!=srTokyo.Chart.Ascendant,"solar return location changes houses");
var tr=AstroChart.CalculateTransit(new(ist,new DateOnly(2026,12,1),new DateOnly(2026,12,10)));
Check(tr.Samples.Length==3 && tr.Samples[0].Date<tr.Samples[1].Date && tr.Samples[1].Date<tr.Samples[2].Date,"transit samples chronological");
try{AstroChart.CalculateTransit(new(ist,new DateOnly(2026,12,10),new DateOnly(2026,12,1)));throw new Exception("reversed transit accepted");}catch(ArgumentException){}
try{AstroChart.CalculateCompatibility(new(ist,utc,false));throw new Exception("consent missing accepted");}catch(ArgumentException){}
var comp=AstroChart.CalculateCompatibility(new(ist,chart,true));
Check(comp.First.Planets.Length==10 && comp.Second.Planets.Length==10,"compatibility computed");

// CoffeePhoto EXIF/COM temizleme ve geçersiz JPEG reddi
byte[] jpegWithExif=[0xFF,0xD8,0xFF,0xE1,0x00,0x0A,(byte)'E',(byte)'X',(byte)'I',(byte)'F',(byte)'G',(byte)'P',(byte)'S',0x00,
    0xFF,0xFE,0x00,0x05,(byte)'P',(byte)'I',(byte)'I',
    0xFF,0xC0,0x00,0x0B,0x08,0x00,0x10,0x00,0x10,0x01,0x01,0x11,0x00,
    0xFF,0xDA,0x00,0x08,0x01,0x01,0x00,0x00,0x3F,0x00,0x55,0xFF,0xD9];
var stripped=CoffeePhoto.ForProvider(jpegWithExif);
Check(stripped is not null && !Encoding.ASCII.GetString(stripped).Contains("EXIF") && !Encoding.ASCII.GetString(stripped).Contains("PII"),"jpeg metadata stripped");
Check(CoffeePhoto.ForProvider(Encoding.ASCII.GetBytes("not-a-jpeg")) is null,"non-jpeg rejected");

// PasswordHasher ve OIDC RS256 JWT doğrulaması
var pwHash=PasswordHasher.Hash("FaleynaTest123!");
Check(PasswordHasher.Verify("FaleynaTest123!",pwHash) && !PasswordHasher.Verify("wrong",pwHash),"password hash verify");
using var rsa=RSA.Create(2048);
var pub=rsa.ExportParameters(false);
string B64Url(byte[] b)=>Convert.ToBase64String(b).TrimEnd('=').Replace('+','-').Replace('/','_');
var jwks=JsonSerializer.Serialize(new{keys=new[]{new{kty="RSA",kid="k1",n=B64Url(pub.Modulus!),e=B64Url(pub.Exponent!)}}});
var cfg=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
    ["Auth:GoogleJwksJson"]=jwks,["Auth:GoogleClientId"]="faleyna-test-client"
}).Build();
string SignJwt(object payload){
    var h=B64Url(JsonSerializer.SerializeToUtf8Bytes(new{alg="RS256",typ="JWT",kid="k1"}));
    var p=B64Url(JsonSerializer.SerializeToUtf8Bytes(payload));
    var sig=rsa.SignData(Encoding.ASCII.GetBytes($"{h}.{p}"),HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1);
    return $"{h}.{p}.{B64Url(sig)}";
}
var validJwt=SignJwt(new{iss="https://accounts.google.com",aud="faleyna-test-client",sub="sub-1",email="oidc@example.invalid",email_verified=true,exp=DateTimeOffset.UtcNow.AddMinutes(5).ToUnixTimeSeconds()});
var verified=OidcVerifier.Verify(validJwt,"google",cfg);
Check(verified is ("sub-1","oidc@example.invalid"),"oidc rs256 verify");
var badAudJwt=SignJwt(new{iss="https://accounts.google.com",aud="other-client",sub="sub-1",email="oidc@example.invalid",exp=DateTimeOffset.UtcNow.AddMinutes(5).ToUnixTimeSeconds()});
Check(OidcVerifier.Verify(badAudJwt,"google",cfg) is null,"oidc bad aud rejected");

var natal=new ReadingMaterial("natal",1,"Haritayı yorumla",null,[],JsonSerializer.SerializeToElement(unknown));
await provider.Read(natal,default);
Check(!handler.Data.Contains("2024-03-20") && !handler.Data.Contains("Latitude") && !handler.Data.Contains("email"),"chart minimization");
var cards=new[]{"first","second","third"};
Check((await provider.Read(new("tarot",2,"Üç kart",null,cards,null),default))!.Cards.SequenceEqual(cards),"card order");
handler.Finish="SAFETY";Check(await provider.Read(dream,default) is null,"safety block");
handler.Finish="STOP";handler.Answer="{}";Check(await provider.Read(dream,default) is null,"invalid schema");
handler.Answer=JsonSerializer.Serialize(new{title="Test",message="Tüm paranı yatır ve sonucu bekle."});Check(await provider.Read(dream,default) is null,"dangerous advice");
handler.Status=HttpStatusCode.TooManyRequests;
try{await provider.Read(dream,default);throw new Exception("retry not requested");}catch(HttpRequestException){}

// ClaudeReader & ReadingRouter doğrulamaları
var claudeHandler=new ClaudeRecorder();
var claude=new ClaudeReader(new HttpClient(claudeHandler),"sk-ant-fixture");
var cDream=await claude.Read(dream,default);
Check(cDream?.Model=="claude-sonnet-5-5" && !claudeHandler.Data.Contains("example.invalid") && !claudeHandler.Data.Contains("532"),"claude pii & model");

byte[][] coffeePhotos=[jpegWithExif,jpegWithExif,jpegWithExif];
claudeHandler.Answer=JsonSerializer.Serialize(new{title="Kahve Fincanı",message="Fincanın içindeki yoğunluk yeni bir dönem işaret ediyor.",isCoffee=true});
var coffeeOk=await claude.Read(new("coffee",2,"Kahve",null,[],null,coffeePhotos,15),default);
Check(coffeeOk is not null && claudeHandler.Data.Contains("\"type\":\"image\""),"claude coffee images sent");

claudeHandler.Answer=JsonSerializer.Serialize(new{title="Belirsiz",message="Bu görselde kahve fincanı seçilemiyor.",isCoffee=false});
Check(await claude.Read(new("coffee",2,"Kahve",null,[],null,coffeePhotos,15),default) is null,"claude rejects non-coffee");

claudeHandler.Answer=JsonSerializer.Serialize(new{title="Hata",message="Tüm paranı yatır hemen karar ver."});
Check(await claude.Read(dream,default) is null,"claude harm rejected");

claudeHandler.Status=(HttpStatusCode)529;
try{await claude.Read(dream,default);throw new Exception("claude 529 retry not requested");}catch(HttpRequestException){}

var routerCfg=new ReadingRoutingConfig();
handler.Status=HttpStatusCode.OK;
handler.Answer=JsonSerializer.Serialize(new{title="Kanatlar",message="Kuş sembolü yeni bir yere duyduğun merakı çağrıştırabilir."});
claudeHandler.Status=HttpStatusCode.OK;
claudeHandler.Answer=JsonSerializer.Serialize(new{title="Yorum",message="Semboller uyumlu ve net bir mesaj veriyor.",isCoffee=true});
var router=new ReadingRouter(claude,provider,routerCfg);
var rFree=router.SelectRoute(new("coffee",2,"Kahve",null,[],null,coffeePhotos,0));
var rPaid=router.SelectRoute(new("coffee",2,"Kahve",null,[],null,coffeePhotos,15));
var rNatal=router.SelectRoute(natal);
Check(rFree==("claude-haiku-5-5",1200) && rPaid==("claude-sonnet-5-5",1800) && rNatal==("claude-sonnet-5-5",2400),"router tier models");
Check((await router.Read(new("coffee",2,"Kahve",null,[],null,coffeePhotos,0),default))?.Model=="claude-haiku-5-5","router free uses haiku");
Check((await router.Read(new("tarot",2,"Tarot",null,cards,null),default))?.Model=="claude-sonnet-5-5","router tarot uses sonnet");

claudeHandler.Status=(HttpStatusCode)529;
var fallbackRes=await router.Read(dream,default);
Check(fallbackRes is not null && fallbackRes.Model=="gemini-3.8-flash","router fails over to gemini");

Console.WriteLine("Provider contract, content checks, data minimization, four reference charts and DST tests passed.");

internal sealed class Recorder : HttpMessageHandler{
    public string Data="",Finish="STOP",Answer=JsonSerializer.Serialize(new{title="Kanatlar",message="Kuş sembolü yeni bir yere duyduğun merakı çağrıştırabilir."});
    public HttpStatusCode Status=HttpStatusCode.OK;
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken ct){
        if(request.RequestUri?.Host!="generativelanguage.googleapis.com" || request.RequestUri.Query.Length>0 || !request.Headers.Contains("x-goog-api-key"))throw new Exception("destination");
        Data=await request.Content!.ReadAsStringAsync(ct);
        string json=JsonSerializer.Serialize(new{candidates=new[]{new{finishReason=Finish,content=new{parts=new[]{new{text=Answer}}}}}});
        return new HttpResponseMessage(Status){Content=new StringContent(json,Encoding.UTF8,"application/json")};
    }
}

internal sealed class ClaudeRecorder : HttpMessageHandler{
    public string Data="",StopReason="end_turn",Answer=JsonSerializer.Serialize(new{title="Kanatlar",message="Kuş sembolü yeni bir yere duyduğun merakı çağrıştırabilir."});
    public HttpStatusCode Status=HttpStatusCode.OK;
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken ct){
        if(request.RequestUri?.Host!="api.anthropic.com" || request.RequestUri.AbsolutePath!="/v1/messages" || !request.Headers.Contains("x-api-key") || !request.Headers.Contains("anthropic-version"))throw new Exception("claude destination");
        Data=await request.Content!.ReadAsStringAsync(ct);
        string json=JsonSerializer.Serialize(new{stop_reason=StopReason,content=new[]{new{type="text",text=Answer}}});
        return new HttpResponseMessage(Status){Content=new StringContent(json,Encoding.UTF8,"application/json")};
    }
}
