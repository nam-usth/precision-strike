# Extracts every frame of a GIF to <Out>/f000.png ... and prints the frame delays (Windows, no dependencies).
# Usage: powershell -File tools/harness/gif-frames.ps1 -Gif F:\HH_PrecisionStrike.gif -Out tools/harness/ref
param([string]$Gif = 'F:\HH_PrecisionStrike.gif', [string]$Out = (Join-Path $PSScriptRoot 'ref'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $Out | Out-Null
$img = [System.Drawing.Image]::FromFile($Gif)
$dim = New-Object System.Drawing.Imaging.FrameDimension $img.FrameDimensionsList[0]
$n = $img.GetFrameCount($dim)
$delays = $img.GetPropertyItem(0x5100).Value
$d = @()
for ($i = 0; $i -lt $n; $i++) {
  $null = $img.SelectActiveFrame($dim, $i)
  $img.Save((Join-Path $Out ('f{0:D3}.png' -f $i)), [System.Drawing.Imaging.ImageFormat]::Png)
  $d += [BitConverter]::ToInt32($delays, $i * 4) * 10
}
$img.Dispose()
"frames=$n delays(ms)=" + (($d | Select-Object -Unique) -join ',') + " total=" + ($d | Measure-Object -Sum).Sum
