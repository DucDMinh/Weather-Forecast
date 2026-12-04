#requires -Version 5.1
# CR-014 task 03 evidence: measures WCAG contrast of the onWeather.* / text.* roles over the four
# bundled backdrop photos after the per-theme scrim (and glass.background for glass cards).
# Token values are parsed from apps/mobile/src/theme/tokens.ts so this report cannot drift from the
# shipped tokens. Printed table: min ratio for 4 variants x 2 themes x 5 regions.
# Thresholds: 4.5 normal text, 3.0 large text / icons. Exit 1 when any role falls below its threshold.
#
# Usage: powershell -ExecutionPolicy Bypass -File scripts/measure-backdrop-contrast.ps1
#        powershell -ExecutionPolicy Bypass -File scripts/measure-backdrop-contrast.ps1 -VerbosePixels

param(
  # Also print one row per role (otherwise only failing roles are listed under the region table).
  [switch]$VerbosePixels
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$repoRoot = Split-Path -Parent $PSScriptRoot
$tokensPath = Join-Path $repoRoot 'apps/mobile/src/theme/tokens.ts'
$backdropDir = Join-Path $repoRoot 'apps/mobile/assets/backdrops'
$variants = @('sun', 'rain', 'overcast', 'night')
$schemes = @('dark', 'light')

if (-not (Test-Path -LiteralPath $tokensPath)) { throw "tokens.ts not found: $tokensPath" }

# ------------------------------------------------------------------ token parsing

$tokensText = [System.IO.File]::ReadAllText($tokensPath, [System.Text.Encoding]::UTF8)

function Get-ObjectBlock([string]$text, [string]$pattern) {
  $match = [regex]::Match($text, $pattern, [System.Text.RegularExpressions.RegexOptions]::Singleline)
  if (-not $match.Success) { throw "Cannot parse tokens.ts with pattern: $pattern" }
  return $match.Groups[1].Value
}

function Get-Rgba([string]$value) {
  $match = [regex]::Match($value, 'rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)')
  if (-not $match.Success) { throw "Unsupported rgba value: $value" }
  return @{
    R = [int]$match.Groups[1].Value
    G = [int]$match.Groups[2].Value
    B = [int]$match.Groups[3].Value
    A = [double]::Parse($match.Groups[4].Value, [System.Globalization.CultureInfo]::InvariantCulture)
  }
}

function Get-RgbFromHex([string]$value) {
  $match = [regex]::Match($value, '^#([0-9a-fA-F]{6})$')
  if (-not $match.Success) { throw "Unsupported hex colour: $value" }
  $hex = $match.Groups[1].Value
  return @{
    R = [Convert]::ToInt32($hex.Substring(0, 2), 16)
    G = [Convert]::ToInt32($hex.Substring(2, 2), 16)
    B = [Convert]::ToInt32($hex.Substring(4, 2), 16)
  }
}

function Get-ScrimSet([string]$scheme) {
  $block = Get-ObjectBlock $tokensText "const ${scheme}Scrims: BackdropScrimSet = \{([\s\S]*?)\n\};"
  $set = @{}
  foreach ($variant in $variants) {
    $match = [regex]::Match($block, "(?m)^\s*${variant}:\s*\{\s*top:\s*'([^']+)',\s*bottom:\s*'([^']+)'\s*\}")
    if (-not $match.Success) { throw "Cannot parse ${scheme}Scrims.$variant" }
    $set[$variant] = @{ top = (Get-Rgba $match.Groups[1].Value); bottom = (Get-Rgba $match.Groups[2].Value) }
  }
  return $set
}

function Get-GlassBackground([string]$scheme) {
  $block = Get-ObjectBlock $tokensText "const ${scheme}Glass: GlassTokens = \{([\s\S]*?)\n\};"
  $match = [regex]::Match($block, "background:\s*'(rgba\([^']+\))'")
  if (-not $match.Success) { throw "Cannot parse ${scheme}Glass.background" }
  return Get-Rgba $match.Groups[1].Value
}

function Get-RoleMap([string]$scheme) {
  $block = Get-ObjectBlock $tokensText "const ${scheme}Colors: ColorRoles = \{([\s\S]*?)\n\};"
  $map = @{}
  foreach ($roleName in @('onWeather', 'text')) {
    $roleBlock = Get-ObjectBlock $block "(?m)^  ${roleName}: \{(.*?)\r?\n  \},?"
    $role = @{}
    foreach ($match in [regex]::Matches($roleBlock, "(?m)^\s+(\w+):\s*'(#[0-9a-fA-F]{6})'")) {
      $role[$match.Groups[1].Value] = $match.Groups[2].Value
    }
    if ($role.Count -eq 0) { throw "Cannot parse ${scheme}Colors.$roleName" }
    $map[$roleName] = $role
  }
  # accent is a one-line object: `accent: { sky: '#...', skyPressed: '#...', violet: '#...' },`
  $accentBlock = Get-ObjectBlock $block "(?m)^  accent: \{([^\}]*)\}"
  $accent = @{}
  foreach ($match in [regex]::Matches($accentBlock, "(\w+):\s*'(#[0-9a-fA-F]{6})'")) {
    $accent[$match.Groups[1].Value] = $match.Groups[2].Value
  }
  if ($accent.Count -eq 0) { throw "Cannot parse ${scheme}Colors.accent" }
  $map['accent'] = $accent
  return $map
}

$scrims = @{ dark = (Get-ScrimSet 'dark'); light = (Get-ScrimSet 'light') }
$glassBackgrounds = @{ dark = (Get-GlassBackground 'dark'); light = (Get-GlassBackground 'light') }
$roleMaps = @{ dark = (Get-RoleMap 'dark'); light = (Get-RoleMap 'light') }

function Resolve-RoleColor([string]$scheme, [string]$roleName) {
  $parts = $roleName.Split('.')
  $color = $roleMaps[$scheme][$parts[0]][$parts[1]]
  if (-not $color) { throw "Missing role ${scheme}.${roleName} in tokens.ts" }
  return $color
}

# ------------------------------------------------------------------ WCAG helpers

# sRGB -> linear lookup (0-255), so the pixel loop avoids Pow() per channel.
$linear = New-Object double[] 256
for ($i = 0; $i -lt 256; $i++) {
  $c = $i / 255.0
  if ($c -le 0.03928) { $linear[$i] = $c / 12.92 } else { $linear[$i] = [Math]::Pow(($c + 0.055) / 1.055, 2.4) }
}
function Get-Luminance([int]$r, [int]$g, [int]$b) {
  return 0.2126 * $linear[$r] + 0.7152 * $linear[$g] + 0.0722 * $linear[$b]
}
function Get-Contrast([double]$l1, [double]$l2) {
  $hi = [Math]::Max($l1, $l2)
  $lo = [Math]::Min($l1, $l2)
  return ($hi + 0.05) / ($lo + 0.05)
}

# ------------------------------------------------------------------ image sampling

function Get-ImageData([string]$path) {
  $bitmap = [System.Drawing.Bitmap]::FromFile($path)
  try {
    $width = $bitmap.Width
    $height = $bitmap.Height
    $rect = New-Object System.Drawing.Rectangle 0, 0, $width, $height
    $lock = $bitmap.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
      $stride = [Math]::Abs($lock.Stride)
      $bytes = New-Object byte[] ($stride * $height)
      [System.Runtime.InteropServices.Marshal]::Copy($lock.Scan0, $bytes, 0, $bytes.Length)
      return [pscustomobject]@{
        Bytes = $bytes
        Width = $width
        Height = $height
        Stride = $stride
        BottomUp = ($lock.Stride -lt 0)
      }
    } finally { $bitmap.UnlockBits($lock) }
  } finally { $bitmap.Dispose() }
}

