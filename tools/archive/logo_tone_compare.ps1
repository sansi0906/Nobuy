// tools/logo_tone_compare.ps1 —— 三版 logo 对照：A 纯黑墨滴 / B 设计稿方形主图 / C 暖墨版
// 用法：powershell -NoProfile -ExecutionPolicy Bypass -File tools\logo_tone_compare.ps1
Add-Type -AssemblyName System.Drawing

$W = 1660; $H = 1180
$cardW = 480; $cardH = 470
$xs = @(50, 590, 1130)

$out = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($out)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias
$g.Clear([System.Drawing.Color]::FromArgb(236, 233, 226))

$paper   = [System.Drawing.Color]::FromArgb(251, 248, 242)
$ink     = [System.Drawing.Color]::FromArgb(58, 58, 56)
$ink2    = [System.Drawing.Color]::FromArgb(108, 103, 95)
$fLabel  = New-Object System.Drawing.Font('Microsoft YaHei', 26, [System.Drawing.FontStyle]::Bold)
$fSub    = New-Object System.Drawing.Font('Microsoft YaHei', 19)
$fTitle  = New-Object System.Drawing.Font('Microsoft YaHei', 34, [System.Drawing.FontStyle]::Bold)

function RoundCard([System.Drawing.Graphics]$gg, $x, $y, $w, $h, $color, $radius) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $radius * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc(($x + $w - $d), $y, $d, $d, 270, 90)
  $p.AddArc(($x + $w - $d), ($y + $h - $d), $d, $d, 0, 90)
  $p.AddArc($x, ($y + $h - $d), $d, $d, 90, 90)
  $p.CloseFigure()
  $b = New-Object System.Drawing.SolidBrush($color)
  $gg.FillPath($b, $p)
  $b.Dispose(); $p.Dispose()
}

$g.DrawString('三版墨滴：女性用户看哪一个更"想留下"', $fTitle, (New-Object System.Drawing.SolidBrush($ink)), 50, 24)

$labels = @('A  现在用的 · 纯黑墨滴', 'B  设计稿原版 · 蓝灰方块', 'C  暖墨版 · 墨褐带纸暖')
$subs = @('最"文气"，也最冷；小尺寸像一滴墨点', '有一块底色，在微信列表里最显眼', '还是墨，但不冰；纸上像旧墨')

for ($i = 0; $i -lt 3; $i++) {
  $x = $xs[$i]
  RoundCard $g $x 110 $cardW $cardH $paper 14
}

# A：现有纯黑
$imgA = [System.Drawing.Bitmap]::FromFile('E:\itsme\NoBuy\docs\brand\logo-暖纸方形-512(我做的).png')
$g.DrawImage($imgA, $xs[0], 110, $cardW, $cardH)
# B：设计稿方形主图
$imgB = [System.Drawing.Bitmap]::FromFile('E:\itsme\NoBuy\docs\brand\logo-方形-1024.png')
$g.DrawImage($imgB, $xs[1], 110, $cardW, $cardH)
# C：暖墨
$imgC = [System.Drawing.Bitmap]::FromFile('E:\itsme\NoBuy\docs\brand\logo-暖墨-512.png')
$g.DrawImage($imgC, $xs[2], 110, $cardW, $cardH)

for ($i = 0; $i -lt 3; $i++) {
  $g.DrawString($labels[$i], $fLabel, (New-Object System.Drawing.SolidBrush($ink)), $xs[$i], 604)
  $g.DrawString($subs[$i], $fSub, (New-Object System.Drawing.SolidBrush($ink2)), $xs[$i], 646)
}

# 第二行：微信列表里的圆形头像效果（144 → 96）
$g.DrawString('放进微信列表的圆形头像（96px）', $fSub, (New-Object System.Drawing.SolidBrush($ink2)), 50, 710)
$circleY = 760; $circleD = 190
for ($i = 0; $i -lt 3; $i++) {
  $cx = $xs[$i] + 20
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddEllipse($cx, $circleY, $circleD, $circleD)
  $g.SetClip($path)
  RoundCard $g $cx $circleY $circleD $circleD ([System.Drawing.Color]::FromArgb(251, 248, 242)) 0
  if ($i -eq 0) { $g.DrawImage($imgA, $cx, $circleY, $circleD, $circleD) }
  if ($i -eq 1) { $g.DrawImage($imgB, $cx, $circleY, $circleD, $circleD) }
  if ($i -eq 2) { $g.DrawImage($imgC, $cx, $circleY, $circleD, $circleD) }
  $g.ResetClip()
  $path.Dispose()
}

# 第三行：结论
$fNote = New-Object System.Drawing.Font('Microsoft YaHei', 22)
$note = "界面里（关于页 / 空态 / 引导）：C 最稳 —— 还是墨，不扎眼，也不像一滴脏东西。`n微信后台头像（图标位）：B 更好 —— 有一块底色和一点水面反光，在好友列表里一眼能认出来，也更像「精致的物件」。`nA 的问题不是丑，是冷：纯黑 + 灰涟漪贴在暖纸上，像纸被滴了一滴墨；小尺寸还会糊成污点。"
$g.DrawString($note, $fNote, (New-Object System.Drawing.SolidBrush($ink)), 50, 1000)

$out.Save('E:\itsme\NoBuy\docs\shots\logo-tone-3.png', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $out.Dispose()
Write-Output 'ok'
