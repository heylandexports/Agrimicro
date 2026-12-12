# Reads ONE reference screenshot and prints its layout geometry, because the
# assistant cannot view images in this client. Everything here is measured from
# real pixels:
#   1. an ASCII "map" of the page (background / card / text / green / red / yellow)
#   2. vertical + horizontal edge groups  -> card boundaries, column widths, gaps
#   3. green element bounding boxes       -> buttons, badges, active nav pill
#   4. dark-text row bands per region     -> line heights, hence font sizes
#
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/analyze-ref.ps1
# Output: design-refs/224110-analysis.txt

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$path = 'C:\Users\haris\OneDrive\Pictures\Screenshots\Screenshot 2026-11-26 224110.png'
$outFile = Join-Path (Get-Location) 'design-refs\224110-analysis.txt'
$out = New-Object System.Collections.Generic.List[string]

$bmp = [System.Drawing.Bitmap]::FromFile($path)
$W = $bmp.Width
$H = $bmp.Height
$rect = New-Object System.Drawing.Rectangle 0, 0, $W, $H
$data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$stride = $data.Stride
$buf = New-Object byte[] ($stride * $H)
[System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $buf, 0, $buf.Length)
$bmp.UnlockBits($data)
$bmp.Dispose()

function Pix($x, $y) {
  $i = ($y * $stride) + ($x * 4)
  return @($buf[$i + 2], $buf[$i + 1], $buf[$i])   # R, G, B
}

$out.Add("# Layout analysis: Screenshot 2026-11-26 224110.png")
$out.Add("size: ${W}x${H}")
$out.Add('')

# ------------------------------------------------------------------ ASCII map
$cols = 150
$cell = [Math]::Max(4, [int][Math]::Round($W / $cols))
$rows = [int][Math]::Floor($H / ($cell * 2))
$out.Add("map: ${cols} cols x ${rows} rows, ${cell}x$($cell * 2) px per cell")
$out.Add("legend: ' ' bg  '.' white card  ':' grey  '#' text  'G' green  'R' red  'Y' yellow")
$out.Add('')

for ($ry = 0; $ry -lt $rows; $ry++) {
  $sb = New-Object System.Text.StringBuilder
  for ($rx = 0; $rx -lt $cols; $rx++) {
    $x0 = $rx * $cell
    $y0 = $ry * $cell * 2
    $sr = 0; $sg = 0; $sb2 = 0; $n = 0
    $step = [Math]::Max(2, [int]($cell / 3))
    for ($y = $y0; $y -lt [Math]::Min($y0 + $cell * 2, $H); $y += $step) {
      for ($x = $x0; $x -lt [Math]::Min($x0 + $cell, $W); $x += $step) {
        $i = ($y * $stride) + ($x * 4)
        $r = $buf[$i + 2]; $g = $buf[$i + 1]; $b = $buf[$i]
        if ($r -gt 245 -and $g -gt 245 -and $b -gt 245) {
          # near-white: skip so cards read as white and text stays visible
          $sr += 255; $sg += 255; $sb2 += 255; $n++
          continue
        }
        $sr += $r; $sg += $g; $sb2 += $b; $n++
      }
    }
    if ($n -eq 0) { [void]$sb.Append(' '); continue }
    $r = [int]($sr / $n); $g = [int]($sg / $n); $b = [int]($sb2 / $n)
    $lum = [int](($r + $g + $b) / 3)

    $ch = ' '
    if (($g - $r) -gt 18 -and ($g - $b) -gt 18 -and $g -gt 110) { $ch = 'G' }
    elseif (($r - $g) -gt 45 -and $r -gt 140) { $ch = 'R' }
    elseif ($r -gt 190 -and $g -gt 160 -and ($r - $b) -gt 45) { $ch = 'Y' }
    elseif ($lum -lt 150) { $ch = '#' }
    elseif ($lum -lt 232) { $ch = ':' }
    elseif ($lum -lt 250) { $ch = '.' }
    else { $ch = ' ' }
    [void]$sb.Append($ch)
  }
  $out.Add(('y={0,4} |{1}' -f ($ry * $cell * 2), $sb.ToString()))
}
$out.Add('')

