Add-Type -AssemblyName System.Drawing
$paper = [System.Drawing.Color]::FromArgb(255, 251, 248, 242)
$card = [System.Drawing.Color]::FromArgb(255, 253, 251, 246)
$line = [System.Drawing.Color]::FromArgb(255, 232, 225, 212)
$ink = [System.Drawing.Color]::FromArgb(255, 58, 58, 56)
$grey = [System.Drawing.Color]::FromArgb(255, 108, 103, 95)

$out = 'E:\itsme\NoBuy\docs\shots\logo-which.png'
$bmp = New-Object System.Drawing.Bitmap(820, 400)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias
$g.Clear($paper)

$fT = New-Object System.Drawing.Font('Microsoft YaHei', 12)
$fS = New-Object System.Drawing.Font('Microsoft YaHei', 10)
$brInk = New-Object System.Drawing.SolidBrush($ink)
$brGrey = New-Object System.Drawing.SolidBrush($grey)
$penLine = New-Object System.Drawing.Pen($line, 1)
$brCard = New-Object System.Drawing.SolidBrush($card)

function RoundRect($g, $brush, $pen, $x, $y, $w, $h, $r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $p.AddArc($x, $y, $r * 2, $r * 2, 180, 90)
  $p.AddArc($x + $w - $r * 2, $y, $r * 2, $r * 2, 270, 90)
  $p.AddArc($x + $w - $r * 2, $y + $h - $r * 2, $r * 2, $r * 2, 0, 90)
  $p.AddArc($x, $y + $h - $r * 2, $r * 2, $r * 2, 90, 90)
  $p.CloseFigure()
  $g.FillPath($brush, $p)
  if ($pen) { $g.DrawPath($pen, $p) }
  $p.Dispose()
}

# 三张卡
$cards = @(
  @{ x = 30;  file = 'C:\Users\zhczz\Desktop\fsdownload\念起且缓_设计图\01_Logo最终_墨滴版\Logo_主图_1024(方形_小程序图标).png'; t = 'A  后台头像用的那张'; s = '方形主图：自带冷蓝灰底 + 圆角边框' },
  @{ x = 300; file = 'E:\itsme\NoBuy\images\logo.png';                                                        t = 'B  关于页在用的'; s = '透明底完整版：滴 + 涟漪' },
  @{ x = 570; file = 'E:\itsme\NoBuy\images\logo_drop.png';                                                   t = 'C  头像/空态在用的'; s = '只留墨滴，去掉涟漪' }
)
foreach ($c in $cards) {
  RoundRect $g $brCard $penLine $c.x 40 220 300 12
  $img = [System.Drawing.Image]::FromFile($c.file)
  $g.DrawImage($img, $c.x + 50, 90, 120, 120)
  $img.Dispose()
  $g.DrawString($c.t, $fT, $brInk, ($c.x + 16), 240)
  $g.DrawString($c.s, $fS, $brGrey, ($c.x + 16), 268)
}
$g.DrawString('注意 A 卡里那块深蓝灰底：它是图标自己的底色，放到暖纸卡片上会是一块冷色方块', $fS, $brGrey, 30, 356)
$g.Dispose()
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
"ok $out"
