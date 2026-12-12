# Extracts everything machine-readable from a folder of UI screenshots:
#   1. pixel dimensions (desktop vs mobile)
#   2. dominant colours, overall and per horizontal band (tells me sidebar vs content)
#   3. every visible string with its bounding box, via the Windows OCR engine
#
# Output: design-refs/report.txt in the project root, which the assistant reads.
# Usage:  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/extract-refs.ps1

$ErrorActionPreference = 'Stop'

$source = 'C:\Users\haris\OneDrive\Pictures\Screenshots'
$outDir = Join-Path (Get-Location) 'design-refs'
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir | Out-Null }
$report = Join-Path $outDir 'report.txt'
$lines = New-Object System.Collections.Generic.List[string]

# ---------------------------------------------------------------- WinRT plumbing
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName System.Drawing

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and
  $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  $netTask.Result
}

[Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null
[Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime] | Out-Null

$engine = $null
foreach ($tag in @('en-US', 'en-GB', 'en')) {
  try {
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($tag))
    if ($engine) { break }
  } catch { }
}
if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if (-not $engine) {
  $available = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages
  if ($available -and $available.Count -gt 0) {
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($available[0])
  }
}

$lines.Add('# AgriGrow reference extraction')
$lines.Add('')
$lines.Add("source: $source")
if ($engine) {
  $lines.Add("ocr engine: ready")
} else {
  $lines.Add('ocr engine: UNAVAILABLE (no recognizer language installed) - text will be missing')
}
$lines.Add('')

# ---------------------------------------------------------------- colour sampling
function Get-Palette {
  param([System.Drawing.Bitmap]$Bitmap, [int]$X0, [int]$X1, [int]$Y0, [int]$Y1, [int]$Top)

  $counts = @{}
  $total = 0
  $stepX = [Math]::Max(1, [int](($X1 - $X0) / 220))
  $stepY = [Math]::Max(1, [int](($Y1 - $Y0) / 220))

  for ($y = $Y0; $y -lt $Y1; $y += $stepY) {
    for ($x = $X0; $x -lt $X1; $x += $stepX) {
      $c = $Bitmap.GetPixel($x, $y)
      # quantise to 16-level steps so anti-aliasing does not fragment the histogram
      $r = [int]([Math]::Round($c.R / 16) * 16); if ($r -gt 255) { $r = 255 }
      $g = [int]([Math]::Round($c.G / 16) * 16); if ($g -gt 255) { $g = 255 }
      $b = [int]([Math]::Round($c.B / 16) * 16); if ($b -gt 255) { $b = 255 }
      $key = '{0:X2}{1:X2}{2:X2}' -f $r, $g, $b
      if ($counts.ContainsKey($key)) { $counts[$key]++ } else { $counts[$key] = 1 }
      $total++
    }
  }

  if ($total -eq 0) { return '' }
  $topItems = $counts.GetEnumerator() | Sort-Object -Property Value -Descending | Select-Object -First $Top
  return (($topItems | ForEach-Object {
    '#{0} {1}%' -f $_.Key, [Math]::Round(($_.Value / $total) * 100)
  }) -join '  ')
}

# ---------------------------------------------------------------- main loop
$files = Get-ChildItem -LiteralPath $source -Filter *.png | Sort-Object Name
$lines.Add("images: $($files.Count)")
$lines.Add('')

$index = 0
foreach ($file in $files) {
  $index++
  $lines.Add('================================================================')
  $lines.Add("IMAGE $index : $($file.Name)")
  $lines.Add('')

  $bitmap = $null
  try {
    $bitmap = [System.Drawing.Bitmap]::FromFile($file.FullName)
  } catch {
    $lines.Add("  could not open bitmap: $($_.Exception.Message)")
    $lines.Add('')
    continue
  }

  $w = $bitmap.Width
  $h = $bitmap.Height
  $device = if ($w -lt 700) { 'MOBILE' } elseif ($w -lt 1100) { 'TABLET' } else { 'DESKTOP' }
  $lines.Add("  size: ${w}x${h}  ($device)")

  # Overall palette, then thirds horizontally (left rail / centre / right rail)
  $lines.Add("  palette overall : $(Get-Palette -Bitmap $bitmap -X0 0 -X1 $w -Y0 0 -Y1 $h -Top 8)")
  $third = [int]($w / 3)
  $lines.Add("  palette left    : $(Get-Palette -Bitmap $bitmap -X0 0 -X1 $third -Y0 0 -Y1 $h -Top 4)")
  $lines.Add("  palette centre  : $(Get-Palette -Bitmap $bitmap -X0 $third -X1 (2 * $third) -Y0 0 -Y1 $h -Top 4)")
  $lines.Add("  palette right   : $(Get-Palette -Bitmap $bitmap -X0 (2 * $third) -X1 $w -Y0 0 -Y1 $h -Top 4)")

  # Top strip usually holds the page header / hero
  $strip = [int]($h * 0.16)
  $lines.Add("  palette top 16% : $(Get-Palette -Bitmap $bitmap -X0 0 -X1 $w -Y0 0 -Y1 $strip -Top 4)")
  $lines.Add('')

  $bitmap.Dispose()

  # ------------------------------------------------------------- OCR
  if (-not $engine) { $lines.Add('  ocr: skipped (no engine)'); $lines.Add(''); continue }

  try {
    $storageFile = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($file.FullName)) ([Windows.Storage.StorageFile])
    $stream = Await ($storageFile.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $softwareBitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Await ($engine.RecognizeAsync($softwareBitmap)) ([Windows.Media.Ocr.OcrResult])

    $entries = New-Object System.Collections.Generic.List[object]
    foreach ($line in $result.Lines) {
      $text = $line.Text.Trim()
      if (-not $text) { continue }
      $words = $line.Words
      $x = [int]$words[0].BoundingRect.X
      $y = [int]$words[0].BoundingRect.Y
      $hgt = [int]$words[0].BoundingRect.Height
      $last = $words[$words.Count - 1].BoundingRect
      $width = [int](($last.X + $last.Width) - $x)
      $entries.Add([pscustomobject]@{ X = $x; Y = $y; W = $width; H = $hgt; Text = $text })
    }

    $ordered = $entries | Sort-Object -Property Y, X
    $lines.Add("  ocr lines: $($ordered.Count)")
    $shown = 0
    foreach ($entry in $ordered) {
      if ($shown -ge 220) { $lines.Add('    … truncated'); break }
      # font size estimate from the box height
      $pt = [Math]::Round($entry.H * 0.75)
      $lines.Add(('    x={0,4} y={1,4} w={2,4} h={3,3} ~{4}px  {5}' -f $entry.X, $entry.Y, $entry.W, $entry.H, $pt, $entry.Text))
      $shown++
    }
  } catch {
    $lines.Add("  ocr failed: $($_.Exception.Message)")
  }

  $lines.Add('')
}

$lines.Add('================================================================')
$lines.Add('END OF REPORT')

Set-Content -LiteralPath $report -Value $lines -Encoding UTF8
Write-Output "wrote $report ($($lines.Count) lines)"
