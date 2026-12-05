param([string]$Psql,[string]$BaseUrl)
$ErrorActionPreference='Stop'
$token=[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$hash=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($token)))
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
if((Invoke-WebRequest "$BaseUrl/api/v1/daily/koc?locale=xx" -SkipHttpErrorCheck).StatusCode -ne 404){throw 'Unsupported daily locale'}
$contract=Invoke-RestMethod "$BaseUrl/openapi/v1.json"
if($contract.info.version -ne '1.0.0' -or $contract.paths.PSObject.Properties.Count -eq 0){throw 'V1 contract missing'}
function Sql([string]$query) {
    $query | & $Psql -Xq -v ON_ERROR_STOP=1
    if($LASTEXITCODE){throw 'API fixture failed'}
}
function Fetch([string]$path,[int]$status,[bool]$authenticated=$true) {
    $headers=@{}
    if($authenticated){$headers.Authorization="Bearer $token"}
    $r=Invoke-WebRequest "$BaseUrl/api/v1/$path" -Headers $headers -SkipHttpErrorCheck
    if($r.StatusCode -ne $status){throw "$path returned $($r.StatusCode), expected $status"}
    if($status -eq 200){return $r.Content | ConvertFrom-Json}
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
if(@(Fetch 'catalog?clientVersion=1' 200).Count){throw 'Old client saw unsupported offering'}
$offer=Fetch 'catalog/coffee/advisors?clientVersion=2' 200
if($offer.amethyst -ne 12 -or $offer.dailyFreeSlots -ne 1){throw 'Offer mismatch'}
foreach($field in $contract.components.schemas.Offer.required){
    if($null -eq $offer.PSObject.Properties[$field]){throw "Missing v1 DTO property $field"}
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
    $r=Invoke-WebRequest "$BaseUrl/api/v1/$path" -Method Post -Headers @{Authorization="Bearer $token"} -ContentType 'application/json' -Body ($payload|ConvertTo-Json) -SkipHttpErrorCheck
    if ($r.StatusCode -ne $expected) {throw "$path returned $($r.StatusCode), expected $expected"}
    if ($expected -eq 200) {return $r.Content|ConvertFrom-Json}
}
$quote=Post 'quotes' @{kind='dream';advisor='sample'} 200
if($quote.amount -ne 5){throw 'Quote amount'}
$confirmation=@{requestKey=[guid]::NewGuid();note='test';cards=@()}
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
Sql "UPDATE app.session SET revoked_at=now() WHERE account_id='$owner'"
Fetch 'history' 401
'Catalog, session, reading visibility, notification and history HTTP tests passed.'
