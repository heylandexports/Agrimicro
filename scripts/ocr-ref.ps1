# OCR for ONE reference screenshot, with working word bounding boxes.
#
# The original scripts/extract-refs.ps1 throws "Cannot convert the System.Object[]
# value of type 'System.Object[]' to type 'System.Int32'" for every image: the
# WinRT IVectorView returned by OcrLine.Words does not index the way PowerShell
# assumes, so $words[0] comes back as the whole array. This script copies the
# words into a real array first, and also OCRs the sidebar and main column as
# separate upscaled crops (small UI text recognises far better at 2x).
#
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/ocr-ref.ps1
# Output: design-refs/224110-ocr.txt

$ErrorActionPreference = 'Stop'

$path = 'C:\Users\haris\OneDrive\Pictures\Screenshots\Screenshot 2026-11-26 224110.png'
$outFile = Join-Path (Get-Location) 'design-refs\224110-ocr.txt'
$tmpDir = Join-Path $env:TEMP 'agrigrow-ocr'
if (-not (Test-Path $tmpDir)) { New-Item -ItemType Directory -Path $tmpDir | Out-Null }

$out = New-Object System.Collections.Generic.List[string]

# ------------------------------------------------------------- WinRT plumbing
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
if (-not $engine) { throw 'No OCR engine available on this machine.' }

$out.Add('# OCR: Screenshot 2026-11-26 224110.png')
$out.Add('# columns: x y w h ~fontpx  text     (coordinates are ORIGINAL image pixels)')
$out.Add('')

function Ocr-Crop {
  param(
    [string]$Label,
    [int]$X0, [int]$Y0, [int]$W, [int]$H,
    [double]$Scale
  )

  $out.Add("=== REGION $Label  origin=($X0,$Y0) size=${W}x${H} scale=${Scale}x")

  $src = [System.Drawing.Bitmap]::FromFile($path)
  $cropW = [int]($W * $Scale)
  $cropH = [int]($H * $Scale)
  $dst = New-Object System.Drawing.Bitmap $cropW, $cropH
  $g = [System.Drawing.Graphics]::FromImage($dst)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($src, (New-Object System.Drawing.Rectangle 0, 0, $cropW, $cropH),
    (New-Object System.Drawing.Rectangle $X0, $Y0, $W, $H),
    [System.Drawing.GraphicsUnit]::Pixel)
  $g.Dispose()
  $src.Dispose()

  $cropPath = Join-Path $tmpDir ("crop-$Label-$([Guid]::NewGuid().ToString('N')).png")
  $dst.Save($cropPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $dst.Dispose()

  try {
    $storageFile = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($cropPath)) ([Windows.Storage.StorageFile])
    $stream = Await ($storageFile.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $softwareBitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Await ($engine.RecognizeAsync($softwareBitmap)) ([Windows.Media.Ocr.OcrResult])

    $entries = New-Object System.Collections.Generic.List[object]
    foreach ($line in $result.Lines) {
      $text = $line.Text.Trim()
      if (-not $text) { continue }

      # Copy the WinRT word collection into a real array FIRST — indexing the
      # IVectorView directly is what broke the original script.
      $words = New-Object System.Collections.Generic.List[object]
      foreach ($wd in $line.Words) { $words.Add($wd) }
      if ($words.Count -eq 0) { continue }

      $first = $words[0]
      $last = $words[$words.Count - 1]
      $maxH = 0
      foreach ($wd in $words) {
        $hh = [double]$wd.BoundingRect.Height
        if ($hh -gt $maxH) { $maxH = $hh }
      }

      $fx = [double]$first.BoundingRect.X / $Scale + $X0
      $fy = [double]$first.BoundingRect.Y / $Scale + $Y0
      $lx = [double]$last.BoundingRect.X + [double]$last.BoundingRect.Width
      $width = ($lx / $Scale + $X0) - $fx
      $height = $maxH / $Scale

      $entries.Add([pscustomobject]@{
        X = [int][Math]::Round($fx); Y = [int][Math]::Round($fy)
        W = [int][Math]::Round($width); H = [int][Math]::Round($height)
        Text = $text
      })
    }

    foreach ($e in ($entries | Sort-Object -Property Y, X)) {
      $out.Add(('x={0,4} y={1,4} w={2,4} h={3,3} ~{4,3}px  {5}' -f $e.X, $e.Y, $e.W, $e.H, [int]($e.H * 0.75), $e.Text))
    }
  } catch {
    $out.Add("  ocr error: $($_.Exception.Message)")
  } finally {
    Remove-Item -LiteralPath $cropPath -ErrorAction SilentlyContinue
  }

  $out.Add('')
}

# Whole page, then the two columns separately at higher scale.
Ocr-Crop -Label 'full' -X0 0 -Y0 0 -W 1918 -H 1075 -Scale 1.0
Ocr-Crop -Label 'sidebar' -X0 0 -Y0 0 -W 400 -H 1075 -Scale 2.0
Ocr-Crop -Label 'main' -X0 400 -Y0 0 -W 1518 -H 1075 -Scale 1.6

Set-Content -LiteralPath $outFile -Value $out -Encoding UTF8
Write-Output "wrote $outFile ($($out.Count) lines)"
