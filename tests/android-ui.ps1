# preview-postgres.ps1 -AndroidEmulator tarafından, örnek içerik hazırken çağrılır.
param([Parameter(Mandatory)][string]$ProjectRoot, [Parameter(Mandatory)][string]$TestDirectory,
      [Parameter(Mandatory)][string]$Avd)
$ErrorActionPreference = 'Stop'
$adb = Join-Path $env:ANDROID_HOME 'platform-tools/adb.exe'
$emulator = Join-Path $env:ANDROID_HOME 'emulator/emulator.exe'
$serial = 'emulator-5594'
$apk = Join-Path $ProjectRoot 'android/app/build/outputs/apk/debug/app-debug.apk'
if (!(Test-Path $apk)) { throw 'Önce x86_64 debug APK derlenmeli.' }
foreach ($port in 5594,5595,8081) {
    $probe = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $port)
    try { $probe.Start() } finally { $probe.Stop() }
}
$device = $null
$metro = $null
try {
    $metro = Start-Process node -WorkingDirectory $ProjectRoot -ArgumentList 'node_modules/react-native/cli.js start --port 8081 --host 127.0.0.1 --max-workers 2' -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $TestDirectory 'metro.log') -RedirectStandardError (Join-Path $TestDirectory 'metro.err')
    $device = Start-Process $emulator -ArgumentList @('-avd',$Avd,'-port','5594','-read-only','-no-window','-no-audio','-no-snapshot','-gpu','swiftshader_indirect') -PassThru -WindowStyle Hidden -RedirectStandardError (Join-Path $TestDirectory 'emulator.err')
    for ($i=0; $i -lt 90; $i++) {
        $boot = & $adb -s $serial shell getprop sys.boot_completed 2>$null
        if ("$boot".Trim() -eq '1') { break }
        if ($device.HasExited) { throw "Emülatör başlatılamadı: $(Get-Content (Join-Path $TestDirectory 'emulator.err') -Tail 4)" }
        Start-Sleep -Seconds 2
    }
    if ("$boot".Trim() -ne '1') { throw 'Emülatör zamanında açılmadı.' }
    & $adb -s $serial shell input keyevent KEYCODE_WAKEUP
    & $adb -s $serial shell wm dismiss-keyguard
    & $adb -s $serial shell settings delete global overlay_display_devices
    & $adb -s $serial reverse tcp:8081 tcp:8081
    & $adb -s $serial install -r $apk
    if ($LASTEXITCODE -ne 0) { throw 'APK kurulamadı.' }
    & $adb -s $serial shell am start --display 0 -n com.faleyna.preview/com.faleyna.MainActivity
    for ($i=0; $i -lt 60; $i++) {
        $null = & $adb -s $serial shell uiautomator dump --windows /data/local/tmp/faleyna-window.xml 2>$null
        $ui = & $adb -s $serial shell cat /data/local/tmp/faleyna-window.xml 2>$null
        if ("$ui" -match 'kendime acele|merak ettiğim|merak etti') {
            & $adb -s $serial shell screencap -p /data/local/tmp/faleyna-intention.png
            & $adb -s $serial pull /data/local/tmp/faleyna-intention.png (Join-Path $ProjectRoot '.artifacts/android-intention.png')
            'Android emülatöründe PostgreSQL örnek metni görüldü.'
            return
        }
        if ($i % 5 -eq 0) {
            & $adb -s $serial shell screencap -p /data/local/tmp/faleyna-primary.png
            $null = & $adb -s $serial pull /data/local/tmp/faleyna-primary.png (Join-Path $ProjectRoot '.artifacts/android-primary.png')
            $labels = [regex]::Matches("$ui",'(?:text|content-desc)="([^"]+)"') | ForEach-Object { $_.Groups[1].Value } | Select-Object -First 10
            Write-Host ("Ekranda görülen: " + ($labels -join ' / '))
        }
        Start-Sleep -Seconds 2
    }
    throw 'Android ekranında beklenen örnek metin zamanında görülmedi.'
} finally {
    if ($device -and !$device.HasExited) {
        & $adb -s $serial emu kill 2>$null | Out-Null
        if (!$device.WaitForExit(15000)) { $device.Kill($true); $device.WaitForExit() }
    }
    if ($metro -and !$metro.HasExited) { $metro.Kill($true); $metro.WaitForExit() }
}
