param(
  [string]$RefDir = "F:/Code/Applications/Precision_strike_fable/tools/harness/ref",
  [string]$Frames,          # "14,15,16"
  [int]$Impact = 16,
  [int]$X, [int]$Y, [int]$W, [int]$H,
  [int]$Scale = 3,
  [int]$Cols = 4,
  [string]$Out,
  [switch]$Grid             # draw 10px grid ticks
)
Add-Type -AssemblyName System.Drawing
$list = $Frames.Split(',') | ForEach-Object { [int]$_ }
$cw = $W * $Scale; $ch = $H * $Scale
$rows = [math]::Ceiling($list.Count / $Cols)
$sheet = New-Object System.Drawing.Bitmap ($cw * $Cols + ($Cols-1)*4), ($ch * $rows + ($rows-1)*4)
$g = [System.Drawing.Graphics]::FromImage($sheet)
$g.Clear([System.Drawing.Color]::Black)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$font = New-Object System.Drawing.Font "Consolas", 12, ([System.Drawing.FontStyle]::Bold)
$brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255,255,0,255))
$pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(160,0,255,255)), 1
for ($i = 0; $i -lt $list.Count; $i++) {
  $f = $list[$i]
  $p = Join-Path $RefDir ("f{0:D3}.png" -f $f)
  $bmp = [System.Drawing.Bitmap]::FromFile($p)
  $c = $i % $Cols; $r = [math]::Floor($i / $Cols)
  $dx = $c * ($cw + 4); $dy = $r * ($ch + 4)
  $g.DrawImage($bmp, (New-Object System.Drawing.Rectangle $dx, $dy, $cw, $ch), (New-Object System.Drawing.Rectangle $X, $Y, $W, $H), [System.Drawing.GraphicsUnit]::Pixel)
  if ($Grid) {
    for ($gx = [math]::Ceiling($X/20)*20; $gx -lt $X+$W; $gx += 20) { $px = $dx + ($gx-$X)*$Scale; $g.DrawLine($pen, $px, $dy, $px, $dy+6); $g.DrawLine($pen, $px, $dy+$ch-6, $px, $dy+$ch) }
    for ($gy = [math]::Ceiling($Y/20)*20; $gy -lt $Y+$H; $gy += 20) { $py = $dy + ($gy-$Y)*$Scale; $g.DrawLine($pen, $dx, $py, $dx+6, $py); $g.DrawLine($pen, $dx+$cw-6, $py, $dx+$cw, $py) }
  }
  $ms = ($f - $Impact) * 40
  $g.DrawString(("f{0} {1:+0;-0;0}ms" -f $f, $ms), $font, $brush, ($dx+3), ($dy+3))
  $bmp.Dispose()
}
$sheet.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $sheet.Dispose()
Write-Output "saved $Out"
