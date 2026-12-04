$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies ([System.Drawing.Bitmap].Assembly.Location) -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;

public class LogoCut {
  // 找出图片里「上块」内容（墨滴）与「下块」内容（涟漪）之间的透明空隙，只保留上块的方形居中版
  public static string Analyze(string src) {
    using (var bmp = new Bitmap(src)) {
      int w = bmp.Width, h = bmp.Height;
      int[] rowAlpha = new int[h];
      for (int y = 0; y < h; y++) {
        int s = 0;
        for (int x = 0; x < w; x++) s += bmp.GetPixel(x, y).A;
        rowAlpha[y] = s;
      }
      int first = -1, last = -1;
      for (int y = 0; y < h; y++) if (rowAlpha[y] > 255 * 6) { if (first < 0) first = y; last = y; }
      // 在 first..last 之间找最宽的连续空带
      int gapStart = -1, gapEnd = -1, bestLen = 0, curStart = -1;
      for (int y = first; y <= last; y++) {
        bool empty = rowAlpha[y] <= 255 * 6;
        if (empty) { if (curStart < 0) curStart = y; }
        else { if (curStart >= 0) { int len = y - curStart; if (len > bestLen) { bestLen = len; gapStart = curStart; gapEnd = y - 1; } curStart = -1; } }
      }
      return string.Format("{0}|{1}|{2}|{3}|{4}|{5}", w, h, first, last, gapStart, gapEnd);
    }
  }

  public static void CropTop(string src, string dst, int gapStart, int size, double padRatio) {
    using (var bmp = new Bitmap(src)) {
      int w = bmp.Width;
      // 上块的内容范围
      int top = -1, bot = -1;
      for (int y = 0; y < gapStart; y++) {
        bool has = false;
        for (int x = 0; x < w; x++) { if (bmp.GetPixel(x, y).A > 12) { has = true; break; } }
        if (has) { if (top < 0) top = y; bot = y; }
      }
      int left = w, right = 0;
      for (int y = top; y <= bot; y++)
        for (int x = 0; x < w; x++)
          if (bmp.GetPixel(x, y).A > 12) { if (x < left) left = x; if (x > right) right = x; }

      int cw = right - left + 1, ch = bot - top + 1;
      int side = (int)(Math.Max(cw, ch) * (1 + padRatio * 2));
      int cx = (left + right) / 2, cy = (top + bot) / 2;

      using (var canvas = new Bitmap(size, size, PixelFormat.Format32bppArgb)) {
        using (var g = Graphics.FromImage(canvas)) {
          g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
          g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
          g.Clear(Color.Transparent);
          double scale = (double)size / side;
          var dest = new RectangleF(
            (float)((size - cw * scale) / 2),
            (float)((size - ch * scale) / 2),
            (float)(cw * scale), (float)(ch * scale));
          var srcRect = new Rectangle(left, top, cw, ch);
          g.DrawImage(bmp, dest, srcRect, GraphicsUnit.Pixel);
        }
        canvas.Save(dst, ImageFormat.Png);
      }
    }
  }
}
'@

Add-Type -ReferencedAssemblies ([System.Drawing.Bitmap].Assembly.Location) -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
public class LogoCropBox {
  public static void Cut(string src, string dst, int x, int y, int w, int h, int size) {
    using (var bmp = new Bitmap(src))
    using (var canvas = new Bitmap(size, size, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(canvas)) {
        g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
        g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
        g.Clear(Color.Transparent);
        g.DrawImage(bmp, new Rectangle(0, 0, size, size), new Rectangle(x, y, w, h), GraphicsUnit.Pixel);
      }
      canvas.Save(dst, ImageFormat.Png);
    }
  }
}
'@

$src = 'C:\Users\zhczz\Desktop\fsdownload\念起且缓_设计图\01_Logo最终_墨滴版'
$img = 'E:\itsme\NoBuy\images'
$full = Join-Path $src 'Logo_透明底_彩色_1024(去边框).png'

# 实测：墨滴 y 270..600 / x 430..600，涟漪 y 690..850 / x 190..820
# 取含滴的方形（中心 515,435，边长 360），四周各留 ~15px 呼吸
[LogoCropBox]::Cut($full, (Join-Path $img 'logo_drop.png'), 335, 255, 360, 360, 192)
Get-ChildItem $img\logo_drop.png | ForEach-Object { "{0} {1}KB" -f $_.Name,[math]::Round($_.Length/1KB,1) }
