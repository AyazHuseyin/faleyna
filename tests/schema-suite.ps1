param([string]$PostgresBin)
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$psql=Join-Path $PostgresBin 'psql.exe'
$migrate=Join-Path $root 'db/migrate.ps1'
function Sql([string]$query) {
    $result=& $psql -XAtq -v ON_ERROR_STOP=1 -c $query
    if($LASTEXITCODE){throw 'SQL doğrulaması başarısız'}
    return $result
}
& $migrate -Psql $psql -Through 1
Sql "INSERT INTO app.account(email) VALUES ('upgrade@example.invalid')"
# Yükseltme sırasında hata alan migration bütün olarak geri alınmalı.
$trial=New-TemporaryFile
$dir=New-Item -ItemType Directory -Path ($trial.FullName+'.fixture')
try {
    Set-Content (Join-Path $dir.FullName '002_trial.sql') 'CREATE TABLE app.rollback_probe(id int); SELECT 1/0;'
    $failed=$false
    try { & $migrate -Psql $psql -Directory $dir.FullName } catch { $failed=$true }
    if(!$failed -or (Sql "SELECT to_regclass('app.rollback_probe') IS NULL AND (SELECT max(version) FROM app.migration)=1") -ne 't'){throw 'Migration geri alınmadı'}
} finally {
    Remove-Item -LiteralPath (Join-Path $dir.FullName '002_trial.sql')
    Remove-Item -LiteralPath $dir.FullName
    Remove-Item -LiteralPath $trial.FullName
}
& $migrate -Psql $psql
& $migrate -Psql $psql
if((Sql "SELECT count(*) FROM app.account WHERE email='upgrade@example.invalid'") -ne 1){throw 'Yükseltmede kayıt kayboldu'}
& $psql -X -v ON_ERROR_STOP=1 -f (Join-Path $PSScriptRoot 'schema-check.sql')
if($LASTEXITCODE){throw 'Şema kabul testi başarısız'}
& (Join-Path $PostgresBin 'pgbench.exe') -n -c 10 -j 2 -t 10 -f (Join-Path $PSScriptRoot 'schema-race.sql') $env:PGDATABASE
if($LASTEXITCODE){throw 'Eşzamanlı cüzdan testi başarısız'}
if((Sql 'SELECT available=10 AND held=100 AND available=(SELECT sum(available_delta) FROM app.ledger) AND held=(SELECT sum(held_delta) FROM app.ledger) FROM app.wallet') -ne 't'){throw 'Bakiye mutabakatı başarısız'}
'Şema, yükseltme ve 100 eşzamanlı işleme ait mutabakat geçti.'
& $psql -X -v ON_ERROR_STOP=1 -f (Join-Path $PSScriptRoot 'retention.sql')
if($LASTEXITCODE){throw 'Saklama ve kuyruk testi başarısız'}
& $psql -X -v ON_ERROR_STOP=1 -f (Join-Path $PSScriptRoot 'booking.sql')
if($LASTEXITCODE){throw 'Rezervasyon ve iade testi başarısız'}
