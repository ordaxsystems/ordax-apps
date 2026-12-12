$ErrorActionPreference = 'Stop'

$source = $env:ORDAX_CATALOG_SOURCE
$output = $env:ORDAX_CATALOG_OUTPUT
$studio = $env:ORDAX_CATALOG_STUDIO
$jobId = $env:ORDAX_CATALOG_JOB_ID
$quality = if ($env:ORDAX_CATALOG_QUALITY) { $env:ORDAX_CATALOG_QUALITY } else { '82' }
$missionId = $env:ORDAX_MISSION_ID
$manifest = if ($env:ORDAX_CATALOG_MANIFEST) { $env:ORDAX_CATALOG_MANIFEST } else { Join-Path $output 'catalog-manifest.json' }
$checkpoint = if ($env:ORDAX_CATALOG_CHECKPOINT) { $env:ORDAX_CATALOG_CHECKPOINT } else { Join-Path $output '.catalog-checkpoint.json' }

if (-not $source -or -not $output -or -not $studio -or -not $jobId -or -not $missionId) {
  Write-Error 'ORDAX_CATALOG_SOURCE, ORDAX_CATALOG_OUTPUT, ORDAX_CATALOG_STUDIO, ORDAX_CATALOG_JOB_ID and ORDAX_MISSION_ID are required.'
  exit 2
}
if (-not $env:ORDAX_MISSION_SPEC) {
  Write-Error 'ORDAX_MISSION_SPEC is required for a recoverable OrdaX catalog mission.'
  exit 2
}
try {
  $spec = ConvertFrom-Json -InputObject $env:ORDAX_MISSION_SPEC
  if ($spec.schema -ne 'ordax.long-mission/1' -or $spec.steps.Count -ne 1 -or $spec.steps[0].id -ne 'catalog-batch') {
    throw 'Mission spec does not match the catalog-batch contract.'
  }
} catch {
  Write-Error ('Invalid ORDAX_MISSION_SPEC: ' + $_.Exception.Message)
  exit 2
}

$stepId = 'catalog-batch'
$jobKey = $jobId -replace '[^A-Za-z0-9._-]', '_'
Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=process status=running step_id=$stepId summary=catalog_batch_started resume_ref=$checkpoint idempotency_key=$missionId-$jobKey-start"

$pythonArgs = @(
  'scripts/catalog_batch.py', 'process',
  '--source', $source,
  '--output', $output,
  '--studio', $studio,
  '--job-id', $jobId,
  '--quality', $quality,
  '--manifest', $manifest,
  '--checkpoint', $checkpoint
)
if ($env:ORDAX_CATALOG_RESUME -eq 'true') {
  $pythonArgs += '--resume'
}

& python.exe @pythonArgs
$processExit = $LASTEXITCODE
if ($processExit -ne 0) {
  Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=process status=failed step_id=$stepId summary=catalog_batch_failed exit_code=$processExit resume_ref=$checkpoint idempotency_key=$missionId-$jobKey-failed"
  exit $processExit
}

& python.exe scripts/catalog_batch.py verify --manifest $manifest --output $output
if ($LASTEXITCODE -ne 0) {
  Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=verify status=failed step_id=$stepId summary=catalog_manifest_verification_failed resume_ref=$checkpoint idempotency_key=$missionId-$jobKey-verify-failed"
  exit $LASTEXITCODE
}

Write-Output "ORDAX_MISSION_CHECKPOINT step=1 total=1 stage=complete status=completed step_id=$stepId summary=catalog_batch_verified resume_ref=$manifest idempotency_key=$missionId-$jobKey-complete"
exit 0
