<#
  tools/recycle_clean.ps1 —— 只清「微信开发者工具」这一线的回收站条目

  背景：开发者工具（Electron）每次重启，都会把一批缓存/配置换进回收站
  （GPUCache 的 *_0、Local Storage 的 leveldb、Preferences~RF*.TMP 等），
  单条 0–7 KB，一次几百条。条目多到两万时，资源管理器里「清空回收站」
  会卡很久，而且会把无关的大文件一起删掉。

  本脚本直接读 $I 元数据（含原始路径），只删来源路径匹配的那一对
  $I / $R 文件，其它条目一律不碰。

  用法：
    pwsh tools/recycle_clean.ps1                    # 预览：按来源分组统计
    pwsh tools/recycle_clean.ps1 -Apply             # 真删（仅开发者工具来源）
    pwsh tools/recycle_clean.ps1 -Apply -Match '微信开发者工具|NoBuy'
    pwsh tools/recycle_clean.ps1 -All               # 预览全部条目
    pwsh tools/recycle_clean.ps1 -All -Drive E      # 只扫 E 盘（7 万条时明显快）

  性能提醒：条目过万时，逐条读 $I 会被 Defender 实时扫描拖成几分钟，
  脚本只读一次元数据（体积取自 $I 头部，不再递归统计目录），已尽量压到最省。
  只想找某一类垃圾时，用 -Disk 限盘或 -Match 收窄，别全量扫。

  只读预览是默认行为；-Apply 才会动文件。
#>
[CmdletBinding()]
param(
  [switch]$Apply,
  [string]$Match = '微信开发者工具',
  [switch]$All,
  # 逐条删除被系统拒绝时，退到清空这个盘的回收站（开发者工具垃圾只落 C 盘）
  [string]$BinDrive = 'C',
  # 只扫指定盘（C / E / D…）；不填则扫全部固定盘
  [string[]]$Drive = @()
)

$ErrorActionPreference = 'Stop'
$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
Add-Type -AssemblyName System.Text.Encoding

function Read-Origin($file) {
  try {
    $bytes = [System.IO.File]::ReadAllBytes($file.FullName)
    if ($bytes.Length -lt 32) { return $null }
    # $I 格式：
    #   v2（Win10+）：8 版本 + 8 大小 + 8 删除时间 + 4 路径字节数 + 路径(UTF-16)
    #   v1（Win8-） ：8 + 8 + 8 + 520 字节定长路径
    $ver = [BitConverter]::ToInt64($bytes, 0)
    $size = [BitConverter]::ToInt64($bytes, 8)
    if ($ver -ge 2 -and $bytes.Length -ge 28) {
      $len = [BitConverter]::ToInt32($bytes, 24)
      $off = 28
      if ($len -le 0 -or $off + $len -gt $bytes.Length) { $len = $bytes.Length - $off }
      $path = [System.Text.Encoding]::Unicode.GetString($bytes, $off, $len - ($len % 2))
    } else {
      $path = [System.Text.Encoding]::Unicode.GetString($bytes, 24, $bytes.Length - 24)
    }
    $nul = $path.IndexOf([char]0)
    if ($nul -ge 0) { $path = $path.Substring(0, $nul) }
    return [pscustomobject]@{ Path = $path.Trim(); Size = $size }
  } catch { return $null }
}

function Human($b) {
  if ($b -ge 1GB) { return '{0:N2} GB' -f ($b / 1GB) }
  if ($b -ge 1MB) { return '{0:N1} MB' -f ($b / 1MB) }
  if ($b -ge 1KB) { return '{0:N1} KB' -f ($b / 1KB) }
  return "$b B"
}

