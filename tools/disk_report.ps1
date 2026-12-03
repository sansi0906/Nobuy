# 磁盘占用快照 / 对比：用来查「跑 e2e 到底占不占盘」
# 用法：
#   pwsh tools/disk_report.ps1 -Snap 前      # 测一次，打标签
#   pwsh tools/disk_report.ps1 -Snap 后      # 跑完 e2e 再测一次
#   pwsh tools/disk_report.ps1 -Diff         # 对比最近两次标签的快照
# 只读操作：只统计体积，不删除、不修改任何文件。

param(
  [string]$Snap,
  [switch]$Diff,
  [string]$Project = 'E:\itsme\NoBuy',
  [string]$Log = "$PSScriptRoot\disk_log.jsonl"
)

$ErrorActionPreference = 'Stop'

function Get-DirSize([string]$path) {
  if (-not (Test-Path -LiteralPath $path)) { return [pscustomobject]@{ MB = 0; Files = 0 } }
  $s = Get-ChildItem -LiteralPath $path -Recurse -File -Force -ErrorAction SilentlyContinue |
       Measure-Object -Property Length -Sum
  [pscustomobject]@{
    MB    = [math]::Round(($s.Sum / 1MB), 1)
    Files = [int]$s.Count
  }
}

function Get-RecycleCount() {
  try {
    $sh = New-Object -ComObject Shell.Application
    return @($sh.Namespace(10).Items()).Count
  } catch { return -1 }
}

function Measure-All {
  $drive = Get-PSDrive E
  $tmp = Get-DirSize $env:TEMP
  [pscustomobject]@{
    at              = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
    eFreeGB         = [math]::Round($drive.Free / 1GB, 2)
    eUsedGB         = [math]::Round($drive.Used / 1GB, 2)
    projectMB       = (Get-DirSize $Project).MB
    projectFiles    = (Get-DirSize $Project).Files
    devtoolsLocalMB = (Get-DirSize "$env:LOCALAPPDATA\微信开发者工具").MB
    devtoolsRoamMB  = (Get-DirSize "$env:APPDATA\微信开发者工具").MB
    devtoolsPartsMB = (Get-DirSize "$env:APPDATA\微信开发者工具\Partitions").MB
    tempMB          = $tmp.MB
    tempFiles       = $tmp.Files
    recycleItems    = (Get-RecycleCount)
  }
}

if ($Diff) {
  if (-not (Test-Path -LiteralPath $Log)) { throw "没有快照记录：$Log" }
  $rows = Get-Content -LiteralPath $Log | Where-Object { $_.Trim() } | ForEach-Object { $_ | ConvertFrom-Json }
  if ($rows.Count -lt 2) { throw "至少要两次快照才能对比，现在只有 $($rows.Count) 次" }
  $b = $rows[-2]; $a = $rows[-1]
  $fmt = '{0,-14} {1,12} {2,12} {3,12}'
  $fmt -f '指标', $b.at.Substring(11), $a.at.Substring(11), '差值'
  $fmt -f 'E 可用(GB)', $b.eFreeGB, $a.eFreeGB, ('{0:+#.##;-#.##;0}' -f ($a.eFreeGB - $b.eFreeGB))
  $fmt -f 'E 已用(GB)', $b.eUsedGB, $a.eUsedGB, ('{0:+#.##;-#.##;0}' -f ($a.eUsedGB - $b.eUsedGB))
  $fmt -f '项目(MB)', $b.projectMB, $a.projectMB, ('{0:+#.#;-#.#;0}' -f ($a.projectMB - $b.projectMB))
  $fmt -f '工具-Local(MB)', $b.devtoolsLocalMB, $a.devtoolsLocalMB, ('{0:+#.#;-#.#;0}' -f ($a.devtoolsLocalMB - $b.devtoolsLocalMB))
  $fmt -f '工具-Roam(MB)', $b.devtoolsRoamMB, $a.devtoolsRoamMB, ('{0:+#.#;-#.#;0}' -f ($a.devtoolsRoamMB - $b.devtoolsRoamMB))
  $fmt -f '其中Partitions', $b.devtoolsPartsMB, $a.devtoolsPartsMB, ('{0:+#.#;-#.#;0}' -f ($a.devtoolsPartsMB - $b.devtoolsPartsMB))
  $fmt -f 'TEMP(MB)', $b.tempMB, $a.tempMB, ('{0:+#.#;-#.#;0}' -f ($a.tempMB - $b.tempMB))
  $fmt -f 'TEMP 文件数', $b.tempFiles, $a.tempFiles, ('{0:+#;-#;0}' -f ($a.tempFiles - $b.tempFiles))
  $fmt -f '回收站条目', $b.recycleItems, $a.recycleItems, ('{0:+#;-#;0}' -f ($a.recycleItems - $b.recycleItems))
  return
}

if (-not $Snap) { throw '请用 -Snap 标签 记录一次，或 -Diff 对比最近两次' }

$m = Measure-All
$m | Add-Member -NotePropertyName label -NotePropertyValue $Snap
($m | ConvertTo-Json -Compress) | Add-Content -LiteralPath $Log -Encoding UTF8
$m | Format-List
Write-Host "已记录到 $Log（标签：$Snap）"
