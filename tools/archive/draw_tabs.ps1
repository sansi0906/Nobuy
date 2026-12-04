Add-Type -AssemblyName System.Drawing
$out = "E:\itsme\NoBuy\images"
$tmp = "E:\itsme\NoBuy\docs\logo-preview"
$S = 4
$SZ = 81
$W = $SZ * $S

$ink = [System.Drawing.Color]::FromArgb(255, 156, 150, 139)   # #9C968B 淡墨
$acc = [System.Drawing.Color]::FromArgb(255, 191, 83, 48)     # #BF5330 朱砂

function NewCanvas {
  $bmp = New-Object System.Drawing.Bitmap($W, $W, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)
  return @($bmp, $g)
}

function DrawHome($g, $pen) {
  $r = New-Object System.Drawing.RectangleF(66, 58, 192, 208)
  $g.DrawRectangle($pen, 66, 58, 192, 208)
  $g.DrawLine($pen, 104, 126, 220, 126)
  $g.DrawLine($pen, 104, 168, 220, 168)
  $g.DrawLine($pen, 104, 210, 176, 210)
}

function DrawTrace($g, $pen, $brush) {
  # 一道折痕似的线：平 — 一跌 — 又平，像一次心动被记下来
  $g.DrawLine($pen, 46, 128, 108, 128)
  $g.DrawLine($pen, 108, 128, 148, 206)
  $g.DrawLine($pen, 148, 206, 188, 128)
  $g.DrawLine($pen, 188, 128, 260, 128)
}

function DrawTray($g, $pen) {
  # 一只搁置的匣：上沿一条，匣身 U 形
  $g.DrawLine($pen, 52, 108, 272, 108)
  $g.DrawLine($pen, 74, 74, 250, 74)
  $g.DrawLine($pen, 74, 74, 74, 108)
  $g.DrawLine($pen, 250, 74, 250, 108)
  $g.DrawLine($pen, 66, 108, 66, 250)
  $g.DrawLine($pen, 258, 108, 258, 250)
  $g.DrawLine($pen, 66, 250, 258, 250)
}

function DrawMine($g, $pen) {
  $g.DrawEllipse($pen, 108, 56, 108, 108)
  $p1 = New-Object System.Drawing.PointF(56, 268)
  $p2 = New-Object System.Drawing.PointF(76, 214)
  $p3 = New-Object System.Drawing.PointF(96, 196)
  $p4 = New-Object System.Drawing.PointF(112, 190)
  $g.DrawBezier($pen, $p1, $p2, $p3, $p4)
  $q1 = New-Object System.Drawing.PointF(212, 190)
  $q2 = New-Object System.Drawing.PointF(228, 190)
  $q3 = New-Object System.Drawing.PointF(248, 214)
  $q4 = New-Object System.Drawing.PointF(268, 268)
  $g.DrawBezier($pen, $q1, $q2, $q3, $q4)
  $g.DrawLine($pen, 112, 190, 212, 190)
}

$names = @('home', 'analysis', 'trash', 'mine')
$offs = @(0, 1, 2, 3)
foreach ($state in @('off', 'on')) {
  $color = if ($state -eq 'on') { $acc } else { $ink }
  foreach ($n in $names) {
    $pair = NewCanvas
    $bmp = $pair[0]; $g = $pair[1]
    $pen = New-Object System.Drawing.Pen($color, 15)
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $brush = New-Object System.Drawing.SolidBrush($color)
    switch ($n) {
      'home' { DrawHome $g $pen }
      'analysis' { DrawTrace $g $pen $brush }
      'trash' { DrawTray $g $pen }
      'mine' { DrawMine $g $pen }
    }
    $small = New-Object System.Drawing.Bitmap($SZ, $SZ, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $sg = [System.Drawing.Graphics]::FromImage($small)
    $sg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $sg.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $sg.DrawImage($bmp, 0, 0, $SZ, $SZ)
    $file = if ($state -eq 'on') { "tab_$n`_on.png" } else { "tab_$n.png" }
    $small.Save((Join-Path $out $file), [System.Drawing.Imaging.ImageFormat]::Png)
    $sg.Dispose(); $small.Dispose(); $pen.Dispose(); $brush.Dispose(); $g.Dispose(); $bmp.Dispose()
  }
}

# 对照图：浅墨 / 朱砂 各一排，每列 162（放大）、81、40、27（逼近真机底部尺寸）
$sheet = New-Object System.Drawing.Bitmap(800, 880)
$g = [System.Drawing.Graphics]::FromImage($sheet)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.Clear([System.Drawing.Color]::FromArgb(255, 251, 248, 242))
$font = New-Object System.Drawing.Font('Consolas', 10)
$grey = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 130, 125, 115))
$y = 20
foreach ($state in @('off', 'on')) {
  $i = 0
  foreach ($n in $names) {
    $file = if ($state -eq 'on') { "tab_$n`_on.png" } else { "tab_$n.png" }
    $img = [System.Drawing.Image]::FromFile((Join-Path $out $file))
    $x = 30 + $i * 186
    $g.DrawImage($img, $x, $y, 162, 162)
    $g.DrawImage($img, $x, $y + 176, 81, 81)
    $g.DrawImage($img, $x, $y + 270, 40, 40)
    $g.DrawImage($img, $x, $y + 322, 27, 27)
    $g.DrawString("$n $state", $font, $grey, $x, $y + 356)
    $img.Dispose()
    $i++
  }
  $y += 430
}
$g.Dispose()
$sheet.Save((Join-Path $tmp 'tab-line-sheet.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$sheet.Dispose()
"ok"




