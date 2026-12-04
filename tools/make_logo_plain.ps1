# tools/make_logo_plain.ps1 —— 设计稿方形主图原样缩放，不裁不留白不动圆角
# 用法：powershell -NoProfile -ExecutionPolicy Bypass -File tools\make_logo_plain.ps1
# 说明：用户选定的是这张 1024 方形主图本身，界面里必须整幅展示，任何裁切/圆角/透明底都算改动。
Add-Type -AssemblyName System.Drawing

$srcPath = 'C:\Users\zhczz\Desktop\fsdownload\念起且缓_设计图\01_Logo最终_墨滴版\Logo_主图_1024(方形_小程序图标).png'
if (-not (Test-Path -LiteralPath $srcPath)) {
  $srcPath = 'E:\itsme\NoBuy\docs\brand\logo-方形-1024.png'
}

$src = [System.Drawing.Bitmap]::FromFile($srcPath)
$root = Split-Path -Parent $PSScriptRoot

function Save-Plain([System.Drawing.Bitmap]$s, $size, $path) {
  $o = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($o)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.DrawImage($s, (New-Object System.Drawing.Rectangle(0, 0, $size, $size)))
  $g.Dispose()
  $o.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $o.Dispose()
  $fi = Get-Item -LiteralPath $path
  Write-Output ("{0}  {1}px  {2:N0} KB" -f $path, $size, ($fi.Length / 1kb))
}

Save-Plain $src 256 (Join-Path $root 'images\logo.png')
Save-Plain $src 512 (Join-Path $root 'docs\brand\logo-原图-512.png')
Save-Plain $src 144 (Join-Path $root 'docs\brand\logo-原图-144-可传后台.png')
$src.Dispose()
