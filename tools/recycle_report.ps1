# 梳理回收站：按「原位置」和体积分类，看清是谁在往里丢东西（只读，不删任何东西）
param([string]$Out = "$PSScriptRoot\recycle_report.txt")

$sh = New-Object -ComObject Shell.Application
$bin = $sh.Namespace(10)
$items = @($bin.Items())
$rows = New-Object System.Collections.ArrayList

foreach ($i in $items) {
  $origin = ''
  $bytes = 0
  $when = $null
  try { $origin = [string]$i.ExtendedProperty('System.Recycle.DeletedFrom') } catch { }
  try { $bytes = [int64]$i.ExtendedProperty('System.Size') } catch { }
  try { $when = [datetime]$i.ExtendedProperty('System.DateDeleted') } catch { }
  [void]$rows.Add([pscustomobject]@{ Origin = $origin; Bytes = $bytes; When = $when })
}

$total = $rows.Count
$sumMB = [math]::Round((($rows | Measure-Object Bytes -Sum).Sum / 1MB), 1)

$lines = @()
$lines += "回收站条目合计：$total"
$lines += "回收站占用体积：$sumMB MB"
$lines += ""
$lines += "按来源顶层目录（前 15）："
$lines += "  条目    体积MB  原位置"
$rows | Group-Object { (($_.Origin -split '\\')[0..2]) -join '\' } |
  Sort-Object Count -Descending | Select-Object -First 15 | ForEach-Object {
    $mb = [math]::Round((($_.Group | Measure-Object Bytes -Sum).Sum / 1MB), 2)
    $lines += ("  {0,6}  {1,8}  {2}" -f $_.Count, $mb, $_.Name)
  }

$lines += ""
$lines += "按小时（最近 8 个时段）："
$rows | Where-Object { $_.When } | Group-Object { $_.When.ToString('MM-dd HH:00') } | Sort-Object Name -Descending |
  Select-Object -First 8 | ForEach-Object {
    $mb = [math]::Round((($_.Group | Measure-Object Bytes -Sum).Sum / 1MB), 2)
    $lines += ("  {0}  {1,6} 条  {2,7} MB" -f $_.Name, $_.Count, $mb)
  }

$lines += ""
$lines += "微信开发者工具相关（前 12 个具体子目录）："
$rows | Where-Object { $_.Origin -match '微信开发者工具' } |
  Group-Object { Split-Path $_.Origin -Parent } | Sort-Object Count -Descending |
  Select-Object -First 12 | ForEach-Object {
    $mb = [math]::Round((($_.Group | Measure-Object Bytes -Sum).Sum / 1MB), 3)
    $lines += ("  {0,6} 条  {1,8} MB  {2}" -f $_.Count, $mb, $_.Name)
  }

$lines | Out-File -LiteralPath $Out -Encoding UTF8
$lines -join "`n"
