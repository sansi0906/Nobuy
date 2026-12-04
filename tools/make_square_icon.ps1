Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies ([System.Drawing.Bitmap].Assembly.Location) -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
public class SqIcon {
  public static void Make(string src, string dst, int size, int cx, int cy, int cw, int ch, double occupy) {
    using (var bmp = new Bitmap(src))
    using (var canvas = new Bitmap(size, size, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(canvas)) {
        g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
        g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
        g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
        g.Clear(Color.FromArgb(255, 251, 248, 242));
        double scale = size * occupy / Math.Max(cw, ch);
        double dw = cw * scale, dh = ch * scale;
        var dest = new RectangleF((float)((size - dw) / 2), (float)((size - dh) / 2), (float)dw, (float)dh);
        g.DrawImage(bmp, dest, new Rectangle(cx, cy, cw, ch), GraphicsUnit.Pixel);
      }
      canvas.Save(dst, ImageFormat.Png);
    }
  }
}
'@
$src = 'C:\Users\zhczz\Desktop\fsdownload\念起且缓_设计图\01_Logo最终_墨滴版\Logo_透明底_彩色_1024(去边框).png'
$out = 'E:\itsme\NoBuy\docs\brand'
# 内容实测：滴 y270..600，涟漪 y690..850；x 190..830
[SqIcon]::Make($src, (Join-Path $out 'logo-暖纸方形-1024(我做的).png'), 1024, 180, 250, 660, 620, 0.62)
[SqIcon]::Make($src, (Join-Path $out 'logo-暖纸方形-512(我做的).png'), 512, 180, 250, 660, 620, 0.62)
[SqIcon]::Make($src, (Join-Path $out 'logo-暖纸方形-144(我做的).png'), 144, 180, 250, 660, 620, 0.62)
Get-ChildItem (Join-Path $out 'logo-暖纸方形*') | ForEach-Object { "{0} {1}KB" -f $_.Name, [math]::Round($_.Length / 1KB, 1) }

