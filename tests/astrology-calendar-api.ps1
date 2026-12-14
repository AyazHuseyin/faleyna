param([string]$Psql, [string]$BaseUrl)
$ErrorActionPreference = 'Stop'
$token = 'calendar-synthetic-test-token-0123456789'
$hash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($token)))
$actor = [guid]::NewGuid()
& $Psql -Xq -v ON_ERROR_STOP=1 -c "INSERT INTO app.account(id,email) VALUES('$actor','calendar-api@example.invalid'); INSERT INTO app.session VALUES(decode('$hash','hex'),'$actor',now()+interval '1 hour',null); INSERT INTO app.wallet(owner_id,available) VALUES('$actor',150);"
if ($LASTEXITCODE) { throw 'account setup failed' }
$headers = @{ Authorization = "Bearer $token" }
$id = [guid]::NewGuid().ToString()
$payload = @{ requestId=$id; birth=@{ date='1992-01-01'; time='12:00:00'; latitude=41.0; longitude=29.0; zone='Europe/Istanbul' } } | ConvertTo-Json -Compress
$first = Invoke-RestMethod -Method Post -Uri "$BaseUrl/api/v1/astrology-calendar/weeks" -Headers $headers -ContentType 'application/json' -Body $payload
$second = Invoke-RestMethod -Method Post -Uri "$BaseUrl/api/v1/astrology-calendar/weeks" -Headers $headers -ContentType 'application/json' -Body $payload
if ($first.status -ne 'ok' -or $first.available -ne 50 -or $second.weekId -ne $first.weekId -or $second.available -ne 50) { throw 'purchase retry failed' }
$weeks = @(Invoke-RestMethod -Uri "$BaseUrl/api/v1/astrology-calendar/weeks" -Headers $headers)
$days = @(Invoke-RestMethod -Uri "$BaseUrl/api/v1/astrology-calendar/weeks/$($first.weekId)/days" -Headers $headers)
if ($weeks.Count -ne 1 -or $days.Count -ne 1 -or $days[0].status -ne 'pending') { throw 'history or future lock failed' }
'Calendar API purchase, retry, history and future day checks passed.'
