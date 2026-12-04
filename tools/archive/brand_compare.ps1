Add-Type -AssemblyName System.Drawing
$img = 'E:\itsme\NoBuy\images'
$paper = [System.Drawing.Color]::FromArgb(255, 251, 248, 242)
$out = 'E:\itsme\NoBuy\docs\shots\brand-compare.png'

$bmp = New-Object System.Drawing.Bitmap(620, 300)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.Clear($paper)

$font = New-Object System.Drawing.Font('Microsoft YaHei', 11)
$grey = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 108, 103, 95))

$a = [System.Drawing.Image]::FromFile((Join-Path $img 'logo.png'))
$b = [System.Drawing.Image]::FromFile((Join-Path $img 'logo_drop.png'))
$g.DrawImage($a, 60, 50, 168, 168)
$g.DrawImage($b, 360, 50, 168, 168)
$g.DrawString('A 完整：滴 + 涟漪', $font, $grey, 66, 232)
$g.DrawString('B 只留滴：一滴悬在纸上', $font, $grey, 356, 232)
$a.Dispose(); $b.Dispose()
$g.Dispose()
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
"ok $out"
