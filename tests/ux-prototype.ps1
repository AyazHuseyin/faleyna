param([string]$Browser = 'C:/Program Files/Google/Chrome/Application/chrome.exe')
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$out=[IO.Directory]::CreateDirectory((Join-Path $root '.artifacts')).FullName
$test=Join-Path $out 'ux-test.html'
$script=@'
<script>
try {
 function click(text){const b=[...document.querySelectorAll('main button')].find(x=>x.textContent===text);if(!b||b.disabled)throw Error(text);b.click()}
 function check(ok,where){if(!ok)throw Error(where)}
 click('Başla');click('Günün niyeti');click('Ana sayfaya dön');click('Fal seç');click('Kahve');click('Örnek yorumcuyla devam et');
 check(document.querySelector('#actions button:last-child').disabled,'eksik fotoğraf');
 for(let n=0;n<3;n++)click('Örnek fotoğraf ekle');
 click('Ücreti incele');click('Vazgeç');check(balance===25,'iptal');click('Seçime dön');click('Ücreti incele');click('10 Ametist ile onayla');check(history.length===1&&balance===15,'tahsilat');
 click('Ana sayfaya dön');click('Son isteğime dön');click('Hazır bildirimini dene');click('Geçmişe dön');click('Kahve · Hazır');
 click('Cüzdan');click('Profil');click('Ana sayfa');click('Fal seç');click('Tarot');click('Örnek yorumcuyla devam et');
 click('Kart 3');click('Kart 1');click('Kart 2');click('✓ Kart 1');click('Kart 4');check(selected.join(',')==='3,2,4','kart sırası');
 const input=document.querySelector('#fields input');input.value='Yeni başlangıç';input.oninput();click('Ücreti incele');
 for(const state of ['loading','offline','permission','low','changed','error','cancel','history','home']){
 const selector=document.querySelector('#scenario');selector.value=state;selector.dispatchEvent(new Event('change'));check(page===state,state)}
 document.body.dataset.test='passed'
} catch(e){document.body.dataset.test='failed-'+e.message}
</script>
'@
$html=[IO.File]::ReadAllText((Join-Path $root 'docs/ux/akislari-dene.html')).Replace('</html>',$script+'</html>')
[IO.File]::WriteAllText($test,$html)
$profile=Join-Path $out ('browser-'+[guid]::NewGuid())
try {
    $dom=& $Browser --headless --disable-gpu --no-first-run "--user-data-dir=$profile" --dump-dom ([uri]$test).AbsoluteUri 2>$null | Out-String
    if($dom -notmatch '<body data-test="passed">'){throw ('Prototip testi başarısız. '+[regex]::Match($dom,'<body[^>]*>').Value)}
    'Chrome: kahve, tarot, iptal, tahsilat, sonuç, gezinme ve 9 ekran durumu geçti.'
} finally {
    if(Test-Path $profile){$actual=(Resolve-Path $profile).Path; if([IO.Path]::GetDirectoryName($actual) -eq $out){Remove-Item -LiteralPath $actual -Recurse -Force -ErrorAction SilentlyContinue}}
    if(Test-Path $test){Remove-Item -LiteralPath $test}
}
