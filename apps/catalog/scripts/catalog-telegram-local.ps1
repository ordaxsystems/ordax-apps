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
$workerText = Get-Content -LiteralPath $worker -Raw
if ($workerText -notmatch '(?m)^MAX_ENTRIES\s*=\s*(\d+)\s*$') { throw 'Could not read canonical MAX_ENTRIES from catalog_batch.py' }
$batchLimit = [int]$Matches[1]
$supportedExtensions = @('.png','.jpg','.jpeg','.webp','.bmp','.tif','.tiff')

$processedBatches = 0
$skippedStudios = 0
$totalStudios = $studioDirs.Count
$studioIndex = 0

foreach ($studioDir in $studioDirs) {
  $studioIndex++
  $studioName = $studioDir.Name
  $jobId = Get-StudioJobId $studioName
  $studioOutput = Join-Path $outputRootFull $jobId

  $imageCount = (Get-ChildItem -LiteralPath $studioDir.FullName -File -Recurse -Force -ErrorAction SilentlyContinue |
    Where-Object { $_.Extension.ToLowerInvariant() -in $supportedExtensions } |
    Measure-Object).Count
  if ($imageCount -eq 0) {
    $skippedStudios++
    Write-Output "ORDAX_CATALOG_STUDIO_SKIP name=$studioName reason=no_supported_static_images"
    continue
  }

  $batchSize = if ($imageCount -gt $batchLimit) { $batchLimit } else { $null }
  $batchCount = if ($batchSize) { [int][Math]::Ceiling($imageCount / [double]$batchSize) } else { 1 }
  $batchRecords = New-Object System.Collections.Generic.List[object]

  for ($batchIndex = 0; $batchIndex -lt $batchCount; $batchIndex++) {
    $batchSuffix = if ($batchSize) { "-b{0:D3}" -f ($batchIndex + 1) } else { '' }
    $batchJobId = "$jobId$batchSuffix"
    $batchOutput = if ($batchSize) { Join-Path $studioOutput ("batch-{0:D3}" -f ($batchIndex + 1)) } else { $studioOutput }
    $checkpoint = Join-Path $batchOutput '.catalog-checkpoint.json'
    $manifest = Join-Path $batchOutput 'catalog-manifest.json'

    if (Test-Path -LiteralPath $checkpoint -PathType Leaf) {
      if (-not $Resume) { throw "Checkpoint already exists for '$studioName' batch $($batchIndex + 1). Rerun with -Resume: $checkpoint" }
      $resumeArg = @('--resume')
    } else {
      if (Test-Path -LiteralPath $batchOutput -PathType Container) {
        $existing = Get-ChildItem -LiteralPath $batchOutput -Force -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($existing) { throw "Output exists without a checkpoint; refusing to overwrite '$batchOutput'" }
      }
      $resumeArg = @()
    }

    Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=process status=running step_id=telegram-catalog summary=batch_$batchJobId resume_ref=$checkpoint idempotency_key=$missionId-$batchJobId-start"
    Write-Output "ORDAX_CATALOG_BATCH_START studioIndex=$studioIndex totalStudios=$totalStudios studio=$studioName batch=$($batchIndex + 1)/$batchCount jobId=$batchJobId imageCount=$imageCount"

    $pythonArgs = @(
      $worker,'process',
      '--source',$studioDir.FullName,
      '--output',$batchOutput,
      '--studio',$studioName,
      '--job-id',$batchJobId,
      '--quality',[string]$Quality,
      '--manifest',$manifest,
      '--checkpoint',$checkpoint,
      '--batch-index',[string]$batchIndex
    )
    if ($batchSize) { $pythonArgs += @('--batch-size',[string]$batchSize) }
    $pythonArgs += $resumeArg

    & $python @pythonArgs
    $exitCode = $LASTEXITCODE
    if ($exitCode -ne 0) {
      Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=process status=failed step_id=telegram-catalog summary=batch_failed_$batchJobId exit_code=$exitCode resume_ref=$checkpoint idempotency_key=$missionId-$batchJobId-failed"
      exit $exitCode
    }

    & $python $worker verify --manifest $manifest --output $batchOutput
    if ($LASTEXITCODE -ne 0) {
      Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=verify status=failed step_id=telegram-catalog summary=batch_manifest_verify_failed_$batchJobId resume_ref=$manifest idempotency_key=$missionId-$batchJobId-verify-failed"
      exit $LASTEXITCODE
    }

    $manifestData = Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
    $checkpointData = Get-Content -LiteralPath $checkpoint -Raw | ConvertFrom-Json
    $manifestHash = (Get-FileHash -LiteralPath $manifest -Algorithm SHA256).Hash.ToLowerInvariant()
    $relativeManifest = $manifest.Substring($studioOutput.Length).TrimStart('\')
    $batchRecords.Add([pscustomobject]@{
      jobId = $batchJobId
      batchIndex = $batchIndex
      batchSize = $batchSize
      manifest = $relativeManifest
      manifestSha256 = $manifestHash
      manifestCount = [int]$manifestData.count
      checkpointStatus = [string]$checkpointData.status
      duplicates = @($checkpointData.duplicates.PSObject.Properties).Count
      errors = @($checkpointData.errors.PSObject.Properties).Count
    })
    $processedBatches++
    Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=complete status=completed step_id=telegram-catalog summary=batch_verified_$batchJobId resume_ref=$manifest idempotency_key=$missionId-$batchJobId-complete"
  }

  $studioManifestPath = Join-Path $studioOutput 'catalog-studio-manifest.json'
  $totalManifestCount = 0
  $totalDuplicateCount = 0
  $totalErrorCount = 0
  foreach ($record in $batchRecords) {
    $totalManifestCount += [int]$record.manifestCount
    $totalDuplicateCount += [int]$record.duplicates
    $totalErrorCount += [int]$record.errors
  }
  $batchArray = $batchRecords.ToArray()
  $studioManifest = @{
    schema = 'ordax.catalog-studio-batches/1'
    createdAt = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
    studio = $studioName
    sourceRoot = $studioDir.FullName
    batchCount = $batchArray.Length
    manifestCount = $totalManifestCount
    duplicateCount = $totalDuplicateCount
    errorCount = $totalErrorCount
    batches = $batchArray
  }
  $json = ConvertTo-Json -InputObject $studioManifest -Depth 8
  $temporaryStudioManifest = $studioManifestPath + '.tmp'
  [System.IO.File]::WriteAllText($temporaryStudioManifest,$json,[System.Text.UTF8Encoding]::new($false))
  Move-Item -LiteralPath $temporaryStudioManifest -Destination $studioManifestPath -Force
  Write-Output "ORDAX_CATALOG_STUDIO_VERIFIED name=$studioName batches=$($batchRecords.Count) manifestCount=$($studioManifest.manifestCount) duplicates=$($studioManifest.duplicateCount) errors=$($studioManifest.errorCount)"
}

Write-Output "ORDAX_CATALOG_TELEGRAM_SUMMARY processedBatches=$processedBatches skippedStudios=$skippedStudios failedBatches=0 totalStudios=$totalStudios outputRoot=$outputRootFull"
Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=complete status=completed step_id=telegram-catalog summary=all_local_studios_processed resume_ref=$outputRootFull idempotency_key=$missionId-all-studios-complete"
$mutex.ReleaseMutex()
$mutex.Dispose()
exit 0
