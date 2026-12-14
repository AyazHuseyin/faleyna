# PowerShell 5.1/7, PostgreSQL 16+ ve .NET 10 kullanır. Ayrı bir süreçte çalıştırın.
param([string]$PostgresBin = 'C:/Program Files/PostgreSQL/16/bin', [string]$AndroidEmulator, [switch]$SchemaTests, [switch]$PendulumTests)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
function HttpStatus([string]$uri) {
    $client = [Net.Http.HttpClient]::new()
    try { return [int]$client.GetAsync($uri).GetAwaiter().GetResult().StatusCode }
    finally { $client.Dispose() }
}
function FreePort {
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
    $listener.Start()
    try { return $listener.LocalEndpoint.Port } finally { $listener.Stop() }
}
function CheckExit { if ($LASTEXITCODE -ne 0) { throw "Komut başarısız ($LASTEXITCODE)." } }

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$artifacts = [IO.Directory]::CreateDirectory((Join-Path $root '.artifacts')).FullName
$work = [IO.Directory]::CreateDirectory((Join-Path $artifacts ([guid]::NewGuid().ToString()))).FullName
$data = Join-Path $work 'pgdata'
$pwFile = Join-Path $work 'init-password'
$pgctl = Join-Path $PostgresBin 'pg_ctl.exe'
$psql = Join-Path $PostgresBin 'psql.exe'
$rngBytes = New-Object byte[] 24
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($rngBytes)
$env:PGPASSWORD = ([BitConverter]::ToString($rngBytes) -replace '-', '')
$env:PGHOST = '127.0.0.1'
$env:PGPORT = [string](FreePort)
$env:PGDATABASE = 'postgres'
$env:PGUSER = 'faleyna_test'
$env:PGCLIENTENCODING = 'UTF8'
$OutputEncoding = [Text.UTF8Encoding]::new($false)
$started = $false
$api = $null
$pendulumMock = $null
try {
    dotnet build (Join-Path $root 'backend/Faleyna.Api.csproj') --no-restore
    CheckExit
    [IO.File]::WriteAllText($pwFile, $env:PGPASSWORD)
    & (Join-Path $PostgresBin 'initdb.exe') -D $data -U $env:PGUSER --pwfile=$pwFile --auth=scram-sha-256 --encoding=UTF8 --locale=C
    CheckExit
    Remove-Item -LiteralPath $pwFile
    & $pgctl -D $data -l (Join-Path $work 'pg.log') -o "-h 127.0.0.1 -p $env:PGPORT" -w start
    CheckExit
    $started = $true
    if ($PendulumTests) {
        & (Join-Path $root 'db/migrate.ps1') -Psql $psql
        & $psql -X -v ON_ERROR_STOP=1 -f (Join-Path $PSScriptRoot 'pendulum-settlement.sql')
        CheckExit
        & $psql -X -v ON_ERROR_STOP=1 -f (Join-Path $PSScriptRoot 'push-retry.sql')
        CheckExit
        & $psql -X -v ON_ERROR_STOP=1 -f (Join-Path $PSScriptRoot 'astrology-calendar.sql')
        CheckExit
        $mockPort = FreePort
        $apiPort = FreePort
        $env:ConnectionStrings__Faleyna = "Host=127.0.0.1;Port=$env:PGPORT;Database=postgres;Username=$env:PGUSER;Password=$env:PGPASSWORD;Timeout=2"
        $env:Pendulum__Url = "http://127.0.0.1:$mockPort/internal/pendulum"
        $env:Pendulum__Secret = 'test-only-secret'
        $env:ASPNETCORE_URLS = "http://127.0.0.1:$apiPort"
        $pendulumMock = Start-Process node -WorkingDirectory $root -ArgumentList @('tests/pendulum-mock.cjs',"$mockPort") -PassThru -WindowStyle Hidden
        $api = Start-Process dotnet -WorkingDirectory $root -ArgumentList 'backend/bin/Debug/net10.0/Faleyna.Api.dll' -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $work 'api.log')
        $ready=$false
        for ($i = 0; $i -lt 30; $i++) {
            try { if ((HttpStatus "http://127.0.0.1:$apiPort/health/live") -eq 200) { $ready=$true; break } } catch { }
            Start-Sleep -Milliseconds 300
        }
        if (!$ready) { throw 'Pendulum test API did not start' }
        & (Join-Path $PSScriptRoot 'deck-api.ps1') -BaseUrl "http://127.0.0.1:$apiPort"
        & (Join-Path $PSScriptRoot 'pendulum-api.ps1') -Psql $psql -BaseUrl "http://127.0.0.1:$apiPort"
        & (Join-Path $PSScriptRoot 'astrology-calendar-api.ps1') -Psql $psql -BaseUrl "http://127.0.0.1:$apiPort"
        return
    }
    if ($SchemaTests) {
        & (Join-Path $PSScriptRoot 'schema-suite.ps1') -PostgresBin $PostgresBin
        return
    }
    $env:ConnectionStrings__Faleyna = "Host=127.0.0.1;Port=$env:PGPORT;Database=postgres;Username=$env:PGUSER;Password=$env:PGPASSWORD;Timeout=2"
    $env:Billing__RevenueCatWebhookSecret = 'test-rc-webhook-secret'
    $env:ASPNETCORE_ENVIRONMENT = 'Development'
    $apiPort = if ($AndroidEmulator) { 5080 } else { FreePort }
    $env:ASPNETCORE_URLS = 'http://127.0.0.1:' + $apiPort
    $api = Start-Process dotnet -WorkingDirectory $root -ArgumentList 'backend/bin/Debug/net10.0/Faleyna.Api.dll' -PassThru -WindowStyle Hidden -RedirectStandardOutput (Join-Path $work 'api.log')
    for ($i = 0; $i -lt 30; $i++) {
        try { $null = Invoke-RestMethod "$env:ASPNETCORE_URLS/health/live" -TimeoutSec 2; break }
        catch { Start-Sleep -Milliseconds 400 }
    }
    foreach ($pass in 1..2) {
        & $psql -X -v ON_ERROR_STOP=1 -f (Join-Path $root 'db/preview/001_intentions.sql')
        CheckExit
    }
    $url = "$env:ASPNETCORE_URLS/api/preview/intention"
    & (Join-Path $root 'db/migrate.ps1') -Psql $psql
    & (Join-Path $PSScriptRoot 'product-api.ps1') -Psql $psql -BaseUrl $env:ASPNETCORE_URLS
    $apiLogPath = Join-Path $work 'api.log'
    $logStream = [IO.FileStream]::new($apiLogPath, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
    try {
        $logReader = [IO.StreamReader]::new($logStream, [Text.Encoding]::UTF8)
        try { $logText = $logReader.ReadToEnd() } finally { $logReader.Dispose() }
    } finally {
        $logStream.Dispose()
    }
    foreach($marker in @('owner@example.invalid','authuser@example.invalid','FaleynaSecret123!','NewSecret123!','LOG-CANARY-PRIVATE-DREAM',$env:PGPASSWORD)){
        if($logText.Contains($marker)){throw 'Kişisel veri günlükte bulundu.'}
    }
    $result = Invoke-RestMethod $url
    if ([string]::IsNullOrWhiteSpace($result.message)) { throw 'Niyet alınamadı.' }
    if ($api.HasExited) { throw 'Test API süreci beklenmedik şekilde kapandı.' }
    if ($AndroidEmulator) {
        & $psql -X -v ON_ERROR_STOP=1 -f (Join-Path $root 'tests/mobile-fixture.sql')
        CheckExit
        & (Join-Path $PSScriptRoot 'android-ui.ps1') -ProjectRoot $root -TestDirectory $work -Avd $AndroidEmulator
    }
    & $psql -X -v ON_ERROR_STOP=1 -c 'UPDATE preview.intentions SET enabled = false'
    CheckExit
    if ((HttpStatus $url) -ne 204) { throw 'Boş katalog durumu yanlış.' }
    & $pgctl -D $data -w stop
    CheckExit
    $started = $false
    if ((HttpStatus $url) -ne 503) { throw 'DB kesintisi durumu yanlış.' }
    'Başarılı: çift kurulum, içerik, boş katalog ve veritabanı kesintisi.'
} finally {
    if ($api -and !$api.HasExited) { $api.Kill(); $api.WaitForExit() }
    if ($pendulumMock -and !$pendulumMock.HasExited) { $pendulumMock.Kill(); $pendulumMock.WaitForExit() }
    if ($started) { & $pgctl -D $data -w stop }
    if (Test-Path -LiteralPath $pwFile) { Remove-Item -LiteralPath $pwFile }
    if (($work -eq [IO.Path]::GetFullPath($work)) -and ([IO.Path]::GetDirectoryName($work) -eq $artifacts) -and !(Test-Path (Join-Path $data 'postmaster.pid'))) {
        try { Remove-Item -LiteralPath $work -Recurse -Force }
        catch { Write-Warning "Geçici test klasörünün kilitli dosyaları kaldı: $work" }
    }
}
