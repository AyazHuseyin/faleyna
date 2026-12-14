param([string]$Psql, [string]$BaseUrl)
$ErrorActionPreference='Stop'
$token='pendulum-synthetic-test-token-0123456789'
$sha=[Security.Cryptography.SHA256]::Create()
try { $hash=([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($token))) -replace '-','') } finally { $sha.Dispose() }
$actor=[guid]::NewGuid()
$seed="INSERT INTO app.account(id,email) VALUES('$actor','pendulum-api@example.invalid'); INSERT INTO app.session VALUES(decode('$hash','hex'),'$actor',now()+interval '1 hour',null); INSERT INTO app.wallet(owner_id,available) VALUES('$actor',20);"
& $Psql -Xq -v ON_ERROR_STOP=1 -c $seed
if($LASTEXITCODE){throw 'Test account setup failed'}
$client=[Net.Http.HttpClient]::new()
function Send([string]$question,[bool]$paid,[guid]$id) {
    $payload=@{ question=$question; useAmethyst=$paid; requestId=$id.ToString() } | ConvertTo-Json -Compress
    $request=[Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::Post,"$BaseUrl/api/v1/daily/pendulum")
    $request.Headers.TryAddWithoutValidation('Authorization',"Bearer $token") | Out-Null
    $request.Content=[Net.Http.StringContent]::new($payload,[Text.Encoding]::UTF8,'application/json')
    $response=$client.SendAsync($request).GetAwaiter().GetResult()
    try { return @{ status=[int]$response.StatusCode; body=($response.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json) } }
    finally { $response.Dispose(); $request.Dispose() }
}
try {
    $free=[guid]::NewGuid(); $paid=[guid]::NewGuid()
    $result=Send '' $false $free
    if($result.status -ne 200 -or $result.body.answer -ne 'Niyet' -or !$result.body.usedFree){throw 'Empty question failed'}
    $retry=Send '' $false $free
    if($retry.status -ne 200 -or $retry.body.guidance -ne $result.body.guidance){throw 'Free retry failed'}
    if((Send 'Yeni bir soru' $false ([guid]::NewGuid())).status -ne 402){throw 'Free quota failed'}
    if((Send 'Borsada yatırım yapayım mı?' $true ([guid]::NewGuid())).status -ne 422){throw 'Out-of-scope question failed'}
    if((Send 'TEST_FAIL' $true ([guid]::NewGuid())).status -ne 503){throw 'AI failure failed'}
    if((Send 'TEST_REJECT' $true ([guid]::NewGuid())).status -ne 422){throw 'AI scope rejection failed'}
    $result=Send 'İş görüşmem nasıl geçer?' $true $paid
    if($result.status -ne 200 -or $result.body.answer -ne 'Evet' -or $result.body.available -ne 15){throw 'Question or charge failed'}
    $retry=Send 'İş görüşmem nasıl geçer?' $true $paid
    if($retry.status -ne 200 -or $retry.body.available -ne 15 -or $retry.body.guidance -ne $result.body.guidance){throw 'Paid retry failed'}
    if((Send 'Farklı soru' $true $paid).status -ne 409){throw 'Request conflict failed'}
    $check=& $Psql -XAtq -c "SELECT available FROM app.wallet WHERE owner_id='$actor'; SELECT count(*) FROM app.daily_ai_request; SELECT count(*) FROM app.ledger WHERE reason='pendulum';"
    if($LASTEXITCODE -or $check[0] -ne '15' -or $check[1] -ne '0' -or $check[2] -ne '1'){throw 'Privacy or accounting mismatch'}
    'Pendulum API, scope, provider failure, retry, accounting and no-queue checks passed.'
} finally { $client.Dispose() }
