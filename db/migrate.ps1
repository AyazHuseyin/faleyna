# PostgreSQL bağlantısını PGHOST, PGPORT, PGUSER, PGDATABASE ve PGPASSWORD ile verin.
param([string]$Psql = 'psql', [int]$Through = 999, [string]$Directory = (Join-Path $PSScriptRoot 'migrations'))
$ErrorActionPreference='Stop'
$files = @(Get-ChildItem -LiteralPath $Directory -Filter '*.sql' | Sort-Object Name)
foreach ($file in $files) {
    $version = [int]($file.BaseName.Split('_')[0])
    if ($version -gt $Through) { break }
    $hash = (Get-FileHash $file.FullName -Algorithm SHA256).Hash
    $source = [IO.File]::ReadAllText($file.FullName)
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
    $batch | & $Psql -X -q -v ON_ERROR_STOP=1
    if($LASTEXITCODE){throw "Migration başarısız: $($file.Name)"}
}
