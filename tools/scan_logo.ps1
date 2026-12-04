Add-Type -AssemblyName System.Drawing
$p = 'C:\Users\zhczz\Desktop\fsdownload\念起且缓_设计图\01_Logo最终_墨滴版\Logo_透明底_彩色_1024(去边框).png'
$b = [System.Drawing.Bitmap]::FromFile($p)
for ($y = 0; $y -lt $b.Height; $y += 32) {
  $s = 0; $x0 = -1; $x1 = -1
  for ($x = 0; $x -lt $b.Width; $x += 2) {
    $a = $b.GetPixel($x, $y).A
    if ($a -gt 40) { $s += $a; if ($x0 -lt 0) { $x0 = $x }; $x1 = $x }
  }
  "{0}`talpha={1}`tx={2}..{3}" -f $y, $s, $x0, $x1
}
$b.Dispose()
