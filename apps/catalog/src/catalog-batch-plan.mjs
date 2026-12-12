const JOB_ID_PATTERN = /^[A-Za-z0-9._-]{1,80}$/;

export function normalizeBatchPath(value) {
  if (typeof value !== "string") throw new TypeError("Path must be a string");
  const path = value.trim().replaceAll("/", "\\");
  if (!path) throw new TypeError("Source and output paths are required");
  if (path.length === 3 && /^[A-Za-z]:/.test(path) && path[2] === "\\") return path;
  return path.replace(/\\+$/, "");
}

function isAbsoluteBatchPath(path) {
  const drivePath = path.length >= 3 && /^[A-Za-z]:/.test(path) && path[2] === "\\";
  const uncPath = path.startsWith("\\\\") && path.split("\\").filter(Boolean).length >= 2;
  return drivePath || uncPath;
}

function joinWindowsPath(parent, name) {
  return parent + (parent.endsWith("\\") ? "" : "\\") + name;
}

export function createCatalogBatchPlan({
  source,
  output,
  studio,
  jobId,
  quality = 82,
  resume = false,
  appVersion = "0.1.0",
}) {
  const sourcePath = normalizeBatchPath(source);
  const outputPath = normalizeBatchPath(output);
  const sourceNormalized = sourcePath.toLowerCase();
  const outputNormalized = outputPath.toLowerCase();
  const studioName = typeof studio === "string" ? studio.trim() : "";
  const stableJobId = typeof jobId === "string" ? jobId.trim() : "";

  if (!isAbsoluteBatchPath(sourcePath) || !isAbsoluteBatchPath(outputPath)) {
    throw new TypeError("Use absolute local Windows paths for source and output");
  }
  if (outputNormalized === sourceNormalized || outputNormalized.startsWith(sourceNormalized + "\\")) {
    throw new TypeError("Output folder must be outside the source folder");
  }
  if (!studioName || studioName.length > 120) {
    throw new TypeError("Studio must contain 1 to 120 characters");
  }
  if (!JOB_ID_PATTERN.test(stableJobId)) {
    throw new TypeError("jobId must use 1-80 letters, digits, dot, underscore or hyphen");
  }
  if (!Number.isInteger(quality) || quality < 50 || quality > 100) {
    throw new TypeError("Quality must be an integer from 50 to 100");
  }
  if (typeof resume !== "boolean") {
    throw new TypeError("resume must be a boolean");
  }

  const manifestPath = joinWindowsPath(outputPath, "catalog-manifest.json");
  const checkpointPath = joinWindowsPath(outputPath, ".catalog-checkpoint.json");
  const missionId = "ordax-catalog-" + stableJobId;
  const mission = {
    schema: "ordax.long-mission/1",
    objective: "Processar uma pasta local de imagens em WebP, deduplicar por SHA-256 e gerar manifesto verificado com checkpoint recuperável.",
    scope: "Filesystem local: " + sourcePath + " -> " + outputPath + ". Sem rede, publicação ou instalação.",
    completion_criteria: [
      "Imagens suportadas convertidas ou registradas como erro",
      "Hashes de origem duplicados representados uma única vez",
      "Manifesto e arquivos WebP verificados",
      "Checkpoint completed sem erros",
    ],
    steps: [{
      id: "catalog-batch",
      title: "Converter e catalogar pasta local",
      completion_criteria: [
        "Worker de lote concluído",
        "Verificação do manifesto passou",
        "Checkpoint persistido e recuperável",
      ],
    }],
  };

  return {
    schema: "ordax.catalog-batch-plan/1",
    appId: "catalog",
    appVersion,
    jobId: stableJobId,
    missionId,
    studio: studioName,
    source: sourcePath,
    output: outputPath,
    manifest: manifestPath,
    checkpoint: checkpointPath,
    quality,
    resume,
    resumable: true,
    worker: "scripts/catalog-mission.ps1",
    launch: "powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/catalog-mission.ps1",
    environment: {
      ORDAX_MISSION_ID: missionId,
      ORDAX_TASK_TITLE: "OrdaX Catalog - " + studioName + " - " + stableJobId,
      ORDAX_MISSION_PROJECT: "ordax-apps",
      ORDAX_MISSION_SPEC: JSON.stringify(mission),
      ORDAX_CATALOG_SOURCE: sourcePath,
      ORDAX_CATALOG_OUTPUT: outputPath,
      ORDAX_CATALOG_STUDIO: studioName,
      ORDAX_CATALOG_JOB_ID: stableJobId,
      ORDAX_CATALOG_QUALITY: String(quality),
      ORDAX_CATALOG_MANIFEST: manifestPath,
      ORDAX_CATALOG_CHECKPOINT: checkpointPath,
      ORDAX_CATALOG_RESUME: resume ? "true" : "false",
    },
    mission,
    instructions: "Execute pelo OrdaX MCP em processo supervisionado. Para retomar, mantenha o mesmo missionId, jobId, caminhos, studio e quality; marque resume=true.",
  };
}
