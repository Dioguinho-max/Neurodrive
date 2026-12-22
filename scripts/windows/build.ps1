param([switch]$Test)
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot\..\.."
$base=(Get-Location).Path
$cache="$base\.portable-cache\win-sdk"
$stage="$cache\stage-$([guid]::NewGuid().ToString('N'))"
$payload="$stage\game"
$out=if($Test){"$cache\test"}else{"$base\NeuroDrive-Windows"}
New-Item -Type Directory -Force -Path $cache,$out,$payload,"$payload\runtime" | Out-Null
function Get-PinnedDownload($name,$url,$hash){
    $file="$cache\$name"
    if(!(Test-Path $file)){curl.exe -fsSL --retry 2 -o $file $url}
    if((Get-FileHash $file).Hash -ne $hash){throw "Verifique $file"}
}
Get-PinnedDownload 'sdk.zip' 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg' 'EF128016DD1E51C59178C827ED5B8AA3322C57AFA8675D930F8109505542AD74'
Get-PinnedDownload 'nsis.7z' 'https://github.com/electron-userland/electron-builder-binaries/releases/download/nsis-3.0.4.1/nsis-3.0.4.1.7z' '9877DF902530F96357D13A7A31AE2B9DF67F48B11FFC9A1700A7C961574EC5FA'
if(!(Test-Path "$cache\sdk\lib\net462")){Expand-Archive "$cache\sdk.zip" "$cache\sdk" -Force}
if(!(Test-Path "$cache\nsis\makensis.exe")){& "$env:ProgramFiles\7-Zip\7z.exe" x "$cache\nsis.7z" "-o$cache\nsis" -y}
$runtime="$base\NeuroDrive-Pendrive\runtime"
if(!(Test-Path "$runtime\node.exe")){
    node scripts/build-portable.cjs
    if($LASTEXITCODE){throw 'Instale Node.js 22 x64 e execute npm ci'}
}
& "$runtime\node.exe" scripts/build-portable.cjs
if($LASTEXITCODE){throw 'Falha ao preparar os arquivos do jogo'}
Copy-Item "$runtime\node.exe","$runtime\NODE-LICENSE-*.txt" "$payload\runtime"
# Reuse the portable build's allowlist, never its database or stale files.
$portable=Get-Content scripts/build-portable.cjs -Raw
$names=[regex]::Matches($portable,"'([a-z0-9-]+\.cjs)'") | ForEach-Object {$_.Groups[1].Value} | Sort-Object -Unique
New-Item -Type Directory -Path "$payload\server","$payload\output","$payload\node_modules" | Out-Null
foreach($name in $names){Copy-Item "server\$name" "$payload\server"}
Copy-Item "$PSScriptRoot\desktop.cjs" "$payload\server"
Copy-Item output\*.html,output\*.js,output\*.css "$payload\output"
Copy-Item output\assets,output\vendor "$payload\output" -Recurse
Copy-Item node_modules\ws "$payload\node_modules" -Recurse
Copy-Item "$cache\sdk\lib\net462\Microsoft.Web.WebView2.Core.dll","$cache\sdk\lib\net462\Microsoft.Web.WebView2.WinForms.dll","$cache\sdk\runtimes\win-x64\native\WebView2Loader.dll" $payload
Copy-Item "$cache\sdk\LICENSE.txt" "$payload\WebView2-LICENSE.txt"
Copy-Item "$cache\sdk\NOTICE.txt" "$payload\WebView2-NOTICE.txt"
ffmpeg -v error -y -i docs/media/neurodrive-oficial-preview.jpg -vf "crop=1000:710:460:20,scale=970:688,pad=1920:1080:920:190:color=0x09141f" -frames:v 1 -q:v 2 "$payload\garage.jpg"
if($LASTEXITCODE){throw 'Falha na capa'}
Add-Type -AssemblyName System.Drawing
$bitmap=New-Object Drawing.Bitmap 128,128
$g=[Drawing.Graphics]::FromImage($bitmap)
$g.Clear([Drawing.Color]::FromArgb(9,20,31))
$g.TextRenderingHint='AntiAliasGridFit'
$font=New-Object Drawing.Font('Segoe UI',56,[Drawing.FontStyle]3)
$mint=New-Object Drawing.SolidBrush([Drawing.Color]::FromArgb(151,241,201))
$g.DrawString('N',$font,[Drawing.Brushes]::White,0,10)
$g.DrawString('D',$font,$mint,54,10)
$g.FillRectangle($mint,12,105,104,5)
$ico=[Drawing.Icon]::FromHandle($bitmap.GetHicon())
$file=[IO.File]::Create("$payload\NeuroDrive.ico")
$ico.Save($file);$file.Close();$g.Dispose();$bitmap.Dispose()
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/win32icon:$payload\NeuroDrive.ico" "/out:$payload\NeuroDrive.exe" "/r:$payload\Microsoft.Web.WebView2.Core.dll" "/r:$payload\Microsoft.Web.WebView2.WinForms.dll" "$PSScriptRoot\Game.cs"
if($LASTEXITCODE){throw 'Falha ao compilar o jogo'}
$files=Get-ChildItem $payload -Recurse -File
if($files.Name -match 'sqlite|^\.env'){throw 'Arquivos privados no pacote'}
$lines=foreach($f in $files){'Delete "$INSTDIR'+$f.FullName.Substring($payload.Length)+'"'}
$lines+=foreach($folder in (Get-ChildItem $payload -Directory -Recurse | Sort-Object FullName -Descending)){'RMDir "$INSTDIR'+$folder.FullName.Substring($payload.Length)+'"'}
Set-Content "$stage\remove.nsh" -Encoding UTF8 -Value $lines
$opts=@('/V2',"/DPAYLOAD=$payload","/DOUT=$out","/DMANIFEST=$stage\remove.nsh")
if($Test){$opts+='/DTEST'}
& "$cache\nsis\makensis.exe" @opts "$PSScriptRoot\Setup.nsi"
if($LASTEXITCODE){throw 'Falha no instalador'}
Copy-Item "$PSScriptRoot\LEIA-ME.txt" $out
Write-Output "Instalador pronto em $out"
