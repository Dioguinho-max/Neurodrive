param([switch]$Test)
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot\..\.."
$base=(Get-Location).Path
$cache="$base\.portable-cache\win-sdk"
$stage="$cache\stage-$([guid]::NewGuid().ToString('N'))"
$payload="$stage\game"
$out=if($Test){"$cache\native-test"}else{"$base\NeuroDrive-Nativo"}
New-Item -Type Directory -Force -Path $cache,$out,$payload,"$payload\runtime" | Out-Null
function Get-PinnedDownload($name,$url,$hash){
    $file="$cache\$name"
    if(!(Test-Path $file)){curl.exe -fsSL --retry 2 -o $file $url}
    if((Get-FileHash $file).Hash -ne $hash){throw "Verifique $file"}
}
Get-PinnedDownload 'nsis.7z' 'https://github.com/electron-userland/electron-builder-binaries/releases/download/nsis-3.0.4.1/nsis-3.0.4.1.7z' '9877DF902530F96357D13A7A31AE2B9DF67F48B11FFC9A1700A7C961574EC5FA'
if(!(Test-Path "$cache\nsis\makensis.exe")){& "$env:ProgramFiles\7-Zip\7z.exe" x "$cache\nsis.7z" "-o$cache\nsis" -y}
Get-PinnedDownload 'raylib.zip' 'https://github.com/raysan5/raylib/releases/download/5.5/raylib-5.5_win64_msvc16.zip' '8D046084D12353183E701EF4C9D276C21FCD3243C2A368091FABFB2769B8507C'
$lib="$cache\raylib\raylib-5.5_win64_msvc16"
if(!(Test-Path "$lib\lib\raylib.dll")){Expand-Archive "$cache\raylib.zip" "$cache\raylib" -Force}
Copy-Item "$lib\lib\raylib.dll" $payload
Copy-Item "$lib\LICENSE" "$payload\raylib-license.txt"
$runtime="$base\NeuroDrive-Pendrive\runtime"
if(!(Test-Path "$runtime\node.exe")){node scripts/build-portable.cjs}
Copy-Item "$runtime\node.exe","$runtime\NODE-LICENSE-*.txt" "$payload\runtime"
$k="$cache\binding\node_modules\koffi"
if(!(Test-Path "$k\package.json") -or (Get-Content "$k\package.json" -Raw|ConvertFrom-Json).version -ne '2.12.0'){
 npm.cmd install --prefix "$cache\binding" --no-audit --no-fund --ignore-scripts koffi@2.12.0
 if($LASTEXITCODE){throw 'Koffi'}
}
$to="$payload\node_modules\koffi"
New-Item -Type Directory -Path "$to\build\koffi","$payload\engine" | Out-Null
Copy-Item "$k\index.js","$k\package.json","$k\LICENSE.txt","$k\indirect.js" $to
Copy-Item "$k\build\koffi\win32_x64" "$to\build\koffi" -Recurse
Copy-Item output\neurodrive-rally.js,output\neuro-pista-track.js,output\neurodrive-race-engine.js "$payload\engine"
Copy-Item "$PSScriptRoot\game.cjs" $payload
& "$runtime\node.exe" "$PSScriptRoot\audio.cjs" $payload
if($LASTEXITCODE){throw 'Audio'}
. "$PSScriptRoot\art.ps1"
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/win32icon:$payload\NeuroDrive.ico" "/out:$payload\NeuroDrive.exe" "$PSScriptRoot\Launcher.cs"
if($LASTEXITCODE){throw 'Launcher'}
$files=Get-ChildItem $payload -Recurse -File
if($files.Name -match 'sqlite|^\.env'){throw 'Arquivos privados no pacote'}
$lines=foreach($f in $files){'Delete "$INSTDIR'+$f.FullName.Substring($payload.Length)+'"'}
$lines+=foreach($folder in (Get-ChildItem $payload -Directory -Recurse | Sort-Object FullName -Descending)){'RMDir "$INSTDIR'+$folder.FullName.Substring($payload.Length)+'"'}
Set-Content "$stage\remove.nsh" -Encoding UTF8 -Value $lines
$opts=@('/V2',"/DART=$stage","/DPAYLOAD=$payload","/DOUT=$out","/DMANIFEST=$stage\remove.nsh")
if($Test){$opts+='/DTEST'}
& "$cache\nsis\makensis.exe" @opts "$PSScriptRoot\Setup.nsi"
if($LASTEXITCODE){throw 'Falha no instalador'}
Copy-Item "$PSScriptRoot\LEIA-ME.txt" $out
Write-Output "Instalador pronto em $out"