# ------------------------------------------------------- vertical edge groups
$out.Add('## vertical edge groups (card / sidebar boundaries)')
$strength = New-Object int[] $W
for ($x = 0; $x -lt ($W - 1); $x += 1) {
  $c = 0
  for ($y = 0; $y -lt $H; $y += 3) {
    $i = ($y * $stride) + ($x * 4)
    $j = $i + 4
    $l1 = ([int]$buf[$i + 2] + [int]$buf[$i + 1] + [int]$buf[$i]) / 3
    $l2 = ([int]$buf[$j + 2] + [int]$buf[$j + 1] + [int]$buf[$j]) / 3
    if ([Math]::Abs($l1 - $l2) -gt 12) { $c++ }
  }
  $strength[$x] = $c
}
$samples = [Math]::Ceiling($H / 3)
$minStrength = [int]($samples * 0.10)
$inGroup = $false
$start = 0
$peak = 0
for ($x = 0; $x -lt $W; $x++) {
  if ($strength[$x] -ge $minStrength) {
    if (-not $inGroup) { $inGroup = $true; $start = $x; $peak = 0 }
    if ($strength[$x] -gt $peak) { $peak = $strength[$x] }
  } elseif ($inGroup) {
    $inGroup = $false
    $pct = [int](100 * $peak / $samples)
    $out.Add(('  x {0,4}..{1,4}  width {2,3}  peak {3}% of height' -f $start, ($x - 1), ($x - $start), $pct))
  }
}
$out.Add('')

# ----------------------------------------------------- horizontal edge groups
$out.Add('## horizontal edge groups (card top/bottom, header)')
$hstrength = New-Object int[] $H
for ($y = 0; $y -lt ($H - 1); $y += 1) {
  $c = 0
  for ($x = 0; $x -lt $W; $x += 3) {
    $i = ($y * $stride) + ($x * 4)
    $j = $i + ($stride)
    $l1 = ([int]$buf[$i + 2] + [int]$buf[$i + 1] + [int]$buf[$i]) / 3
    $l2 = ([int]$buf[$j + 2] + [int]$buf[$j + 1] + [int]$buf[$j]) / 3
    if ([Math]::Abs($l1 - $l2) -gt 12) { $c++ }
  }
  $hstrength[$y] = $c
}
$hsamples = [Math]::Ceiling($W / 3)
$minH = [int]($hsamples * 0.10)
$inGroup = $false
$start = 0
$peak = 0
for ($y = 0; $y -lt $H; $y++) {
  if ($hstrength[$y] -ge $minH) {
    if (-not $inGroup) { $inGroup = $true; $start = $y; $peak = 0 }
    if ($hstrength[$y] -gt $peak) { $peak = $hstrength[$y] }
  } elseif ($inGroup) {
    $inGroup = $false
    $pct = [int](100 * $peak / $hsamples)
    $out.Add(('  y {0,4}..{1,4}  height {2,3}  peak {3}% of width' -f $start, ($y - 1), ($y - $start), $pct))
  }
}
$out.Add('')

