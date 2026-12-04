<#
  tools/ide_trace.ps1 —— 摸清「微信开发者工具 + e2e」这条链路到底动了哪些文件

  只读，不改任何东西。做三件事：
    1. 数开发者工具三个目录（安装 / Roaming / Local）的文件数与体积，给出增量；
    2. 数本机各盘回收站 $I 条目，并按「最近一段时间内被删的」读原始路径分组；
    3. 记录开发者工具相关进程（PID / 内存 / 命令行），看窗口开没开、占多少内存。

  用法：
    pwsh tools/ide_trace.ps1 -Snap 起工具前
    <启动工具 / 跑 e2e / 关工具>
    pwsh tools/ide_trace.ps1 -Snap 起工具后
    pwsh tools/ide_trace.ps1 -Diff

  -RecentMin 控制「最近多少分钟内被删的条目算新垃圾」，默认 60。
  快照追加写 tools/ide_trace_log.jsonl。
#>
[CmdletBinding()]
param(
  [string]$Snap = '',
  [switch]$Diff,
  [int]$RecentMin = 60
)

$ErrorActionPreference = 'Stop'
$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$logPath = Join-Path $PSScriptRoot 'ide_trace_log.jsonl'
$IDE_DIR = 'D:\微信web开发者工具'
$dirs = [ordered]@{
  install = $IDE_DIR
  roaming = 'C:\Users\zhczz\AppData\Roaming\微信开发者工具'
  local   = 'C:\Users\zhczz\AppData\Local\微信开发者工具'
}

function Measure-Tree($path) {
  if (-not (Test-Path -LiteralPath $path)) { return [pscustomobject]@{ Files = 0; MB = 0 } }
  $n = 0; $bytes = 0L
  try {
    foreach ($f in [System.IO.Directory]::EnumerateFiles($path, '*', [System.IO.SearchOption]::AllDirectories)) {
      try { $bytes += [System.IO.FileInfo]::new($f).Length; $n++ } catch { }
    }
  } catch { }
  return [pscustomobject]@{ Files = $n; MB = [math]::Round($bytes / 1MB, 1) }
}

function Read-IOrigin($file) {
  try {
    $b = [System.IO.File]::ReadAllBytes($file)
    if ($b.Length -lt 32) { return $null }
    $ver = [BitConverter]::ToInt64($b, 0)
    if ($ver -ge 2 -and $b.Length -ge 28) {
      $len = [BitConverter]::ToInt32($b, 24); $off = 28
      if ($len -le 0 -or $off + $len -gt $b.Length) { $len = $b.Length - $off }
      $p = [System.Text.Encoding]::Unicode.GetString($b, $off, $len - ($len % 2))
    } else {
      $p = [System.Text.Encoding]::Unicode.GetString($b, 24, $b.Length - 24)
    }
    $i = $p.IndexOf([char]0); if ($i -ge 0) { $p = $p.Substring(0, $i) }
    return $p.Trim()
  } catch { return $null }
}

function Get-Procs {
  $list = @()
  foreach ($p in Get-Process -ErrorAction SilentlyContinue) {
    $path = $null
    try { $path = $p.Path } catch { }
    if ($path -and $path -like "$IDE_DIR*") {
      $list += [pscustomobject]@{
        Id = $p.Id; Name = $p.ProcessName
        MB = [math]::Round($p.WorkingSet64 / 1MB)
      }
    }
  }
  return $list
}