# One pass per region: composite each sampled pixel (photo -> scrim gradient -> optional glass) and
# bin the luminance. Per-role worst contrast is then evaluated over the occupied bins only.
function Get-RegionHistogram([object]$image, [double]$topFraction, [double]$bottomFraction, [object]$scrim, [object]$glass) {
  $binCount = 1024
  $histogram = New-Object int[] $binCount
  $binY = New-Object double[] $binCount
  for ($i = 0; $i -lt $binCount; $i++) { $binY[$i] = -1.0 }
  $yStart = [int]($topFraction * ($image.Height - 1))
  $yEnd = [int]($bottomFraction * ($image.Height - 1))
  $scrimAlphaDelta = $scrim.bottom.A - $scrim.top.A
  $glassAlpha = 0.0
  $glassR = 0; $glassG = 0; $glassB = 0
  if ($null -ne $glass) { $glassAlpha = $glass.A; $glassR = $glass.R; $glassG = $glass.G; $glassB = $glass.B }

  for ($y = $yStart; $y -le $yEnd; $y += 4) {
    $fy = $y / ($image.Height - 1)
    $alpha = $scrim.top.A + $scrimAlphaDelta * $fy
    $inverse = 1.0 - $alpha
    $row = if ($image.BottomUp) { $image.Height - 1 - $y } else { $y }
    $rowOffset = $row * $image.Stride
    for ($x = 0; $x -lt $image.Width; $x += 10) {
      $offset = $rowOffset + $x * 4
      $r = $image.Bytes[$offset + 2] * $inverse + $scrim.top.R * $alpha
      $g = $image.Bytes[$offset + 1] * $inverse + $scrim.top.G * $alpha
      $b = $image.Bytes[$offset] * $inverse + $scrim.top.B * $alpha
      if ($glassAlpha -gt 0) {
        $r = $r * (1.0 - $glassAlpha) + $glassR * $glassAlpha
        $g = $g * (1.0 - $glassAlpha) + $glassG * $glassAlpha
        $b = $b * (1.0 - $glassAlpha) + $glassB * $glassAlpha
      }
      $luminance = Get-Luminance ([int][Math]::Round($r)) ([int][Math]::Round($g)) ([int][Math]::Round($b))
      $bin = [int][Math]::Round($luminance * ($binCount - 1))
      if ($histogram[$bin] -eq 0) { $binY[$bin] = $fy }
      $histogram[$bin]++
    }
  }
  return [pscustomobject]@{ Histogram = $histogram; BinY = $binY; BinCount = $binCount }
}