# ------------------------------------------------------- green element boxes
$out.Add('## green elements (buttons, badges, active nav, icons)')
$gs = 4
$gw = [int][Math]::Floor($W / $gs)
$gh = [int][Math]::Floor($H / $gs)
$mask = New-Object byte[] ($gw * $gh)
for ($gy = 0; $gy -lt $gh; $gy++) {
  for ($gx = 0; $gx -lt $gw; $gx++) {
    $x = $gx * $gs
    $y = $gy * $gs
    $i = ($y * $stride) + ($x * 4)
    $r = [int]$buf[$i + 2]; $g = [int]$buf[$i + 1]; $b = [int]$buf[$i]
    if (($g - $r) -gt 25 -and ($g - $b) -gt 20 -and $g -gt 90) { $mask[$gy * $gw + $gx] = 1 }
  }
}
$seen = New-Object byte[] ($gw * $gh)
$boxes = New-Object System.Collections.Generic.List[object]
for ($gy = 0; $gy -lt $gh; $gy++) {
  for ($gx = 0; $gx -lt $gw; $gx++) {
    $idx = $gy * $gw + $gx
    if ($mask[$idx] -ne 1 -or $seen[$idx] -eq 1) { continue }
    $stackX = New-Object System.Collections.Generic.Stack[int]
    $stackY = New-Object System.Collections.Generic.Stack[int]
    $stackX.Push($gx); $stackY.Push($gy)
    $seen[$idx] = 1
    $minx = $gx; $maxx = $gx; $miny = $gy; $maxy = $gy; $area = 0
    while ($stackX.Count -gt 0) {
      $cxp = $stackX.Pop(); $cyp = $stackY.Pop()
      $area++
      if ($cxp -lt $minx) { $minx = $cxp }
      if ($cxp -gt $maxx) { $maxx = $cxp }
      if ($cyp -lt $miny) { $miny = $cyp }
      if ($cyp -gt $maxy) { $maxy = $cyp }
      foreach ($d in @(@(1, 0), @(-1, 0), @(0, 1), @(0, -1))) {
        $nx = $cxp + $d[0]; $ny = $cyp + $d[1]
        if ($nx -lt 0 -or $ny -lt 0 -or $nx -ge $gw -or $ny -ge $gh) { continue }
        $ni = $ny * $gw + $nx
        if ($mask[$ni] -eq 1 -and $seen[$ni] -eq 0) { $seen[$ni] = 1; $stackX.Push($nx); $stackY.Push($ny) }
      }
    }
    $bw = ($maxx - $minx + 1) * $gs
    $bh = ($maxy - $miny + 1) * $gs
    if ($area -ge 40) {
      $boxes.Add([pscustomobject]@{
        X = $minx * $gs; Y = $miny * $gs; W = $bw; H = $bh; Area = $bw * $bh
      })
    }
  }
}
foreach ($bx in ($boxes | Sort-Object -Property Area -Descending | Select-Object -First 30)) {
  $out.Add(('  x={0,4} y={1,4}  {2,4}x{3,4}  area {4}' -f $bx.X, $bx.Y, $bx.W, $bx.H, $bx.Area))
}
$out.Add('')

# -------------------------------------------------------------- text bands
$out.Add('## text row bands (dark pixels), per region')
foreach ($region in @(
  @('sidebar 0..340', 0, 340),
  @('main 340..end', 340, $W)
)) {
  $label = $region[0]; $x0 = [int]$region[1]; $x1 = [int]$region[2]
  $out.Add("### $label")
  $inBand = $false
  $bStart = 0
  for ($y = 0; $y -lt $H; $y++) {
    $c = 0
    for ($x = $x0; $x -lt $x1; $x += 2) {
      $i = ($y * $stride) + ($x * 4)
      $lum = ([int]$buf[$i + 2] + [int]$buf[$i + 1] + [int]$buf[$i]) / 3
      if ($lum -lt 120) { $c++ }
    }
    if ($c -ge 3) {
      if (-not $inBand) { $inBand = $true; $bStart = $y }
    } elseif ($inBand) {
      $inBand = $false
      $hgt = $y - $bStart
      if ($hgt -ge 6) {
        $out.Add(('  y {0,4}..{1,4}  height {2,3}  ~cap{3,3}px' -f $bStart, ($y - 1), $hgt, [int]($hgt * 0.72)))
      }
    }
  }
  $out.Add('')
}

Set-Content -LiteralPath $outFile -Value $out -Encoding UTF8
Write-Output "wrote $outFile ($($out.Count) lines)"
