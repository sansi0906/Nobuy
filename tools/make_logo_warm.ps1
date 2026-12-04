// tools/make_logo_warm.ps1 —— 把设计稿的黑墨滴调成"暖墨"（墨褐 #241B16，高光仍亮），出界面用的三档尺寸
// 用法：powershell -NoProfile -ExecutionPolicy Bypass -File tools\make_logo_warm.ps1
Add-Type -AssemblyName System.Drawing

$src = 'C:\Users\zhczz\Desktop\fsdownload\念起且缓_设计图\01_Logo最终_墨滴版\Logo_透明底_彩色_1024(去边框).png'
$b = [System.Drawing.Bitmap]::FromFile($src)
$W = $b.Width; $H = $b.Height
$tmp = New-Object System.Drawing.Bitmap($W, $H, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)

for ($y = 0; $y -lt $H; $y++) {
  for ($x = 0; $x -lt $W; $x++) {
    $c = $b.GetPixel($x, $y)
    $a = $c.A
    if ($a -lt 14) { $tmp.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(0, 0, 0, 0)); continue }
    # 乘一点再补一点暖：纯黑 → 墨褐，中灰 → 暖灰，高光基本保留
    $r = [int]([math]::Min(255, $c.R * 0.92 + 36))
    $g = [int]([math]::Min(255, $c.G * 0.90 + 28))
    $bb = [int]([math]::Min(255, $c.B * 0.88 + 23))
    $tmp.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($a, $r, $g, $bb))
  }
}

function Save-Size($srcBmp, $size, $path) {
  $o = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($o)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::FromArgb(0, 0, 0, 0))
  $g.DrawImage($srcBmp, 0, 0, $size, $size)
  $g.Dispose()
  $o.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $o.Dispose()
}

Save-Size $tmp 192 'E:\itsme\NoBuy\images\logo.png'
Save-Size $tmp 256 'E:\itsme\NoBuy\images\logo_256.png'
Save-Size $tmp 512 'E:\itsme\NoBuy\docs\brand\logo-暖墨-512.png'
Save-Size $tmp 1024 'E:\itsme\NoBuy\docs\brand\logo-暖墨-1024.png'

$tmp.Dispose(); $b.Dispose()
Write-Output 'ok'
