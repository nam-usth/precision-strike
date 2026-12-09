# Side-by-side contact sheet: the SC2 reference GIF frame next to our frame at the same time after impact.
# After Defense of the Dominion's notes/test-scripts/montage.ps1.
#   -RefDir     folder of GIF frames f000.png ... (tools/harness/gif-frames.ps1 writes them)
#   -RefImpact  index of the GIF frame where the strike being compared hits (strike 1 = 16, strike 2 = 36)
#   -OursDir / -Prefix   frames written by capture.mjs (<prefix>_t<ms>.png, negative ms as m<ms>)
#   -Times      comma-separated ms after impact, e.g. "-280,0,80" (multiples of 40 match a GIF frame exactly)
#   -Out        output PNG; -TileW width of each tile
param([string]$RefDir, [int]$RefImpact = 16, [string]$OursDir, [string]$Prefix = 'ours',
      [string]$Times = "-280,0,40,80,120,200,280,360,480,640,800,1000,1200,1600,2000,2500",
      [string]$Out, [int]$TileW = 525, [int]$Cols = 2)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$pairs = @()
foreach ($t in ($Times -split "[,; ]+" | Where-Object { $_ -ne "" } | ForEach-Object { [int]$_ })) {
  $fi = [int]($RefImpact + [math]::Round($t / 40))
  $ref = Join-Path $RefDir ('f{0:D3}.png' -f $fi)
  $tag = if ($t -lt 0) { "m$(-$t)" } else { "$t" }
  $ours = Join-Path $OursDir ("{0}_t{1}.png" -f $Prefix, $tag)
  $pairs += , @($t, $ref, $ours)
}
$tileH = [int]($TileW * 329 / 525)
$rows = [math]::Ceiling($pairs.Count / $Cols)
$bmp = New-Object System.Drawing.Bitmap ($TileW * 2 * $Cols + 6 * ($Cols - 1)), ($tileH * $rows)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::Black)
$g.InterpolationMode = 'HighQualityBicubic'
$font = New-Object System.Drawing.Font 'Consolas', 13, ([System.Drawing.FontStyle]::Bold)
for ($i = 0; $i -lt $pairs.Count; $i++) {
  $t, $ref, $ours = $pairs[$i]
  $x = ($i % $Cols) * ($TileW * 2 + 6); $y = [math]::Floor($i / $Cols) * $tileH
  foreach ($k in 0, 1) {
    $f = @($ref, $ours)[$k]
    if (Test-Path $f) {
      $im = [System.Drawing.Image]::FromFile($f)
      # crop ours to the reference aspect (centre crop), then scale to the tile
      $ar = 525 / 329; $sw = $im.Width; $sh = $im.Height
      if ($sw / $sh -gt $ar) { $cw = [int]($sh * $ar); $src = New-Object System.Drawing.Rectangle ([int](($sw - $cw) / 2)), 0, $cw, $sh }
      else { $ch = [int]($sw / $ar); $src = New-Object System.Drawing.Rectangle 0, ([int](($sh - $ch) / 2)), $sw, $ch }
      $g.DrawImage($im, (New-Object System.Drawing.Rectangle ($x + $k * $TileW), $y, $TileW, $tileH), $src, [System.Drawing.GraphicsUnit]::Pixel)
      $im.Dispose()
    } else {
      $g.DrawString('missing ' + [IO.Path]::GetFileName($f), $font, [System.Drawing.Brushes]::Red, $x + $k * $TileW + 8, $y + 60)
    }
    $label = if ($k -eq 0) { "SC2 +${t}ms" } else { "OURS +${t}ms" }
    $g.DrawString($label, $font, [System.Drawing.Brushes]::Magenta, $x + $k * $TileW + 6, $y + 4)
  }
}
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
"wrote $Out ($($pairs.Count) pairs)"
