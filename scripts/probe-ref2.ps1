# Very fine probe of two ambiguous spots in the reference screenshot.
# Prints per-cell luminance so a white glyph inside a green chip is visible.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/probe-ref2.ps1

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$path = 'C:\Users\haris\OneDrive\Pictures\Screenshots\Screenshot 2026-11-26 224110.png'
$bmp = [System.Drawing.Bitmap]::FromFile($path)
$rect = New-Object System.Drawing.Rectangle 0, 0, $bmp.Width, $bmp.Height
$data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$stride = $data.Stride
$buf = New-Object byte[] ($stride * $bmp.Height)
[System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $buf, 0, $buf.Length)
$bmp.UnlockBits($data)
$bmp.Dispose()

function ProbeFine {
  param([string]$Label, [int]$X0, [int]$Y0, [int]$W, [int]$H, [int]$Cell)

  Write-Output ''
  Write-Output "=== $Label   x=$X0 y=$Y0 ${W}x${H} cell=${Cell}px"
  Write-Output '   L=lum<110  +=lum<170  :=lum<225  .=lum<248  ' '=white  #=dark-green  *=green  W=white-on-green'

  $cols = [int][Math]::Floor($W / $Cell)
  $rows = [int][Math]::Floor($H / $Cell)

  for ($ry = 0; $ry -lt $rows; $ry++) {
    $line = New-Object System.Text.StringBuilder
    for ($rx = 0; $rx -lt $cols; $rx++) {
      $sr = 0; $sg = 0; $sb = 0; $n = 0
      for ($y = $Y0 + $ry * $Cell; $y -lt [Math]::Min($Y0 + ($ry + 1) * $Cell, $Y0 + $H); $y++) {
        for ($x = $X0 + $rx * $Cell; $x -lt [Math]::Min($X0 + ($rx + 1) * $Cell, $X0 + $W); $x++) {
          $i = ($y * $stride) + ($x * 4)
          $sr += $buf[$i + 2]; $sg += $buf[$i + 1]; $sb += $buf[$i]; $n++
        }
      }
      if ($n -eq 0) { [void]$line.Append(' '); continue }
      $r = [int]($sr / $n); $g = [int]($sg / $n); $b = [int]($sb / $n)
      $lum = [int](($r + $g + $b) / 3)
      $isGreen = (($g - $r) -gt 20 -and ($g - $b) -gt 20 -and $g -gt 100)

      $ch = ' '
      if ($isGreen) {
        if ($lum -gt 205) { $ch = 'W' }   # light pixel inside a green area = white glyph
        elseif ($lum -lt 120) { $ch = '#' }
        else { $ch = '*' }
      }
      elseif ($lum -lt 110) { $ch = 'L' }
      elseif ($lum -lt 170) { $ch = '+' }
      elseif ($lum -lt 225) { $ch = ':' }
      elseif ($lum -lt 248) { $ch = '.' }
      else { $ch = ' ' }
      [void]$line.Append($ch)
    }
    Write-Output (('{0,5}|{1}' -f ($Y0 + $ry * $Cell), $line.ToString()))
  }
}

# The green chip right of the "Dashboard" title, plus the red dot under it.
ProbeFine -Label 'green chip + red dot' -X0 680 -Y0 100 -W 120 -H 100 -Cell 2

# The big green circle in the sidebar bottom-left, looking for a glyph.
ProbeFine -Label 'sidebar green circle' -X0 20 -Y0 950 -W 110 -H 100 -Cell 2