function Get-MinContrastForRole([object]$region, [string]$scheme, [string]$roleName) {
  $rgb = Get-RgbFromHex (Resolve-RoleColor $scheme $roleName)
  $textLuminance = Get-Luminance $rgb.R $rgb.G $rgb.B
  $minRatio = [double]::MaxValue
  $worstY = -1.0
  $binCount = $region.BinCount
  for ($bin = 0; $bin -lt $binCount; $bin++) {
    if ($region.Histogram[$bin] -eq 0) { continue }
    $ratio = Get-Contrast $textLuminance ($bin / ($binCount - 1))
    if ($ratio -lt $minRatio) { $minRatio = $ratio; $worstY = $region.BinY[$bin] }
  }
  return [pscustomobject]@{ Ratio = $minRatio; WorstY = $worstY }
}

# ------------------------------------------------------------------ regions

$regions = @(
  @{ Name = 'header'; Top = 0.05; Bottom = 0.11; Glass = $false; Roles = @(
      @{ Name = 'onWeather.primary'; Threshold = 4.5 },
      @{ Name = 'onWeather.secondary'; Threshold = 4.5 },
      @{ Name = 'onWeather.link'; Threshold = 3.0 },
      @{ Name = 'onWeather.icon'; Threshold = 3.0 }) },
  @{ Name = 'hero'; Top = 0.20; Bottom = 0.40; Glass = $false; Roles = @(
      @{ Name = 'onWeather.primary'; Threshold = 3.0 },
      @{ Name = 'onWeather.secondary'; Threshold = 4.5 }) },
  @{ Name = 'section'; Top = 0.50; Bottom = 0.60; Glass = $false; Roles = @(
      @{ Name = 'onWeather.primary'; Threshold = 3.0 },
      @{ Name = 'onWeather.link'; Threshold = 4.5 }) },
  @{ Name = 'card'; Top = 0.30; Bottom = 0.82; Glass = $true; Roles = @(
      @{ Name = 'text.primary'; Threshold = 4.5 },
      @{ Name = 'text.secondary'; Threshold = 4.5 },
      @{ Name = 'text.secondaryStrong'; Threshold = 4.5 },
      @{ Name = 'accent.sky'; Threshold = 4.5 }) },
  # S8/S9 tab strip sits directly below the header (design-spec 4.24), on the scrim (no glass).
  @{ Name = 'tab'; Top = 0.09; Bottom = 0.15; Glass = $false; Roles = @(
      @{ Name = 'onWeather.tabSelected'; Threshold = 4.5 },
      @{ Name = 'onWeather.tabIdle'; Threshold = 4.5 },
      # Only the dark hourly tab uses accent.sky as its selected label (Tabs.selectedTextColor).
      @{ Name = 'accent.sky'; Threshold = 4.5; Schemes = @('dark') }) }
)

# ------------------------------------------------------------------ measure

