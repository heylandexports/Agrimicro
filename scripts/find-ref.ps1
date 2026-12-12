# Locates the reference screenshot the user pointed at.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/find-ref.ps1

$ErrorActionPreference = 'Continue'

$folder = 'C:\Users\haris\OneDrive\Pictures\Screenshots'
$name = 'Screenshot 2026-11-26 224110.png'
$exact = Join-Path $folder $name

Write-Output ("folder exists : " + (Test-Path -LiteralPath $folder))
Write-Output ("exact exists  : " + (Test-Path -LiteralPath $exact))
Write-Output ''

if (Test-Path -LiteralPath $folder) {
  $pngs = Get-ChildItem -LiteralPath $folder -Filter *.png -ErrorAction SilentlyContinue
  Write-Output ("png count in folder : " + @($pngs).Count)
  Write-Output 'first 40 names:'
  @($pngs) | Select-Object -First 40 | ForEach-Object { Write-Output ('  ' + $_.Name) }

  Write-Output ''
  Write-Output 'name contains 224110:'
  @($pngs) | Where-Object { $_.Name -like '*224110*' } | ForEach-Object {
    Write-Output ('  ' + $_.FullName + '  (' + $_.Length + ' bytes)')
  }
} else {
  Write-Output 'folder missing - searching parent for the name'
  $parent = 'C:\Users\haris\OneDrive\Pictures'
  if (Test-Path -LiteralPath $parent) {
    Get-ChildItem -LiteralPath $parent -Filter '*224110*' -Recurse -ErrorAction SilentlyContinue |
      Select-Object -First 10 |
      ForEach-Object { Write-Output ('  ' + $_.FullName) }
  } else {
    Write-Output ("pictures folder missing too: " + $parent)
  }
}