function Get-BinStats {
  $rows = @()
  $cut = (Get-Date).AddMinutes(-$RecentMin)
  foreach ($d in 'C', 'D', 'E') {
    $bin = "${d}:\`$Recycle.Bin\$sid"
    if (-not (Test-Path -LiteralPath $bin)) { continue }
    $meta = @(Get-ChildItem -LiteralPath $bin -Force -File -ErrorAction SilentlyContinue |
      Where-Object { $_.Name -like '$I*' -and $_.Name -notlike '*.lock' })
    $recent = @($meta | Where-Object { $_.LastWriteTime -gt $cut })
    $groups = @{}
    $newBytes = 0L
    foreach ($m in $recent) {
      $origin = Read-IOrigin $m.FullName
      $key = if ($origin) {
        $parts = $origin -split '\\'
        if ($origin -like 'C:\Users\*\AppData\Roaming\*') { 'C:\…\Roaming\' + ($parts[4..5] -join '\') }
        elseif ($origin -like 'C:\Users\*\AppData\Local\*') { 'C:\…\Local\' + ($parts[4..5] -join '\') }
        else { $parts[0..2] -join '\' }
      } else { '(读不到来源)' }
      $groups[$key] = ($groups[$key] + 1)
      try { $newBytes += [BitConverter]::ToInt64([System.IO.File]::ReadAllBytes($m.FullName), 8) } catch { }
    }
    $rows += [pscustomobject]@{
      Drive = $d
      Items = $meta.Count
      RecentItems = $recent.Count
      RecentMB = [math]::Round($newBytes / 1MB, 2)
      RecentGroups = (($groups.GetEnumerator() | Sort-Object Value -Descending |
        Select-Object -First 6 | ForEach-Object { "{0} ({1})" -f $_.Key, $_.Value }) -join '; ')
    }
  }
  return $rows
}

if ($Diff) {
  if (-not (Test-Path $logPath)) { Write-Output '还没有快照，先跑 -Snap。'; return }
  $all = Get-Content $logPath -Encoding UTF8 | ForEach-Object { try { $_ | ConvertFrom-Json } catch { } } | Where-Object { $_ }
  if ($all.Count -lt 2) { Write-Output '至少需要两次快照才能对比。'; return }
  $prev = $all[-2]; $last = $all[-1]
  Write-Output ("对比：{0}（{1}） → {2}（{3}）" -f $prev.Label, $prev.At, $last.Label, $last.At)
  Write-Output ''
  foreach ($k in 'install', 'roaming', 'local') {
    $pf = $prev.Dirs.$k.Files; $lf = $last.Dirs.$k.Files
    $pm = $prev.Dirs.$k.MB; $lm = $last.Dirs.$k.MB
    Write-Output ("{0,-8} 文件 {1,7} → {2,7} ({3:+0;-0;0})   体积 {4,8:N1} → {5,8:N1} MB ({6:+0.0;-0.0;0.0})" -f `
      $k, $pf, $lf, ($lf - $pf), $pm, $lm, [math]::Round($lm - $pm, 1))
  }
  Write-Output ''
  Write-Output ("进程   {0} 个 → {1} 个，内存 {2} MB → {3} MB" -f `
    (@($prev.Procs).Count), (@($last.Procs).Count),
    (($prev.Procs | Measure-Object MB -Sum).Sum), (($last.Procs | Measure-Object MB -Sum).Sum))
  Write-Output ''
  foreach ($pr in $prev.Bins) {
    $lb = $last.Bins | Where-Object { $_.Drive -eq $pr.Drive } | Select-Object -First 1
    if (-not $lb) { continue }
    Write-Output ("回收站 {0}: 条目 {1} → {2} ({3:+0;-0;0})；最近 {4} 分钟新增 {5} 条 / {6} MB" -f `
      $pr.Drive, $pr.Items, $lb.Items, ($lb.Items - $pr.Items), $RecentMin, $lb.RecentItems, $lb.RecentMB)
  }
  Write-Output ''
  Write-Output '新增条目的来源（top 6）：'
  foreach ($b in $last.Bins) {
    if ($b.RecentItems -gt 0) { Write-Output ("  {0} 盘：{1}" -f $b.Drive, $b.RecentGroups) }
  }
  return
}

if (-not $Snap) { Write-Output '用法：pwsh tools/ide_trace.ps1 -Snap <标签>；对比：-Diff'; return }

$dirStats = [ordered]@{}
foreach ($k in $dirs.Keys) { $dirStats[$k] = Measure-Tree $dirs[$k] }
$procs = @(Get-Procs)
$bins = @(Get-BinStats)

$rec = [pscustomobject]@{
  At = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
  Label = $Snap
  Dirs = $dirStats
  Procs = $procs
  Bins = $bins
}

Add-Content -LiteralPath $logPath -Encoding UTF8 -Value ($rec | ConvertTo-Json -Depth 6 -Compress)

Write-Output ("已记录：{0}（{1}）" -f $Snap, $rec.At)
foreach ($k in $dirStats.Keys) {
  Write-Output ("  {0,-8} {1,6} 文件 / {2,8:N1} MB" -f $k, $dirStats[$k].Files, $dirStats[$k].MB)
}
Write-Output ("  进程 {0} 个 / {1} MB：{2}" -f $procs.Count, (($procs | Measure-Object MB -Sum).Sum),
  (($procs | ForEach-Object { "$($_.Name)#$($_.Id)($($_.MB)MB)" }) -join ', '))
foreach ($b in $bins) {
  Write-Output ("  回收站 {0} 盘 {1} 条，最近 {2} 分钟新增 {3} 条 / {4} MB" -f $b.Drive, $b.Items, $RecentMin, $b.RecentItems, $b.RecentMB)
}
Write-Output ''
Write-Output '日志：tools\ide_trace_log.jsonl'