Write-Output 'Backdrop contrast over bundled photos (WCAG 2.x), scrim + glass parsed from tokens.ts'
Write-Output ''
Write-Output 'Scrims:'
foreach ($scheme in $schemes) {
  foreach ($variant in $variants) {
    $scrim = $scrims[$scheme][$variant]
    Write-Output ("  {0,-4} {1,-8} top={2:0.00} bottom={3:0.00}" -f $scheme, $variant, $scrim.top.A, $scrim.bottom.A)
  }
}
Write-Output 'Glass background:'
foreach ($scheme in $schemes) {
  $glass = $glassBackgrounds[$scheme]
  Write-Output ("  {0,-5} rgba({1},{2},{3},{4:0.00})" -f $scheme, $glass.R, $glass.G, $glass.B, $glass.A)
}
Write-Output ''

$results = @{}
$failures = New-Object System.Collections.ArrayList

foreach ($variant in $variants) {
  $imagePath = Join-Path $backdropDir "$variant.jpg"
  if (-not (Test-Path -LiteralPath $imagePath)) { throw "Missing backdrop image: $imagePath" }
  $image = Get-ImageData $imagePath
  foreach ($scheme in $schemes) {
    $regionResults = @{}
    foreach ($region in $regions) {
      $glass = if ($region.Glass) { $glassBackgrounds[$scheme] } else { $null }
      $histogram = Get-RegionHistogram $image $region.Top $region.Bottom $scrims[$scheme][$variant] $glass
      $roleResults = @{}
      $regionMin = [double]::MaxValue
      $regionFailed = $false
      foreach ($role in $region.Roles) {
        if ($role.Schemes -and ($role.Schemes -notcontains $scheme)) { continue }
        $measured = Get-MinContrastForRole $histogram $scheme $role.Name
        $status = if ($measured.Ratio -ge $role.Threshold) { 'PASS' } else { 'FAIL' }
        if ($measured.Ratio -lt $role.Threshold) { $regionFailed = $true }
        if ($measured.Ratio -lt $regionMin) { $regionMin = $measured.Ratio }
        $roleResults[$role.Name] = [pscustomobject]@{
          Ratio = $measured.Ratio; Threshold = $role.Threshold; Status = $status; WorstY = $measured.WorstY
        }
        if ($status -eq 'FAIL') {
          [void]$failures.Add([pscustomobject]@{
            Variant = $variant; Theme = $scheme; Region = $region.Name; Role = $role.Name
            Ratio = $measured.Ratio; Threshold = $role.Threshold; WorstY = $measured.WorstY
          })
        }
        if ($VerbosePixels) {
          Write-Output ("  {0,-8} {1,-5} {2,-7} {3,-24} {4,6:0.00} (need {5:0.0}, worst y={6:P0}) {7}" -f `
            $variant, $scheme, $region.Name, $role.Name, $measured.Ratio, $role.Threshold, $measured.WorstY, $status)
        }
      }
      $regionResults[$region.Name] = [pscustomobject]@{
        Min = $regionMin; Failed = $regionFailed; Roles = $roleResults
      }
    }
    $results["$variant/$scheme"] = $regionResults
  }
}

# ------------------------------------------------------------------ report

Write-Output 'Region minima (min WCAG ratio across the region roles; * = a role is below its threshold)'
$header = '{0,-9} {1,-6} {2,8} {3,8} {4,8} {5,8} {6,8}' -f 'Variant', 'Theme', 'Header', 'Hero', 'Section', 'Card', 'Tab'
Write-Output $header
foreach ($variant in $variants) {
  foreach ($scheme in $schemes) {
    $cells = @()
    foreach ($region in $regions) {
      $cell = $results["$variant/$scheme"][$region.Name]
      $mark = if ($cell.Failed) { '*' } else { ' ' }
      $cells += ("{0:0.00}{1}" -f $cell.Min, $mark)
    }
    Write-Output ('{0,-9} {1,-6} {2,8} {3,8} {4,8} {5,8} {6,8}' -f $variant, $scheme, $cells[0], $cells[1], $cells[2], $cells[3], $cells[4])
  }
}
Write-Output ''

if ($failures.Count -gt 0) {
  Write-Output "FAIL - $($failures.Count) role(s) below threshold:"
  foreach ($failure in $failures) {
    Write-Output ("  {0}/{1} {2,-7} {3,-24} {4,6:0.00} < {5:0.0} (brightest/darkest pixel at y={6:P0})" -f `
      $failure.Variant, $failure.Theme, $failure.Region, $failure.Role, $failure.Ratio, $failure.Threshold, $failure.WorstY)
  }
  Write-Output ''
  Write-Output 'Fail closed: raise that variant scrim alpha in apps/mobile/src/theme/tokens.ts and rerun.'
  exit 1
}

Write-Output 'PASS - every measured role meets its WCAG threshold on all four photos in both themes.'
exit 0
