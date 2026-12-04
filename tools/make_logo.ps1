$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies ([System.Drawing.Bitmap].Assembly.Location) -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;

public class LogoMake {
  // 深色底版 → 透明底：alpha 取亮度，黑底自然消失，朱砂滴留下
  public static void DarkToAlpha(string src, string dst, int size) {
    using (var bmp = new Bitmap(src)) {
      using (var canvas = new Bitmap(size, size, PixelFormat.Format32bppArgb)) {
        using (var g = Graphics.FromImage(canvas)) {
          g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
          g.DrawImage(bmp, 0, 0, size, size);
        }
        for (int y = 0; y < size; y++) {
          for (int x = 0; x < size; x++) {
            Color c = canvas.GetPixel(x, y);
            double luma = 0.299 * c.R + 0.587 * c.G + 0.114 * c.B;
            int a = (int)Math.Min(255.0, luma * 2.0);
            if (luma < 10) a = 0;
            canvas.SetPixel(x, y, Color.FromArgb(a, c.R, c.G, c.B));
          }
        }
        canvas.Save(dst, ImageFormat.Png);
      }
    }
  }

  public static void Resize(string src, string dst, int size) {
    using (var bmp = new Bitmap(src)) {
      using (var canvas = new Bitmap(size, size, PixelFormat.Format32bppArgb)) {
        using (var g = Graphics.FromImage(canvas)) {
          g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
          g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
          g.Clear(Color.Transparent);
          g.DrawImage(bmp, 0, 0, size, size);
        }
        canvas.Save(dst, ImageFormat.Png);
      }
    }
  }
}
'@

$src = 'C:\Users\zhczz\Desktop\fsdownload\念起且缓_设计图\01_Logo最终_墨滴版'
$img = 'E:\itsme\NoBuy\images'

[LogoMake]::Resize((Join-Path $src 'Logo_透明底_彩色_1024(去边框).png'), (Join-Path $img 'logo.png'), 192)
[LogoMake]::DarkToAlpha((Join-Path $src 'Logo_深色底_1024(夜间界面).png'), (Join-Path $img 'logo_dark.png'), 192)

# 备一份 256 给分享卡 / 关于页大图
[LogoMake]::Resize((Join-Path $src 'Logo_透明底_彩色_1024(去边框).png'), (Join-Path $img 'logo_256.png'), 256)

Get-ChildItem $img\logo*.png | ForEach-Object { "{0} {1}KB" -f $_.Name, [math]::Round($_.Length/1KB,1) }
