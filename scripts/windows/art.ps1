Add-Type -AssemblyName System.Drawing
$ErrorActionPreference='Stop'
function Brush($hex){[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#'+$hex))}
function Canvas($width,$height){
    $global:bmp=New-Object Drawing.Bitmap($width,$height,[Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $global:g=[Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode='AntiAlias'
    $g.TextRenderingHint='AntiAliasGridFit'
    $g.Clear([Drawing.Color]::FromArgb(9,20,31))
}
function Save-Art($name){
    $bmp.Save("$stage\$name.bmp",[Drawing.Imaging.ImageFormat]::Bmp)
    $g.Dispose();$bmp.Dispose()
}
function Label($str,$size,$x,$y,$hex,$style=1){
    $font=New-Object Drawing.Font('Segoe UI',$size,[Drawing.FontStyle]$style,[Drawing.GraphicsUnit]::Pixel)
    $g.DrawString($str,$font,(Brush $hex),$x,$y)
    $font.Dispose()
}
function Poly($hex,$coords){
    $points=for($i=0;$i -lt $coords.Length;$i+=2){[Drawing.Point]::new($coords[$i],$coords[$i+1])}
    $g.FillPolygon((Brush $hex),[Drawing.Point[]]$points)
}
function Logo {
    Label 'NEURO' 144 71 67 'F3FCFF' 3
    Label 'DRIVE' 144 71 202 '97F3CD' 3
}
# Draw the 192 px PNG directly, avoiding GDI's legacy ICO scaling.
$bytes=[IO.File]::ReadAllBytes("$PSScriptRoot\NeuroDrive.ico")
$entry=6
while($entry -lt 6+16*[BitConverter]::ToUInt16($bytes,4) -and $bytes[$entry] -ne 192){$entry+=16}
$stream=[IO.MemoryStream]::new($bytes,[BitConverter]::ToInt32($bytes,$entry+12),[BitConverter]::ToInt32($bytes,$entry+8))
$badge=[Drawing.Bitmap]::new($stream)
Canvas 656 1256
$g.FillEllipse((Brush '102D38'),10,427,750,750)
$g.FillEllipse((Brush '17414B'),96,510,585,585)
Poly '254452' @(0,779,656,505,656,959,0,1233)
foreach($x in 0..5){
    $g.FillPolygon((Brush '91ADAF'),[Drawing.Point[]]@([Drawing.Point]::new(($x*132), (1065-$x*55)),[Drawing.Point]::new(($x*132+80),(1032-$x*55)),[Drawing.Point]::new(($x*132+80),(1042-$x*55)),[Drawing.Point]::new(($x*132),(1075-$x*55))))
}
Logo
$g.DrawImage($badge,[Drawing.Rectangle]::new(92,392,92,92))
Label '2.0   /   WINDOWS   X64' 30 201 413 'BAD4DD'
$g.TranslateTransform(325,836);$g.RotateTransform(-23)
$g.FillRectangle((Brush '071720'),-238,-109,492,248)
foreach($x in -185,114){foreach($y in -133,87){$g.FillRectangle((Brush '070F18'),$x,$y,82,46)}}
Poly '98F6C9' @(-243,-100,190,-100,238,-76,238,76,190,100,-243,100)
$g.FillRectangle((Brush '2F9680'),-220,-15,446,30)
Poly '0D2130' @(-158,-89,60,-89,114,-75,114,75,60,89,-158,89)
$g.FillRectangle((Brush '67DBB8'),-97,-72,124,144)
$g.FillRectangle((Brush '193D48'),-97,-15,124,30)
$g.FillRectangle((Brush '10222C'),-239,-122,22,244)
foreach($y in -74,31){$g.FillRectangle((Brush 'FFFFFF'),207,$y,21,43);$g.FillRectangle((Brush 'FA7353'),-216,$y,16,43)}
$g.ResetTransform()
for($i=0;$i -lt 4;$i++){
    for($j=0;$j -lt 2;$j++){
        if(($i+$j)%2 -eq 0){$g.FillRectangle((Brush '97F3CD'),(478+30*$i),(1131+30*$j),30,30)}
    }
}
Label 'ONLINE   +   OFFLINE' 30 54 1136 '95F4C9'
Save-Art 'start'
Canvas 600 228
$g.ScaleTransform(.55,.55);$g.TranslateTransform(45,-10);Logo
$g.ResetTransform()
$g.DrawImage($badge,[Drawing.Rectangle]::new(382,22,184,184))
$badge.Dispose();$stream.Dispose()
Save-Art 'header'
