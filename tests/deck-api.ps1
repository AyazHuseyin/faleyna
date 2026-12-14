param([string]$BaseUrl)
$ErrorActionPreference = 'Stop'
foreach ($deck in @(@('legacy-tarot',78), @('katina_v2',65), @('iskambil',52), @('angel',18))) {
    $name = $deck[0]; $expected = [int]$deck[1]
    $canonical = (Invoke-WebRequest "$BaseUrl/api/v1/catalog/decks/$name/cards" -UseBasicParsing).Content | ConvertFrom-Json
    $legacy = (Invoke-WebRequest "$BaseUrl/api/v1/decks/$name/cards" -UseBasicParsing).Content | ConvertFrom-Json
    if ($canonical.Count -ne $expected -or $legacy.Count -ne $expected) { throw "$name card count mismatch: $($canonical.Count)/$($legacy.Count), expected $expected" }
    if (($canonical.code -join ',') -ne ($legacy.code -join ',') -or $canonical[0].assetKey -eq $null) { throw "$name routes differ" }
}
foreach ($route in @('catalog/decks', 'decks')) {
    try { Invoke-WebRequest "$BaseUrl/api/v1/$route/unknown-deck/cards" -UseBasicParsing | Out-Null; throw 'Unknown deck accepted' }
    catch { if ($_.Exception.Response.StatusCode.value__ -ne 404) { throw } }
}
'All four deck counts and both API routes passed.'
