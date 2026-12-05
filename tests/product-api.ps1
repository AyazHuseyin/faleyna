param([string]$Psql,[string]$BaseUrl)
$ErrorActionPreference='Stop'
$token=[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$hash=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($token)))
$owner=[guid]::NewGuid()
$other=[guid]::NewGuid()
$ready=[guid]::NewGuid()
$hidden=[guid]::NewGuid()
$foreign=[guid]::NewGuid()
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
Sql "UPDATE app.session SET revoked_at=now() WHERE account_id='$owner'"
Fetch 'history' 401
'Catalog, session, reading visibility, notification and history HTTP tests passed.'
