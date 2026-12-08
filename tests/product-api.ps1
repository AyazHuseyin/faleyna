param([string]$Psql,[string]$BaseUrl)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Net.Http
$tokenBytes=New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($tokenBytes)
$token=([BitConverter]::ToString($tokenBytes) -replace '-','')
$sha=[Security.Cryptography.SHA256]::Create()
try { $hash=([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($token))) -replace '-','') } finally { $sha.Dispose() }
function HttpSend([string]$method,[string]$uri,[hashtable]$headers=$null,[object]$body=$null) {
    $client=[Net.Http.HttpClient]::new()
    try {
        $req=[Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::new($method),$uri)
        if($headers){ foreach($k in $headers.Keys){ $req.Headers.TryAddWithoutValidation($k,[string]$headers[$k]) | Out-Null } }
        if($method -ne 'GET' -and $null -ne $body){ $req.Content=[Net.Http.StringContent]::new([string]$body,[Text.Encoding]::UTF8,'application/json') }
        $res=$client.SendAsync($req).GetAwaiter().GetResult()
        try {
            $bytes=$res.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
            return [pscustomobject]@{ StatusCode=[int]$res.StatusCode; Content=[Text.Encoding]::UTF8.GetString($bytes) }
        } finally { $res.Dispose(); $req.Dispose() }
    } finally { $client.Dispose() }
}
$owner=[guid]::NewGuid()
$other=[guid]::NewGuid()
$ready=[guid]::NewGuid()
$hidden=[guid]::NewGuid()
$foreign=[guid]::NewGuid()
foreach($kind in 'intention','koc','boga','ikizler','yengec','aslan','basak','terazi','akrep','yay','oglak','kova','balik'){
    $url="$BaseUrl/api/v1/daily/$kind"
    $first=Invoke-RestMethod $url
    $second=Invoke-RestMethod "$($url)?locale=tr"
    if(!$first.body -or $first.body -ne $second.body -or $first.day -ne $second.day){throw "Daily cache mismatch: $kind"}
}
if((HttpSend 'GET' "$BaseUrl/api/v1/daily/koc?locale=xx").StatusCode -ne 404){throw 'Unsupported daily locale'}
$contract=(HttpSend 'GET' "$BaseUrl/openapi/v1.json").Content | ConvertFrom-Json
if($contract.info.version -ne '1.4.0' -or !$contract.paths.'/daily/{kind}' -or !$contract.paths.'/auth/login' -or !$contract.paths.'/webhooks/revenuecat' -or !$contract.paths.'/wallet/packs' -or !$contract.paths.'/notifications'){throw 'V1 contract missing'}
function Sql([string]$query) {
    $query | & $Psql -Xq -v ON_ERROR_STOP=1
    if($LASTEXITCODE){throw 'API fixture failed'}
}
function Fetch([string]$path,[int]$status,[bool]$authenticated=$true) {
    $headers=@{}
    if($authenticated){$headers.Authorization="Bearer $token"}
    $r=HttpSend 'GET' "$BaseUrl/api/v1/$path" $headers
    if($r.StatusCode -ne $status){throw "$path returned $($r.StatusCode), expected $status"}
    if($status -eq 200){
        $parsed=ConvertFrom-Json $r.Content
        if($null -eq $parsed -or ($parsed -is [array] -and $parsed.Count -eq 0)){return @()}
        return $parsed
    }
}
Sql @"
INSERT INTO app.account(id,email) VALUES('$owner','owner@example.invalid'),('$other','other@example.invalid');
INSERT INTO app.session VALUES(decode('$hash','hex'),'$owner',now()+interval '1 hour',null);
UPDATE app.kind SET enabled=true,min_client=2 WHERE code='coffee';
INSERT INTO app.advisor VALUES('sample','Test',null);
INSERT INTO app.offering(kind,advisor,amethyst,enabled,daily_free_slots) VALUES('coffee','sample',12,true,1);
INSERT INTO app.reading(id,owner_id,kind,request_key,ready_at) VALUES
('$ready','$owner','coffee',gen_random_uuid(),now()),('$hidden','$owner','coffee',gen_random_uuid(),now()+interval '1 day'),
('$foreign','$other','coffee',gen_random_uuid(),now());
UPDATE app.reading SET state='processing';
UPDATE app.reading SET state='complete';
INSERT INTO app.result SELECT id,'{"message":"fixture"}' FROM app.reading;
"@
$v1Catalog = @(Fetch 'catalog?clientVersion=1' 200)
if(@($v1Catalog | Where-Object { $_.kind -eq 'coffee' }).Count){throw 'Old client saw unsupported offering'}
if(@($v1Catalog | Where-Object { $_.kind -eq 'natal' -and $_.bio }).Count -lt 2){throw 'Seeded advisors or bios missing from catalog'}
$offers=@(Fetch 'catalog/coffee/advisors?clientVersion=2' 200)
$sampleOffer=$offers | Where-Object { $_.advisor -eq 'sample' } | Select-Object -First 1
if($null -eq $sampleOffer -or $sampleOffer.amethyst -ne 12 -or $sampleOffer.dailyFreeSlots -ne 1){throw 'Offer mismatch'}
foreach($field in $contract.components.schemas.Offer.required){
    if($null -eq $sampleOffer.PSObject.Properties[$field]){throw "Missing v1 DTO property $field"}
}
Fetch 'catalog/unknown/advisors?clientVersion=2' 404
Fetch 'catalog?clientVersion=0' 400
$history=Fetch 'history' 200
if(@($history).Count -ne 1 -or $history.id -ne "$ready"){throw 'History readiness or ownership mismatch'}
$cursor=[uri]::EscapeDataString(([datetime]$history.createdAt).ToUniversalTime().ToString('o'))
if(@(Fetch "history?before=$cursor&beforeId=$ready" 200).Count){throw 'Repeated history entry'}
Fetch 'history?limit=101' 400
Fetch 'history' 401 $false
foreach($route in @('readings/{0}','notifications/{0}/reading')){
    $posted=Fetch ($route -f $ready) 200
    if($posted.result.message -ne 'fixture'){throw 'Missing result'}
    $pending=Fetch ($route -f $hidden) 200
    if($pending.state -ne 'processing' -or $null -ne $pending.result){throw 'Premature disclosure'}
    Fetch ($route -f $foreign) 404
}
Sql "UPDATE app.kind SET enabled=true WHERE code='dream'; INSERT INTO app.offering(kind,advisor,amethyst,enabled) VALUES('dream','sample',5,true); INSERT INTO app.wallet(owner_id) VALUES('$owner'); SELECT app.post_entry((SELECT id FROM app.wallet WHERE owner_id='$owner'),gen_random_uuid(),10,0,'test');"
function Post($path,$payload,$expected) {
    $r=HttpSend 'POST' "$BaseUrl/api/v1/$path" @{Authorization="Bearer $token"} ($payload|ConvertTo-Json)
    if ($r.StatusCode -ne $expected) {throw "$path returned $($r.StatusCode), expected $expected"}
    if ($expected -eq 200) {return $r.Content|ConvertFrom-Json}
}
$quote=Post 'quotes' @{kind='dream';advisor='sample'} 200
if($quote.amount -ne 5){throw 'Quote amount'}
$confirmation=@{requestKey=[guid]::NewGuid();note='LOG-CANARY-PRIVATE-DREAM';cards=@()}
Post "quotes/$($quote.id)/confirm" @{requestKey=[guid]::NewGuid();note='';cards=@()} 422
$client=[Net.Http.HttpClient]::new()
try {
    $client.DefaultRequestHeaders.Authorization=[Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer',$token)
    $payload=$confirmation|ConvertTo-Json
    $requests=@(foreach($n in 1..8) {
        $content=[Net.Http.StringContent]::new($payload,[Text.Encoding]::UTF8,'application/json')
        $client.PostAsync("$BaseUrl/api/v1/quotes/$($quote.id)/confirm",$content)
    })
    $ids=@(foreach($request in $requests){
        $response=$request.GetAwaiter().GetResult()
        try {
            if(!$response.IsSuccessStatusCode){throw "Parallel booking: $($response.StatusCode)"}
            ($response.Content.ReadAsStringAsync().GetAwaiter().GetResult()|ConvertFrom-Json).readingId
        } finally {$response.Dispose()}
    })
    if(@($ids|Select-Object -Unique).Count -ne 1){throw 'Multiple reading IDs for one confirmation'}
} finally {$client.Dispose()}
$booking=Post "quotes/$($quote.id)/confirm" $confirmation 200
$retry=Post "quotes/$($quote.id)/confirm" $confirmation 200
if($booking.readingId -ne $retry.readingId){throw 'Idempotency mismatch'}
Post "quotes/$($quote.id)/confirm" @{requestKey=$confirmation.requestKey;note='changed';cards=@()} 409
Post "readings/$($booking.readingId)/cancel" @{} 204
Post "readings/$($booking.readingId)/cancel" @{} 204
Post "readings/$foreign/cancel" @{} 404
Post "readings/$ready/read" @{} 204
Post "readings/$ready/like" @{liked=$true} 204
$liked=Fetch "readings/$ready" 200
if(!$liked.liked -or !$liked.readAt){throw 'Read/like state mismatch'}
$delRes=HttpSend 'DELETE' "$BaseUrl/api/v1/readings/$ready" @{Authorization="Bearer $token"}
if($delRes.StatusCode -ne 204){throw 'Reading delete failed'}
Fetch "readings/$ready" 404
Sql "UPDATE app.session SET revoked_at=now() WHERE account_id='$owner'"
Fetch 'history' 401
if((HttpSend 'GET' "$BaseUrl/health/ready").StatusCode -ne 200){throw 'health/ready not 200'}
$chartRes=HttpSend 'POST' "$BaseUrl/api/v1/astrology/chart" @{} (@{date='2024-03-20';time='03:06:00';latitude=51.48;longitude=0;zone='UTC'}|ConvertTo-Json)
if($chartRes.StatusCode -ne 200){throw "Chart returned $($chartRes.StatusCode)"}
$chartObj=ConvertFrom-Json $chartRes.Content
if(@($chartObj.planets).Count -ne 10 -or @($chartObj.wholeSignHouses).Count -ne 12){throw 'Astrology chart shape'}
if((HttpSend 'POST' "$BaseUrl/api/v1/astrology/chart" @{} (@{date='2024-03-10';time='02:30:00';latitude=40.7;longitude=-74;zone='America/New_York'}|ConvertTo-Json)).StatusCode -ne 400){throw 'Invalid DST chart accepted'}
$natalUser=[guid]::NewGuid(); $natalToken="natal-$token"; $sha2=[Security.Cryptography.SHA256]::Create()
try { $natalHash=([BitConverter]::ToString($sha2.ComputeHash([Text.Encoding]::UTF8.GetBytes($natalToken))) -replace '-','') } finally { $sha2.Dispose() }
Sql "INSERT INTO app.account(id,email) VALUES('$natalUser','natal@example.invalid'); INSERT INTO app.session VALUES(decode('$natalHash','hex'),'$natalUser',now()+interval '1 hour',null); INSERT INTO app.wallet(owner_id) VALUES('$natalUser'); SELECT app.post_entry((SELECT id FROM app.wallet WHERE owner_id='$natalUser'),gen_random_uuid(),20,0,'seed'); UPDATE app.kind SET enabled=true WHERE code='natal'; INSERT INTO app.offering(kind,advisor,amethyst,enabled) VALUES('natal','sample',5,true);"
function NatalPost($path,$payload,$expected) {
    $r=HttpSend 'POST' "$BaseUrl/api/v1/$path" @{Authorization="Bearer $natalToken"} ($payload|ConvertTo-Json -Depth 5)
    if($r.StatusCode -ne $expected){throw "$path returned $($r.StatusCode), expected $expected"}
    if($expected -eq 200){return ConvertFrom-Json $r.Content}
}
$nq=NatalPost 'quotes' @{kind='natal';advisor='sample'} 200
$nkey=[guid]::NewGuid()
$nchart=@{date='2024-03-20';time='03:06:00';latitude=51.48;longitude=0;zone='UTC'}
$nb=NatalPost "quotes/$($nq.id)/confirm" @{requestKey=$nkey;chart=$nchart} 200
$nb2=NatalPost "quotes/$($nq.id)/confirm" @{requestKey=$nkey;chart=$nchart} 200
if($nb.readingId -ne $nb2.readingId){throw 'Natal idempotency mismatch'}
NatalPost "quotes/$($nq.id)/confirm" @{requestKey=$nkey;chart=@{date='2024-06-20';time='20:51:00';latitude=51.48;longitude=0;zone='UTC'}} 409
for($qi=2;$qi -le 30;$qi++){ $null=NatalPost 'quotes' @{kind='natal';advisor='sample'} 200 }
$null=NatalPost 'quotes' @{kind='natal';advisor='sample'} 429

# 012 & 013: Auth, profil, onay, destek, cihaz, günün kartı, kahve yükleme, solar/transit/uyum, cüzdan ve hesap silme
function AuthPost($path,$payload,$expected,$hdrs=@{}) {
    $r=HttpSend 'POST' "$BaseUrl/api/v1/$path" $hdrs ($payload|ConvertTo-Json -Depth 6)
    if($r.StatusCode -ne $expected){throw "$path returned $($r.StatusCode), expected $expected ($($r.Content))"}
    if($r.Content -and $expected -in 200,201){return ConvertFrom-Json $r.Content}
}
AuthPost 'auth/register' @{email='authuser@example.invalid';password='FaleynaSecret123!';displayName='Auth User';policies=@('terms','privacy')} 422
$reg=AuthPost 'auth/register' @{email='authuser@example.invalid';password='FaleynaSecret123!';displayName='Auth User';policies=@('age_18','terms','privacy')} 201
if(!$reg.verificationRequired){throw 'Verification flag missing'}
AuthPost 'auth/login' @{email='authuser@example.invalid';password='FaleynaSecret123!'} 403
$vCode='654321'
$sha3=[Security.Cryptography.SHA256]::Create()
try { $vHash=([BitConverter]::ToString($sha3.ComputeHash([Text.Encoding]::UTF8.GetBytes($vCode))) -replace '-','') } finally { $sha3.Dispose() }
Sql "UPDATE app.auth_code SET code_hash=decode('$vHash','hex') WHERE account_id='$($reg.accountId)' AND purpose='verify_email' AND used_at IS NULL;"
AuthPost 'auth/verify-email' @{email='authuser@example.invalid';code=$vCode} 204
$sess=AuthPost 'auth/login' @{email='authuser@example.invalid';password='FaleynaSecret123!'} 200
$authHdr=@{Authorization="Bearer $($sess.accessToken)"}
$prof=(HttpSend 'GET' "$BaseUrl/api/v1/profile" $authHdr).Content | ConvertFrom-Json
if($prof.email -ne 'authuser@example.invalid' -or !$prof.emailVerified -or $prof.consents.Count -lt 3){throw 'Profile mismatch'}
if((HttpSend 'PATCH' "$BaseUrl/api/v1/profile" $authHdr (@{displayName='Yeni Ad'}|ConvertTo-Json)).StatusCode -ne 204){throw 'Profile update'}
AuthPost 'profile/consents' @{code='privacy';version=1;granted=$false} 204 $authHdr
AuthPost 'profile/consents' @{code='privacy';version=1;granted=$true} 204 $authHdr
$sup=AuthPost 'support' @{subject='Yardım';message='Test destek mesajı'} 201 $authHdr
if(!$sup.ticketId){throw 'Support ticket missing'}
$devId=[guid]::NewGuid()
AuthPost 'devices' @{deviceId=$devId;platform='android';pushToken='tok-test-1'} 204 $authHdr
if((HttpSend 'DELETE' "$BaseUrl/api/v1/devices/$devId" $authHdr).StatusCode -ne 204){throw 'Device remove failed'}
$cards78=(HttpSend 'GET' "$BaseUrl/api/v1/catalog/decks/legacy-tarot/cards" @{}).Content | ConvertFrom-Json
if(@($cards78).Count -ne 78){throw 'Deck cards count mismatch'}
$quota=(HttpSend 'GET' "$BaseUrl/api/v1/wallet/quota" $authHdr).Content | ConvertFrom-Json
if($quota.kind -ne 'coffee' -or $quota.remainingToday -lt 1){throw 'Quota mismatch'}

# Refresh rotation ve tekrar kullanımda oturum iptali
$rot=AuthPost 'auth/refresh' @{refreshToken=$sess.refreshToken} 200
if((HttpSend 'GET' "$BaseUrl/api/v1/profile" $authHdr).StatusCode -ne 401){throw 'Old access token still valid'}
AuthPost 'auth/refresh' @{refreshToken=$sess.refreshToken} 401
if((HttpSend 'GET' "$BaseUrl/api/v1/profile" @{Authorization="Bearer $($rot.accessToken)"}).StatusCode -ne 401){throw 'Refresh reuse did not revoke family'}

# Parola sıfırlama ve yeni parolayla giriş
AuthPost 'auth/forgot-password' @{email='authuser@example.invalid'} 204
$rCode='987654'
$sha4=[Security.Cryptography.SHA256]::Create()
try { $rHash=([BitConverter]::ToString($sha4.ComputeHash([Text.Encoding]::UTF8.GetBytes($rCode))) -replace '-','') } finally { $sha4.Dispose() }
Sql "UPDATE app.auth_code SET code_hash=decode('$rHash','hex') WHERE account_id='$($reg.accountId)' AND purpose='password_reset' AND used_at IS NULL;"
AuthPost 'auth/reset-password' @{email='authuser@example.invalid';code=$rCode;newPassword='NewSecret123!'} 204
$sess2=AuthPost 'auth/login' @{email='authuser@example.invalid';password='NewSecret123!'} 200
$authHdr2=@{Authorization="Bearer $($sess2.accessToken)"}

# Günün kartı
$dc1=AuthPost 'daily/card' @{} 200 $authHdr2
$dc2=AuthPost 'daily/card' @{} 200 $authHdr2
if($dc1.alreadyDrawn -or !$dc2.alreadyDrawn -or $dc1.card -ne $dc2.card){throw 'Daily card repeat mismatch'}

# Ödüllü reklam ve cüzdan
$rew1=AuthPost 'wallet/ad-reward' @{network='admob';eventId='evt-test-1';amount=2} 200 $authHdr2
$rew2=AuthPost 'wallet/ad-reward' @{network='admob';eventId='evt-test-1';amount=2} 200 $authHdr2
if(!$rew1.credited -or $rew2.credited){throw 'Ad reward idempotency mismatch'}
$wal=(HttpSend 'GET' "$BaseUrl/api/v1/wallet" $authHdr2).Content | ConvertFrom-Json
if($wal.available -ne 2 -or @($wal.ledger).Count -lt 1){throw 'Wallet ledger mismatch'}

# Kahve çok parçalı JPEG yükleme (EXIF temizlemeli + geçersiz fotoğraf reddi)
$cq=AuthPost 'quotes' @{kind='coffee';advisor='sample'} 200 $authHdr2
$mc=[Net.Http.HttpClient]::new()
try {
    $mc.DefaultRequestHeaders.Authorization=[Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer',$sess2.accessToken)
    [byte[]]$badBytes=[Text.Encoding]::ASCII.GetBytes('not-jpeg')
    [byte[]]$goodJpeg=[byte[]](0xFF,0xD8,0xFF,0xE1,0x00,0x06,0x45,0x58,0x49,0x46,0xFF,0xC0,0x00,0x0B,0x08,0x00,0x10,0x00,0x10,0x01,0x01,0x11,0x00,0xFF,0xDA,0x00,0x08,0x01,0x01,0x00,0x00,0x3F,0x00,0x55,0xFF,0xD9)
    $badForm=[Net.Http.MultipartFormDataContent]::new()
    $badForm.Add([Net.Http.StringContent]::new(([guid]::NewGuid()).ToString()),'requestKey')
    1..3 | ForEach-Object { $badForm.Add([Net.Http.ByteArrayContent]::new($badBytes),"photo$_","p$_.jpg") }
    $badRes=$mc.PostAsync("$BaseUrl/api/v1/quotes/$($cq.id)/confirm-coffee",$badForm).GetAwaiter().GetResult()
    if([int]$badRes.StatusCode -ne 422){throw "Bad coffee photo returned $([int]$badRes.StatusCode)"}
    $goodForm=[Net.Http.MultipartFormDataContent]::new()
    $goodForm.Add([Net.Http.StringContent]::new(([guid]::NewGuid()).ToString()),'requestKey')
    $goodForm.Add([Net.Http.StringContent]::new('Fincan niyeti'),'note')
    1..3 | ForEach-Object { $goodForm.Add([Net.Http.ByteArrayContent]::new($goodJpeg),"photo$_","p$_.jpg") }
    $goodRes=$mc.PostAsync("$BaseUrl/api/v1/quotes/$($cq.id)/confirm-coffee",$goodForm).GetAwaiter().GetResult()
    if([int]$goodRes.StatusCode -ne 200){throw "Coffee confirm returned $([int]$goodRes.StatusCode)"}
    $coffeeReading=(ConvertFrom-Json ($goodRes.Content.ReadAsStringAsync().GetAwaiter().GetResult())).readingId
} finally { $mc.Dispose() }

# Solar, Transit, Compatibility ve bekleyen yorumlar
Sql "UPDATE app.kind SET enabled=true WHERE code IN ('solar','transit','compatibility'); INSERT INTO app.offering(kind,advisor,amethyst,enabled) VALUES('solar','sample',0,true),('transit','sample',0,true),('compatibility','sample',0,true) ON CONFLICT DO NOTHING;"
$srHttp=HttpSend 'POST' "$BaseUrl/api/v1/astrology/solar-return" @{} (@{birth=$nchart;year=2026;latitude=41.0;longitude=29.0;zone='Europe/Istanbul'}|ConvertTo-Json -Depth 4)
if($srHttp.StatusCode -ne 200){throw 'Solar return endpoint failed'}
$trHttp=HttpSend 'POST' "$BaseUrl/api/v1/astrology/transit" @{} (@{birth=$nchart;startDate='2026-12-01';endDate='2026-12-10'}|ConvertTo-Json -Depth 4)
if($trHttp.StatusCode -ne 200){throw 'Transit endpoint failed'}
if((HttpSend 'POST' "$BaseUrl/api/v1/astrology/compatibility" @{} (@{first=$nchart;second=$nchart;secondPersonConsent=$false}|ConvertTo-Json -Depth 4)).StatusCode -ne 400){throw 'Compatibility without consent accepted'}
$sq=AuthPost 'quotes' @{kind='solar';advisor='sample'} 200 $authHdr2
$null=AuthPost "quotes/$($sq.id)/confirm" @{requestKey=[guid]::NewGuid();solarReturn=@{birth=$nchart;year=2026;latitude=41.0;longitude=29.0;zone='Europe/Istanbul'}} 200 $authHdr2
$pend=(HttpSend 'GET' "$BaseUrl/api/v1/readings/pending" $authHdr2).Content | ConvertFrom-Json
if(@($pend).Count -lt 2){throw 'Pending readings missing'}
$notifs=(HttpSend 'GET' "$BaseUrl/api/v1/notifications" $authHdr2).Content | ConvertFrom-Json
if(@($notifs.items).Count -lt 2){throw 'Notifications list missing'}

# 014: Cüzdan paketleri, RevenueCat webhook mutabakatı/iadesi ve SignalR Outbox
$packs=(HttpSend 'GET' "$BaseUrl/api/v1/wallet/packs" @{}).Content | ConvertFrom-Json
if(@($packs).Count -lt 5 -or $packs[0].productId -ne 'purchase_50' -or $packs[1].productId -ne 'purchase_101' -or $packs[1].amethyst -ne 100){throw 'Wallet packs mismatch'}
AuthPost 'webhooks/revenuecat' @{event=@{type='INITIAL_PURCHASE'}} 401 @{Authorization='Bearer wrong-secret'}
$rcHdr=@{Authorization='Bearer test-rc-webhook-secret'}
$rcBuy=@{event=@{id='rc-evt-1';type='INITIAL_PURCHASE';app_user_id="$($reg.accountId)";product_id='purchase_50';store='PLAY_STORE';transaction_id='gpa-tx-100'}}
$buy1=AuthPost 'webhooks/revenuecat' $rcBuy 200 $rcHdr
$buy2=AuthPost 'webhooks/revenuecat' $rcBuy 200 $rcHdr
if(!$buy1.applied -or $buy1.credited -ne 50 -or $buy2.applied){throw 'RevenueCat purchase idempotency mismatch'}
$walAfterBuy=(HttpSend 'GET' "$BaseUrl/api/v1/wallet" $authHdr2).Content | ConvertFrom-Json
if($walAfterBuy.available -ne 52){throw 'Wallet balance after purchase mismatch'}
$rcRef=@{event=@{id='rc-ref-1';type='CANCELLATION';app_user_id="$($reg.accountId)";product_id='purchase_50';store='PLAY_STORE';transaction_id='gpa-tx-100'}}
$ref1=AuthPost 'webhooks/revenuecat' $rcRef 200 $rcHdr
$ref2=AuthPost 'webhooks/revenuecat' $rcRef 200 $rcHdr
if(!$ref1.applied -or $ref1.reversed -ne 50 -or $ref1.owed -ne 0 -or $ref2.applied){throw 'RevenueCat refund mismatch'}
$walAfterRef=(HttpSend 'GET' "$BaseUrl/api/v1/wallet" $authHdr2).Content | ConvertFrom-Json
if($walAfterRef.available -ne 2){throw 'Wallet balance after refund mismatch'}

# SignalR WebSocket canlı outbox teslimi
$ws=[Net.WebSockets.ClientWebSocket]::new()
try {
    $wsUri=[Uri](($BaseUrl -replace '^http','ws') + "/hubs/readings?access_token=$($sess2.accessToken)")
    $cts=[Threading.CancellationTokenSource]::new(8000)
    $ws.ConnectAsync($wsUri,$cts.Token).GetAwaiter().GetResult()
    $hs=[Text.Encoding]::UTF8.GetBytes(('{"protocol":"json","version":1}' + [char]0x1e))
    $ws.SendAsync([ArraySegment[byte]]::new($hs),[Net.WebSockets.WebSocketMessageType]::Text,$true,$cts.Token).GetAwaiter().GetResult()
    $buf=New-Object byte[] 4096
    $null=$ws.ReceiveAsync([ArraySegment[byte]]::new($buf),[Threading.CancellationTokenSource]::new(4000).Token).GetAwaiter().GetResult()
    Sql "INSERT INTO app.outbox(reading_id,event,channel,due_at) VALUES('$coffeeReading','ready','in_app',now()-interval '1 second') ON CONFLICT DO NOTHING;"
    $gotReady=$false
    for($wi=0;$wi -lt 10 -and -not $gotReady;$wi++){
        $recvCts=[Threading.CancellationTokenSource]::new(3000)
        $r=$ws.ReceiveAsync([ArraySegment[byte]]::new($buf),$recvCts.Token).GetAwaiter().GetResult()
        $msg=[Text.Encoding]::UTF8.GetString($buf,0,$r.Count)
        if($msg.Contains('reading_ready') -and $msg.Contains("$coffeeReading")){$gotReady=$true}
    }
    if(!$gotReady){throw 'SignalR outbox event not received'}
} finally { $ws.Dispose() }

# Zorunlu sürüm politikası uç noktası
$verAndroid=Fetch 'app/version?platform=android' 200
if($verAndroid.minVersionCode -lt 69 -or $verAndroid.storeUrl -notlike '*com.faleyna*'){throw 'Android app version policy mismatch'}
$verIos=Fetch 'app/version?platform=ios' 200
if($verIos.platform -ne 'ios' -or $verIos.minVersionCode -lt 1){throw 'iOS app version policy mismatch'}
Fetch 'app/version?platform=other' 400

# Hesap silme ve cüzdan hareketinin anonim korunması
if((HttpSend 'DELETE' "$BaseUrl/api/v1/profile" $authHdr2).StatusCode -ne 204){throw 'Account delete failed'}
if((HttpSend 'GET' "$BaseUrl/api/v1/profile" $authHdr2).StatusCode -ne 401){throw 'Deleted account session active'}

'Catalog, session, reading visibility, notification and history HTTP tests passed.'
