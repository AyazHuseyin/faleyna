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
function QuietAdb([string[]]$AdbArgs) {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { return (& $adb @AdbArgs 2>$null) } finally { $ErrorActionPreference = $prev }
}
function StopTree($proc) {
    if ($PSVersionTable.PSVersion.Major -ge 7) { $proc.Kill($true) }
    else {
        $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
        try { & taskkill /PID $proc.Id /T /F 2>$null | Out-Null } finally { $ErrorActionPreference = $prev }
    }
}
try {
    $metro = Start-Process node -WorkingDirectory $ProjectRoot -ArgumentList 'node_modules/react-native/cli.js start --port 8081 --host 127.0.0.1 --max-workers 2' -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $TestDirectory 'metro.log') -RedirectStandardError (Join-Path $TestDirectory 'metro.err')
    $device = Start-Process $emulator -ArgumentList @('-avd',$Avd,'-port','5594','-read-only','-no-window','-no-audio','-no-snapshot-save','-no-boot-anim','-gpu','swiftshader_indirect') -PassThru -WindowStyle Hidden -RedirectStandardError (Join-Path $TestDirectory 'emulator.err')
    for ($i=0; $i -lt 120; $i++) {
        $boot = QuietAdb @('-s',$serial,'shell','getprop','sys.boot_completed')
        if ("$boot".Trim() -eq '1') { break }
        if ($device.HasExited) { throw "Emülatör başlatılamadı: $(Get-Content (Join-Path $TestDirectory 'emulator.err') -Tail 4)" }
        Start-Sleep -Seconds 2
    }
    if ("$boot".Trim() -ne '1') { throw 'Emülatör zamanında açılmadı.' }
    for ($w=0; $w -lt 30; $w++) {
        $win = QuietAdb @('-s',$serial,'shell','dumpsys','window','windows')
        if ("$win".Contains('StatusBar')) { break }
        Start-Sleep -Seconds 2
    }
    function WakeDisplay {
        $null = QuietAdb @('-s',$serial,'shell','svc','power','stayon','true')
        $null = QuietAdb @('-s',$serial,'shell','locksettings','set-disabled','true')
        $null = QuietAdb @('-s',$serial,'shell','input','keyevent','KEYCODE_WAKEUP')
        $null = QuietAdb @('-s',$serial,'shell','wm','dismiss-keyguard')
    }
    for ($k=0; $k -lt 15; $k++) {
        WakeDisplay
        $act = (QuietAdb @('-s',$serial,'shell','dumpsys','activity','activities')) -join "`n"
        if ($act -and -not ($act -match 'mSleeping=true') -and -not ($act -match 'mKeyguardShowing=true')) { break }
        Start-Sleep -Seconds 2
    }
    & $adb -s $serial shell settings delete global overlay_display_devices
    & $adb -s $serial shell settings put global hide_error_dialogs 1
    & $adb -s $serial shell settings put secure anr_show_background 0
    & $adb -s $serial reverse tcp:8081 tcp:8081
    for ($m=0; $m -lt 30; $m++) {
        try { if ((Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://127.0.0.1:8081/status').StatusCode -eq 200) { break } } catch {}
        Start-Sleep -Seconds 1
    }
    & $adb -s $serial install -r $apk
    if ($LASTEXITCODE -ne 0) { throw 'APK kurulamadı.' }
    $null = QuietAdb @('-s',$serial,'shell','am','force-stop','com.faleyna.preview')
    WakeDisplay
    & $adb -s $serial shell am start -W --display 0 -n com.faleyna.preview/com.faleyna.MainActivity
    function FindLabel([string]$label,[switch]$Tap) {
        Write-Host "UI: $label"
        $relaunches = 0
        $raw = ''
        $localXml = Join-Path $TestDirectory 'faleyna-window.xml'
        for ($try=0; $try -lt 90; $try++) {
            $act = (QuietAdb @('-s',$serial,'shell','dumpsys','activity','activities')) -join "`n"
            if ($act -match 'mSleeping=true' -or $act -match 'mKeyguardShowing=true') {
                WakeDisplay
                if (($try % 4) -eq 3) { $null = QuietAdb @('-s',$serial,'shell','input','keyevent','KEYCODE_POWER') }
                Start-Sleep -Seconds 2
                continue
            }
            Remove-Item -LiteralPath $localXml -ErrorAction SilentlyContinue
            $null = QuietAdb @('-s',$serial,'shell','uiautomator','dump','--windows','/data/local/tmp/faleyna-window.xml')
            $null = QuietAdb @('-s',$serial,'pull','/data/local/tmp/faleyna-window.xml',$localXml)
            if(!(Test-Path $localXml)){
                if($relaunches -lt 5){
                    $relaunches++
                    WakeDisplay
                    $null = QuietAdb @('-s',$serial,'shell','am','start','--display','0','-n','com.faleyna.preview/com.faleyna.MainActivity')
                }
                Start-Sleep -Seconds 2
                continue
            }
            $raw=[IO.File]::ReadAllText($localXml)
            try {
                [xml]$tree=$raw -join ''
                $anr=$tree.SelectNodes('//node') | Where-Object { $_.GetAttribute('resource-id') -eq 'android:id/aerr_close' } | Select-Object -First 1
                if($anr){
                    $coords=[regex]::Matches($anr.GetAttribute('bounds'),'\d+') | ForEach-Object { [int]$_.Value }
                    & $adb -s $serial shell input tap ([int](($coords[0]+$coords[2])/2)) ([int](($coords[1]+$coords[3])/2))
                    Start-Sleep -Milliseconds 500
                    continue
                }
                if((!$raw.Contains('com.faleyna.preview') -and $raw.Contains('NexusLauncherActivity') -and !$raw.Contains('intentresolver') -and $relaunches -lt 3) -or ($raw.Trim() -eq "<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><displays />" -and $relaunches -lt 5)){
                    $relaunches++
                    WakeDisplay
                    $null = QuietAdb @('-s',$serial,'shell','am','start','--display','0','-n','com.faleyna.preview/com.faleyna.MainActivity')
                    Start-Sleep -Seconds 2
                    continue
                }
                $node=$tree.SelectNodes('//node') | Where-Object {
                    $_.GetAttribute('text').Contains($label) -or $_.GetAttribute('content-desc').Contains($label)
                } | Select-Object -Last 1
                if($node){
                    if($Tap){
                        $coords=[regex]::Matches($node.GetAttribute('bounds'),'\d+') | ForEach-Object { [int]$_.Value }
                        & $adb -s $serial shell input tap ([int](($coords[0]+$coords[2])/2)) ([int](($coords[1]+$coords[3])/2))
                        Start-Sleep -Milliseconds 400
                    }
                    return
                }
            } catch [System.Xml.XmlException] {}
            Start-Sleep -Milliseconds 350
        }
        & $adb -s $serial shell screencap -p /data/local/tmp/faleyna-failure.png
        $null = QuietAdb @('-s',$serial,'pull','/data/local/tmp/faleyna-failure.png',(Join-Path $ProjectRoot '.artifacts/android-failure.png'))
        $logcat = QuietAdb @('-s',$serial,'logcat','-d','-s','ReactNativeJS:*','ReactNative:*','AndroidRuntime:*','DEBUG:*','libc:*')
        if ($logcat) { [IO.File]::WriteAllLines((Join-Path $ProjectRoot '.artifacts/android-logcat.txt'), $logcat, [Text.UTF8Encoding]::new($false)) }
        $dump = QuietAdb @('-s',$serial,'shell','dumpsys','window','displays')
        if ($dump) { [IO.File]::WriteAllLines((Join-Path $ProjectRoot '.artifacts/android-dumpsys.txt'), $dump, [Text.UTF8Encoding]::new($false)) }
        $seen=[regex]::Matches($raw,'(?:text|content-desc)="([^"]+)"') | Select-Object -First 20 | ForEach-Object {$_.Groups[1].Value}
        throw "Ekranda bulunamadı: $label. Görünen: $($seen -join ' / ')"
    }
    FindLabel 'Günün niyeti' -Tap
    FindLabel 'Paylaş'
    Start-Sleep -Milliseconds 600
    & $adb -s $serial shell input keyevent 4
    FindLabel 'Günlük burç' -Tap
    FindLabel 'Koç' -Tap
    FindLabel 'Paylaş' -Tap
    FindLabel 'Copy'
    Start-Sleep -Milliseconds 500
    & $adb -s $serial shell input keyevent 4
    Start-Sleep -Milliseconds 800
    FindLabel 'Koç · Günlük burç'
    FindLabel 'Geri' -Tap
    FindLabel 'Geri' -Tap
    FindLabel 'Yorum seç' -Tap
    FindLabel 'Rüya' -Tap
    FindLabel 'Deneme yorumcusu' -Tap
    FindLabel 'Standart toplam 5 Ametist'
    & $adb -s $serial shell screencap -p /data/local/tmp/faleyna-product.png
    & $adb -s $serial pull /data/local/tmp/faleyna-product.png (Join-Path $ProjectRoot '.artifacts/android-product.png')
    'Android: günlük niyet, burç, paylaşım, geri ve yorumcu seçimi doğrulandı.'
} finally {
    if ($device -and !$device.HasExited) {
        $null = QuietAdb @('-s',$serial,'emu','kill')
        if (!$device.WaitForExit(15000)) {
            StopTree $device
            $device.WaitForExit()
        }
    }
    if ($metro -and !$metro.HasExited) {
        StopTree $metro
        $metro.WaitForExit()
    }
}
