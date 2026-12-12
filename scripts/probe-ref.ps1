# High-resolution ASCII probe of specific regions of the reference screenshot.
# Used to identify non-text shapes (icons, circles, pills) that OCR cannot read.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/probe-ref.ps1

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

function Probe {
  param([string]$Label, [int]$X0, [int]$Y0, [int]$W, [int]$H, [int]$Cell)

  Write-Output ''
  Write-Output "=== $Label   x=$X0 y=$Y0 ${W}x${H}  cell=${Cell}px"
  $cols = [int][Math]::Floor($W / $Cell)
  $rows = [int][Math]::Floor($H / $Cell)
  $counts = @{}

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
      $key = ('{0:X2}{1:X2}{2:X2}' -f ([int]($r / 16) * 16), ([int]($g / 16) * 16), ([int]($b / 16) * 16))
      if ($counts.ContainsKey($key)) { $counts[$key]++ } else { $counts[$key] = 1 }

      $ch = ' '
      if (($g - $r) -gt 18 -and ($g - $b) -gt 18 -and $g -gt 110) { $ch = 'G' }
      elseif (($r - $g) -gt 45 -and $r -gt 140) { $ch = 'R' }
      elseif ($r -gt 185 -and $g -gt 155 -and ($r - $b) -gt 45) { $ch = 'Y' }
      elseif ($lum -lt 110) { $ch = '#' }
      elseif ($lum -lt 170) { $ch = '+' }
      elseif ($lum -lt 225) { $ch = ':' }
      elseif ($lum -lt 248) { $ch = '.' }
      else { $ch = ' ' }
      [void]$line.Append($ch)
    }
    Write-Output (('{0,5}|{1}' -f ($Y0 + $ry * $Cell), $line.ToString()))
  }

  $top = $counts.GetEnumerator() | Sort-Object -Property Value -Descending | Select-Object -First 6
  Write-Output ('  top colours: ' + (($top | ForEach-Object { '#' + $_.Key }) -join ' '))
}

Probe -Label 'A: right of Dashboard title' -X0 640 -Y0 90 -W 180 -H 100 -Cell 4
Probe -Label 'B: sidebar bottom-left green' -X0 10 -Y0 930 -W 150 -H 130 -Cell 4
Probe -Label 'C: voice assistant bottom-right' -X0 1680 -Y0 860 -W 200 -H 180 -Cell 4
Probe -Label 'D: sidebar points card' -X0 20 -Y0 380 -W 350 -H 170 -Cell 6
Probe -Label 'E: sidebar top (profile + logo)' -X0 10 -Y0 30 -W 370 -H 310 -Cell 6
Probe -Label 'F: header card top-left corner' -X0 380 -Y0 90 -W 200 -H 210 -Cell 5
Probe -Label 'G: product card 1 full' -X0 430 -Y0 430 -W 420 -H 320 -Cell 6
Probe -Label 'H: header stats block' -X0 1200 -Y0 100 -W 400 -H 190 -Cell 5
