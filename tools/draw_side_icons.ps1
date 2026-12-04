Add-Type -AssemblyName System.Drawing
$img = 'E:\itsme\NoBuy\images'
$S = 4
$SZ = 96
$W = $SZ * $S
$acc = [System.Drawing.Color]::FromArgb(255, 191, 83, 48)
$paper = [System.Drawing.Color]::FromArgb(255, 251, 248, 242)

function Save-Shot($bmp, $file) {
  $small = New-Object System.Drawing.Bitmap($SZ, $SZ, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $sg = [System.Drawing.Graphics]::FromImage($small)
  $sg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $sg.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $sg.DrawImage($bmp, 0, 0, $SZ, $SZ)
  $sg.Dispose()
  $small.Save((Join-Path $img $file), [System.Drawing.Imaging.ImageFormat]::Png)
  $small.Dispose()
}

# 加号
$b1 = New-Object System.Drawing.Bitmap($W, $W, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g1 = [System.Drawing.Graphics]::FromImage($b1)
$g1.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g1.Clear([System.Drawing.Color]::Transparent)
$brA = New-Object System.Drawing.SolidBrush($acc)
$brP = New-Object System.Drawing.SolidBrush($paper)
$g1.FillEllipse($brA, 4 * $S, 4 * $S, 88 * $S, 88 * $S)
$g1.FillRectangle($brP, 45 * $S, 28 * $S, 6 * $S, 40 * $S)
$g1.FillRectangle($brP, 28 * $S, 45 * $S, 40 * $S, 6 * $S)
$g1.Flush()
Save-Shot $b1 'icon_plus.png'
$g1.Dispose(); $b1.Dispose()

# 置顶箭头
$b2 = New-Object System.Drawing.Bitmap($W, $W, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g2 = [System.Drawing.Graphics]::FromImage($b2)
$g2.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g2.Clear([System.Drawing.Color]::Transparent)
$g2.FillEllipse($brA, 4 * $S, 4 * $S, 88 * $S, 88 * $S)
$g2.FillRectangle($brP, 45 * $S, 42 * $S, 6 * $S, 26 * $S)
$tri = [System.Drawing.Point[]]@(
  (New-Object System.Drawing.Point((48 * $S), (26 * $S))),
  (New-Object System.Drawing.Point((31 * $S), (48 * $S))),
  (New-Object System.Drawing.Point((65 * $S), (48 * $S)))
)
$g2.FillPolygon($brP, $tri)
$g2.Flush()
Save-Shot $b2 'icon_top_gold.png'
$g2.Dispose(); $b2.Dispose()
$brA.Dispose(); $brP.Dispose()

Get-ChildItem (Join-Path $img 'icon_plus.png'), (Join-Path $img 'icon_top_gold.png') | ForEach-Object { "{0} {1}KB" -f $_.Name, [math]::Round($_.Length / 1KB, 1) }
"ok"
