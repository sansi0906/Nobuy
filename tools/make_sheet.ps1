param(
  [Parameter(Mandatory = $true)][string] $Out,
  [Parameter(Mandatory = $true)][string] $Files,
  [int] $Scale = 4,
  [int] $Gap = 24,
  [string] $Bg = "253,251,246"
)
Add-Type -AssemblyName System.Drawing

$imgs = @()
foreach ($f in ($Files -split ",")) {
  $img = [System.Drawing.Image]::FromFile((Resolve-Path $f).Path)
  $imgs += ,$img
}

$w = 0; $h = 0
foreach ($i in $imgs) {
  $w += $i.Width * $Scale
  $h = [Math]::Max($h, $i.Height * $Scale)
}
$w += $Gap * ($imgs.Count - 1)

$bmp = New-Object System.Drawing.Bitmap($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$bgParts = $Bg.Split(",")
$g.Clear(([System.Drawing.Color]::FromArgb(255, [int]$bgParts[0], [int]$bgParts[1], [int]$bgParts[2])))

$x = 0
foreach ($i in $imgs) {
  $dw = $i.Width * $Scale
  $dh = $i.Height * $Scale
  $rect = New-Object System.Drawing.Rectangle($x, 0, $dw, $dh)
  $g.DrawImage($i, $rect)
  $x += $dw + $Gap
}
$g.Dispose()

$dir = Split-Path -Parent $Out
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
foreach ($i in $imgs) { $i.Dispose() }
Write-Output ("拼接完成：" + $Out + "  " + $w + "x" + $h)