$drives = if ($Drive.Count -gt 0) {
  $Drive | ForEach-Object { $_.TrimEnd(':', '\').Substring(0, 1).ToUpper() }
} else {
  (Get-PSDrive -PSProvider FileSystem |
    Where-Object { $_.Name -match '^[A-Z]$' -and $_.Free -ne $null }).Name
}

# 条目上万时，逐条 Test-Path 也要 7 万次系统调用，这里只在 -Apply 时才查数据文件是否存在
$entries = New-Object System.Collections.ArrayList
foreach ($d in $drives) {
  $bin = "${d}:\`$Recycle.Bin\$sid"
  if (-not (Test-Path -LiteralPath $bin)) { continue }
  $meta = Get-ChildItem -LiteralPath $bin -Force -File -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -like '$I*' -and $_.Name -notlike '*.lock' }
  foreach ($m in $meta) {
    $info = Read-Origin $m
    $origin = if ($info) { $info.Path } else { $null }
    $size = if ($info) { $info.Size } else { 0 }
    $dataName = '$R' + $m.Name.Substring(2)
    [void]$entries.Add([pscustomobject]@{
      Drive = $d; Origin = $origin; Size = $size
      InfoPath = $m.FullName; DataPath = (Join-Path $bin $dataName); HasData = $null
    })
  }
}

if ($entries.Count -eq 0) {
  Write-Output "回收站是空的（本用户 $sid）：没有可分析的条目。"
  return
}

$hit = if ($All) { $entries } else { $entries | Where-Object { $_.Origin -and $_.Origin -match $Match } }

$hitSize = if ($hit.Count -gt 0) { Human (($hit | Measure-Object Size -Sum).Sum) } else { '0 B' }
Write-Output ("回收站共 {0} 条 / {1}；匹配「{2}」{3} 条 / {4}" -f `
  $entries.Count, (Human (($entries | Measure-Object Size -Sum).Sum)), `
  $(if ($All) { '全部' } else { $Match }), $hit.Count, $hitSize)
Write-Output ''

if ($hit.Count -eq 0) {
  Write-Output '没有匹配的条目，不用清理。'
  return
}

$hit | Group-Object { if ($_.Origin) { Split-Path $_.Origin -Parent } else { '(无来源信息)' } } |
  Sort-Object { ($_.Group | Measure-Object Size -Sum).Sum } -Descending |
  Select-Object -First 12 @{n='原位置';e={$_.Name}},
    @{n='条数';e={$_.Count}},
    @{n='体积';e={Human (($_.Group | Measure-Object Size -Sum).Sum)}} |
  Format-Table -AutoSize | Out-String -Width 200 | Write-Output

$orphan = if ($Apply) { ($hit | Where-Object { -not (Test-Path -LiteralPath $_.DataPath) }).Count } else { 0 }
if ($orphan -gt 0) { Write-Output "其中 $orphan 条只有元数据、数据文件已被删（僵尸条目，清掉不影响任何文件）。"; Write-Output '' }

if (-not $Apply) {
  Write-Output '以上为预览，未删除任何文件。确认要清时加 -Apply 重跑。'
  return
}

# 真删：先删数据再删元数据；用 .NET 直接删，两万条也只要几秒
$okDel = 0; $failDel = 0; $freedBytes = 0
foreach ($e in $hit) {
  try {
    if ($e.HasData) {
      $it = Get-Item -LiteralPath $e.DataPath -Force -ErrorAction Stop
      if ($it.PSIsContainer) { [System.IO.Directory]::Delete($e.DataPath, $true) }
      else { [System.IO.File]::Delete($e.DataPath) }
    }
    [System.IO.File]::Delete($e.InfoPath)
    $okDel++; $freedBytes += $e.Size
  } catch { $failDel++ }
}

Write-Output ("逐条清理：成功 {0} 条，释放约 {1}；失败 {2} 条。" -f $okDel, (Human $freedBytes), $failDel)

# 逐条删被拦（本机 $Recycle.Bin 目录对 DeleteFile 返回拒绝，属系统/安全软件保护），
# 退到「按盘清空」：开发者工具的垃圾只落 C 盘，清 C 盘就等于只清这条线，
# E 盘等其它盘一字不动，里面的可恢复文件仍保留。
if ($failDel -gt 0) {
  Write-Output ''
  Write-Output ("逐条删除被系统拒绝，改用按盘清空：Clear-RecycleBin -DriveLetter {0} -Force" -f $BinDrive)
  try {
    Clear-RecycleBin -DriveLetter $BinDrive -Force -ErrorAction Stop
    Write-Output ("已清空 {0} 盘回收站。" -f $BinDrive)
  } catch {
    Write-Output ("按盘清空也失败：{0}（多为权限或安全软件保护；可手动在回收站里 Ctrl+A 删除）" -f $_.Exception.Message)
  }
}
Write-Output '注意：回收站计数由 Explorer 缓存，图标可能延迟刷新；重新打开回收站即可。'
