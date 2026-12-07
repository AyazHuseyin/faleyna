# PostgreSQL bağlantısını PGHOST, PGPORT, PGUSER, PGDATABASE ve PGPASSWORD ile verin.
param([string]$Psql = 'psql', [int]$Through = 999, [string]$Directory = (Join-Path $PSScriptRoot 'migrations'))
$ErrorActionPreference='Stop'
$env:PGCLIENTENCODING = 'UTF8'
$OutputEncoding = [Text.UTF8Encoding]::new($false)
$files = @(Get-ChildItem -LiteralPath $Directory -Filter '*.sql' | Sort-Object Name)
foreach ($file in $files) {
    $version = [int]($file.BaseName.Split('_')[0])
    if ($version -gt $Through) { break }
    $hash = (Get-FileHash $file.FullName -Algorithm SHA256).Hash
    $source = [IO.File]::ReadAllText($file.FullName, [Text.Encoding]::UTF8)
    $batch = @"
BEGIN;
SELECT pg_advisory_xact_lock(861405);
CREATE SCHEMA IF NOT EXISTS app;
CREATE TABLE IF NOT EXISTS app.migration(version integer PRIMARY KEY, checksum text NOT NULL);
DO `$`$ BEGIN
 IF EXISTS(SELECT FROM app.migration WHERE version=$version AND checksum<>'$hash') THEN RAISE EXCEPTION 'migration checksum mismatch'; END IF;
END `$`$;
SELECT NOT EXISTS(SELECT FROM app.migration WHERE version=$version) AS needed \gset
\if :needed
$source
INSERT INTO app.migration VALUES($version,'$hash');
\endif
COMMIT;
"@
    $tmp = [IO.Path]::GetTempFileName()
    try {
        [IO.File]::WriteAllText($tmp, $batch, [Text.UTF8Encoding]::new($false))
        & $Psql -X -q -v ON_ERROR_STOP=1 -f $tmp
    } finally {
        if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp }
    }
    if($LASTEXITCODE){throw "Migration başarısız: $($file.Name)"}
}
