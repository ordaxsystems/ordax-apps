param(
  [string]$Studio,
  [switch]$Resume,
  [int]$Quality = 82,
  [string]$SourceRoot = $(if ($env:ORDAX_CATALOG_SOURCE) { $env:ORDAX_CATALOG_SOURCE } else { "$env:USERPROFILE\Downloads\telegram-2370335738-images" }),
  [string]$OutputRoot = $(if ($env:ORDAX_CATALOG_OUTPUT) { $env:ORDAX_CATALOG_OUTPUT } else { "$env:USERPROFILE\Documents\TONART-Telegram-Import\espelho-telegram\curadoria-local\ordax-catalog" })
)

$ErrorActionPreference = 'Stop'
if ($Quality -lt 50 -or $Quality -gt 100) { throw 'Quality must be between 50 and 100.' }
$missionId = $env:ORDAX_MISSION_ID
if (-not $missionId) { $missionId = 'ordax-catalog-telegram-local-v1'; $env:ORDAX_MISSION_ID = $missionId }

$sourceRootFull = [System.IO.Path]::GetFullPath($SourceRoot).TrimEnd('\')
$outputRootFull = [System.IO.Path]::GetFullPath($OutputRoot).TrimEnd('\')
if (-not (Test-Path -LiteralPath $sourceRootFull -PathType Container)) { throw "Telegram source root does not exist: $sourceRootFull" }
if ($outputRootFull.StartsWith($sourceRootFull + '\',[System.StringComparison]::OrdinalIgnoreCase) -or $outputRootFull -eq $sourceRootFull) {
  throw 'Catalog output must be outside the immutable Telegram source root.'
}
if (-not (Test-Path -LiteralPath $outputRootFull -PathType Container)) {
  New-Item -ItemType Directory -Path $outputRootFull -Force | Out-Null
}
$mutex = New-Object System.Threading.Mutex($false, 'Local\OrdaXCatalogTelegramImport')
if (-not $mutex.WaitOne(0)) { $mutex.Dispose(); throw 'OrdaX Catalog Telegram import is already running; do not start a second writer.' }

function Get-StudioJobId([string]$Name) {
  $normalized = $Name.Normalize([System.Text.NormalizationForm]::FormD) -replace '\p{Mn}',''
  $slug = ($normalized.ToLowerInvariant() -replace '[^a-z0-9]+','-').Trim('-')
  if (-not $slug) { $slug = 'studio' }
  if ($slug.Length -gt 48) { $slug = $slug.Substring(0,48).Trim('-') }
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try { $hash = ([System.BitConverter]::ToString($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($Name))).Replace('-','')).Substring(0,8).ToLowerInvariant() }
  finally { $sha.Dispose() }
  return "telegram-$slug-$hash"
}

$studioDirs = if ($Studio) {
  $candidate = [System.IO.Path]::GetFullPath((Join-Path $sourceRootFull $Studio)).TrimEnd('\')
  if (-not $candidate.StartsWith($sourceRootFull + '\',[System.StringComparison]::OrdinalIgnoreCase) -or $candidate.Substring($sourceRootFull.Length + 1).Contains('\')) { throw 'Studio must be a direct child of the Telegram source root.' }
  if (-not (Test-Path -LiteralPath $candidate -PathType Container)) { throw "Studio folder not found: $candidate" }
  @(Get-Item -LiteralPath $candidate)
} else {
  @(Get-ChildItem -LiteralPath $sourceRootFull -Directory -Force | Where-Object { -not $_.Name.StartsWith('.') } | Sort-Object Name)
}
if ($studioDirs.Count -eq 0) { throw "No studio folders found in $sourceRootFull" }

$python = (Get-Command python.exe -ErrorAction Stop).Source
$worker = Join-Path $PSScriptRoot 'catalog_batch.py'
if (-not (Test-Path -LiteralPath $worker -PathType Leaf)) { throw "Canonical OrdaX Catalog worker missing: $worker" }

$processed = 0
$skipped = 0
$failed = 0
$totalStudios = $studioDirs.Count
$index = 0

foreach ($studioDir in $studioDirs) {
  $index++
  $studioName = $studioDir.Name
  $jobId = Get-StudioJobId $studioName
  $studioOutput = Join-Path $outputRootFull $jobId
  $checkpoint = Join-Path $studioOutput '.catalog-checkpoint.json'
  $manifest = Join-Path $studioOutput 'catalog-manifest.json'

  $firstImage = Get-ChildItem -LiteralPath $studioDir.FullName -File -Recurse -ErrorAction SilentlyContinue |
    Where-Object { $_.Extension.ToLowerInvariant() -in @('.png','.jpg','.jpeg','.webp','.bmp','.tif','.tiff') } |
    Select-Object -First 1
  if (-not $firstImage) {
    $skipped++
    Write-Output "ORDAX_CATALOG_STUDIO_SKIP name=$studioName reason=no_supported_images"
    continue
  }

  if (Test-Path -LiteralPath $checkpoint -PathType Leaf) {
    if (-not $Resume) { throw "Checkpoint already exists for '$studioName'. Rerun with -Resume to safely continue: $checkpoint" }
    $resumeArg = @('--resume')
  } else {
    if ($Resume) { Write-Output "ORDAX_CATALOG_RESUME_NEW_STUDIO name=$studioName" }
    if (Test-Path -LiteralPath $studioOutput -PathType Container) {
      $existing = Get-ChildItem -LiteralPath $studioOutput -Force -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($existing) { throw "Output exists without a checkpoint; refusing to overwrite studio '$studioName': $studioOutput" }
    }
    $resumeArg = @()
  }

  $indexForLog = $index
  Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=process status=running step_id=telegram-catalog summary=studio_$jobId resume_ref=$checkpoint idempotency_key=$missionId-$jobId-start"
  Write-Output "ORDAX_CATALOG_STUDIO_START index=$indexForLog total=$totalStudios name=$studioName jobId=$jobId"

  $args = @(
    $worker,'process',
    '--source',$studioDir.FullName,
    '--output',$studioOutput,
    '--studio',$studioName,
    '--job-id',$jobId,
    '--quality',[string]$Quality,
    '--manifest',$manifest,
    '--checkpoint',$checkpoint
  ) + $resumeArg

  & $python @args
  $exitCode = $LASTEXITCODE
  if ($exitCode -ne 0) {
    $failed++
    Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=process status=failed step_id=telegram-catalog summary=studio_failed_$jobId exit_code=$exitCode resume_ref=$checkpoint idempotency_key=$missionId-$jobId-failed"
    exit $exitCode
  }

  & $python $worker verify --manifest $manifest --output $studioOutput
  if ($LASTEXITCODE -ne 0) {
    $failed++
    Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=verify status=failed step_id=telegram-catalog summary=studio_manifest_verify_failed_$jobId resume_ref=$manifest idempotency_key=$missionId-$jobId-verify-failed"
    exit $LASTEXITCODE
  }

  $processed++
  Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=complete status=completed step_id=telegram-catalog summary=studio_verified_$jobId resume_ref=$manifest idempotency_key=$missionId-$jobId-complete"
}

Write-Output "ORDAX_CATALOG_TELEGRAM_SUMMARY processed=$processed skipped=$skipped failed=$failed totalStudios=$totalStudios outputRoot=$outputRootFull"
if ($failed -gt 0) { exit 2 }
Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=complete status=completed step_id=telegram-catalog summary=all_local_studios_processed resume_ref=$outputRootFull idempotency_key=$missionId-all-studios-complete"
$mutex.ReleaseMutex()
$mutex.Dispose()
exit 0
