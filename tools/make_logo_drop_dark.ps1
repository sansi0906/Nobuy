$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies ([System.Drawing.Bitmap].Assembly.Location) -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
public class Cut2 {
  public static void Run(string src, string dst, int x, int y, int w, int h, int size) {
    using (var bmp = new Bitmap(src))
    using (var tmp = new Bitmap(size, size, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(tmp)) {
        g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
        g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
        g.Clear(Color.Black);
        g.DrawImage(bmp, new Rectangle(0, 0, size, size), new Rectangle(x, y, w, h), GraphicsUnit.Pixel);
      }
      // 黑底转透明：alpha 取亮度
      for (int py = 0; py < size; py++) {
        for (int px = 0; px < size; px++) {
          Color c = tmp.GetPixel(px, py);
          double luma = 0.299 * c.R + 0.587 * c.G + 0.114 * c.B;
          int a = (int)Math.Min(255.0, luma * 2.0);
          if (luma < 10) a = 0;
          tmp.SetPixel(px, py, Color.FromArgb(a, c.R, c.G, c.B));
        }
      }
      tmp.Save(dst, ImageFormat.Png);
    }
  }
}
'@
$src = 'C:\Users\zhczz\Desktop\fsdownload\念起且缓_设计图\01_Logo最终_墨滴版\Logo_深色底_1024(夜间界面).png'
$img = 'E:\itsme\NoBuy\images'
[Cut2]::Run($src, (Join-Path $img 'logo_drop_dark.png'), 335, 255, 360, 360, 192)
Get-ChildItem $img\logo_drop_dark.png | ForEach-Object { "{0} {1}KB" -f $_.Name,[math]::Round($_.Length/1KB,1) }
