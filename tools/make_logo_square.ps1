// tools/make_logo_square.ps1 —— 把设计稿方形主图裁成"只留圆角卡片"的透明 PNG，出界面用的各档尺寸
// 用法：powershell -NoProfile -ExecutionPolicy Bypass -File tools\make_logo_square.ps1
Add-Type -AssemblyName System.Drawing

$srcPath = 'C:\Users\zhczz\Desktop\fsdownload\念起且缓_设计图\01_Logo最终_墨滴版\Logo_主图_1024(方形_小程序图标).png'
if (-not (Test-Path -LiteralPath $srcPath)) {
  $srcPath = 'E:\itsme\NoBuy\docs\brand\logo-方形-1024.png'
}

$src = [System.Drawing.Bitmap]::FromFile($srcPath)

# 内卡实测边界（1024 画布）：外圈留白 76..945 / 72..956，取正方 866
$CX = 79; $CY = 76; $SIDE = 866
$RADIUS = 101   # 内卡圆角，实测

function Make-Rounded([System.Drawing.Bitmap]$s, $cx, $cy, $side, $radius) {
  $o = New-Object System.Drawing.Bitmap($side, $side, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($o)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::FromArgb(0, 0, 0, 0))
  # 先画到临时圆角层：用一个 1x1 透明的路径裁剪
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $radius * 2
  $path.AddArc(0, 0, $d, $d, 180, 90)
  $path.AddArc(($side - $d), 0, $d, $d, 270, 90)
  $path.AddArc(($side - $d), ($side - $d), $d, $d, 0, 90)
  $path.AddArc(0, ($side - $d), $d, $d, 90, 90)
  $path.CloseFigure()
  $g.SetClip($path)
  $rect = New-Object System.Drawing.Rectangle($cx, $cy, $side, $side)
  $g.DrawImage($s, (New-Object System.Drawing.Rectangle(0, 0, $side, $side)), $rect, [System.Drawing.GraphicsUnit]::Pixel)
  $g.ResetClip()
  $path.Dispose(); $g.Dispose()
  return $o
}

$master = Make-Rounded $src $CX $CY $SIDE $RADIUS

function Save-Size([System.Drawing.Bitmap]$m, $size, $path, $radius) {
  $o = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($o)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::FromArgb(0, 0, 0, 0))
  $g.SetClip((functionpath $size $radius))
  $g.DrawImage($m, 0, 0, $size, $size)
  $g.ResetClip(); $g.Dispose()
  $o.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $o.Dispose()
}

function functionpath($size, $radius) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $radius * 2
  $p.AddArc(0, 0, $d, $d, 180, 90)
  $p.AddArc(($size - $d), 0, $d, $d, 270, 90)
  $p.AddArc(($size - $d), ($size - $d), $d, $d, 0, 90)
  $p.AddArc(0, ($size - $d), $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

Save-Size $master 192  'E:\itsme\NoBuy\images\logo.png'     19
Save-Size $master 256  'E:\itsme\NoBuy\images\logo_256.png' 25
Save-Size $master 512  'E:\itsme\NoBuy\docs\brand\logo-方形-512-圆角.png' 60
Save-Size $master 1024 'E:\itsme\NoBuy\docs\brand\logo-方形-1024-圆角.png' 120
Save-Size $master 144  'E:\itsme\NoBuy\docs\brand\logo-方形-144-可传后台.png' 17

# 深色也用它自己（就是同一个图标，自带底），保证全站一张
Copy-Item 'E:\itsme\NoBuy\images\logo.png' 'E:\itsme\NoBuy\images\logo_dark.png' -Force

$master.Dispose(); $src.Dispose()
Write-Output 'ok'
