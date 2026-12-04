// tools/tint_logo.ps1 —— 把纯黑墨滴调成"暖墨"（墨褐色，浅处带一点纸暖），输出对比用图
// 用法：powershell -NoProfile -ExecutionPolicy Bypass -File tools\tint_logo.ps1
Add-Type -AssemblyName System.Drawing

$src = 'E:\itsme\NoBuy\images\logo.png'
$b = [System.Drawing.Bitmap]::FromFile($src)
$o = New-Object System.Drawing.Bitmap($b.Width, $b.Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)

for ($y = 0; $y -lt $b.Height; $y++) {
  for ($x = 0; $x -lt $b.Width; $x++) {
    $c = $b.GetPixel($x, $y)
    $a = $c.A
    # 源图四周有很淡的残影噪点，暖化后会显成脏点：低 alpha 直接清掉，很淡的半透明压一档
    if ($a -lt 52) { $o.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(0, 0, 0, 0)); continue }
    if ($a -lt 100) { $a = [int]($a * 0.72) }
    $t = (($c.R + $c.G + $c.B) / 3.0) / 255.0
    # 深部墨褐 #241D1A → 浅部纸暖 #A89184
    $r = [int](36 + 132 * $t)
    $g = [int](29 + 116 * $t)
    $bb = [int](26 + 106 * $t)
    $o.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($c.A, $r, $g, $bb))
  }
}
$o.Save('E:\itsme\NoBuy\docs\brand\logo-暖墨-192.png', [System.Drawing.Imaging.ImageFormat]::Png)

$big = New-Object System.Drawing.Bitmap(512, 512, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g2 = [System.Drawing.Graphics]::FromImage($big)
$g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g2.DrawImage($o, 0, 0, 512, 512)
$g2.Dispose()
$big.Save('E:\itsme\NoBuy\docs\brand\logo-暖墨-512.png', [System.Drawing.Imaging.ImageFormat]::Png)

$big.Dispose()
$o.Dispose()
$b.Dispose()
Write-Output 'ok'
