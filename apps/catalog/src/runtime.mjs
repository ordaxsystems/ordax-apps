import appManifest from "../app.json" with { type: "json" };
import { COMPONENT_RUNTIME_SCHEMA } from "./sdk/contracts/component-runtime.mjs";
import { createCatalogEntry, createCatalogManifest, normalizeImageFilename, sha256Hex, summarizeCatalog } from "./catalog-domain.mjs";
import { createCatalogBatchPlan } from "./catalog-batch-plan.mjs";

const STYLE_URL = new URL("../assets/catalog.css", import.meta.url).href;
const STYLE_SELECTOR = 'link[data-ordax-component-style="catalog"]';

function element(documentObject, tag, attributes = {}, text = "") {
  const node = documentObject.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (key === "className") node.className = value;
    else if (key.startsWith("aria-") || key === "role" || key === "rel" || key === "download" || key === "type" || key === "accept" || key === "multiple" || key === "disabled" || key === "for" || key === "maxlength" || key === "min" || key === "max" || key === "step" || key === "value" || key === "id" || key === "name" || key === "title") node.setAttribute(key, String(value));
    else if (key === "data-testid") node.dataset.testid = value;
  }
  if (text) node.textContent = text;
  return node;
}

async function loadStyles(root) {
  const documentObject = root?.ownerDocument;
  if (!documentObject?.head) throw new TypeError("Catalog runtime requires a document head");
  const existing = documentObject.querySelector(STYLE_SELECTOR);
  if (existing) {
    if (existing.href !== STYLE_URL) throw new TypeError("Catalog stylesheet identity mismatch");
    return () => {};
  }
  const link = element(documentObject, "link", { rel: "stylesheet" });
  link.rel = "stylesheet";
  link.href = STYLE_URL;
  link.dataset.ordaxComponentStyle = "catalog";
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener("load", resolve, { once: true });
    link.addEventListener("error", () => reject(new Error("Catalog stylesheet failed to load")), { once: true });
  });
  documentObject.head.append(link);
  try { await loaded; } catch (error) { link.remove(); throw error; }
  return () => link.remove();
}

function bytesLabel(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 / 1024).toFixed(2) + " MB";
}

function downloadBlob(documentObject, blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = element(documentObject, "a", { download: filename, className: "catalog-download" }, "Baixar");
  anchor.download = filename;
  anchor.href = url;
  anchor.addEventListener("click", () => setTimeout(() => URL.revokeObjectURL(url), 1500), { once: true });
  return anchor;
}

async function convertToWebp(file, quality, documentObject) {
  if (!file.type.startsWith("image/")) throw new TypeError("Arquivo não é uma imagem suportada");
  if (typeof createImageBitmap !== "function") throw new Error("Este navegador não oferece decodificação local de imagens");
  const bitmap = await createImageBitmap(file);
  try {
    let canvas;
    if (typeof OffscreenCanvas === "function") canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    else {
      canvas = documentObject.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
    }
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("Não foi possível criar canvas para conversão");
    context.drawImage(bitmap, 0, 0);
    const blob = canvas.convertToBlob
      ? await canvas.convertToBlob({ type: "image/webp", quality: quality / 100 })
      : await new Promise((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Falha ao gerar WebP")), "image/webp", quality / 100));
    if (blob.type !== "image/webp") throw new Error("O navegador não gerou WebP");
    return { blob, width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close?.();
  }
}

export const componentRuntime = Object.freeze({
  schema: COMPONENT_RUNTIME_SCHEMA,
  componentId: "catalog",
  version: appManifest.version,
  async mount({ root, surfaceLifecycle } = {}) {
    if (!root?.ownerDocument) throw new TypeError("Catalog runtime requires a mounted root");
    const releaseStyles = await loadStyles(root);
    const documentObject = root.ownerDocument;
    let destroyed = false;
    let processing = false;
    let entries = [];
    let outputs = new Map();
    let currentStudio = "Meu catálogo";
    let quality = 82;

    const shell = element(documentObject, "section", { className: "catalog-app", "aria-label": "OrdaX Catálogo" });
    const header = element(documentObject, "header", { className: "catalog-header" });
    const brand = element(documentObject, "div", { className: "catalog-brand" });
    brand.append(element(documentObject, "span", { className: "catalog-mark", "aria-hidden": "true" }, "O"));
    const brandCopy = element(documentObject, "div");
    brandCopy.append(element(documentObject, "p", { className: "catalog-eyebrow" }, "ORDAX • WORKSPACE"));
    brandCopy.append(element(documentObject, "h1", {}, "Catálogo"));
    brand.append(brandCopy);
    header.append(brand);
    header.append(element(documentObject, "span", { className: "catalog-local-pill" }, "Processamento local"));
    shell.append(header);

    const intro = element(documentObject, "div", { className: "catalog-intro" });
    intro.append(element(documentObject, "p", { className: "catalog-kicker" }, "CATALOG FACTORY"));
    intro.append(element(documentObject, "h2", {}, "Do arquivo ao catálogo, em um fluxo."));
    intro.append(element(documentObject, "p", { className: "catalog-description" }, "Selecione imagens, converta para WebP, confira hashes e exporte um manifesto organizado. Os arquivos permanecem neste navegador até você baixar os resultados."));
    shell.append(intro);

    const controls = element(documentObject, "div", { className: "catalog-controls" });
    const studioLabel = element(documentObject, "label", { className: "catalog-field" });
    studioLabel.append(element(documentObject, "span", {}, "Nome do studio / coleção"));
    const studioInput = element(documentObject, "input", { id: "catalog-studio", name: "studio", type: "text", value: currentStudio, maxlength: 120, "aria-label": "Nome do studio ou coleção" });
    studioInput.value = currentStudio;
    studioLabel.append(studioInput);
    controls.append(studioLabel);

    const qualityLabel = element(documentObject, "label", { className: "catalog-field catalog-quality" });
    const qualityTitle = element(documentObject, "span", {}, "Qualidade WebP");
    const qualityValue = element(documentObject, "strong", { "aria-live": "polite" }, quality + "%");
    qualityLabel.append(qualityTitle, qualityValue);
    const qualityInput = element(documentObject, "input", { type: "range", min: 50, max: 100, step: 1, value: quality, "aria-label": "Qualidade WebP" });
    qualityInput.value = String(quality);
    qualityLabel.append(qualityInput);
    controls.append(qualityLabel);
    shell.append(controls);

    const drop = element(documentObject, "label", { className: "catalog-drop", "data-testid": "catalog-file-drop" });
    drop.append(element(documentObject, "span", { className: "catalog-drop-icon", "aria-hidden": "true" }, "＋"));
    drop.append(element(documentObject, "strong", {}, "Adicionar imagens ao lote"));
    drop.append(element(documentObject, "span", {}, "JPG, PNG, WebP e outros formatos de imagem suportados pelo navegador"));
    const fileInput = element(documentObject, "input", { type: "file", accept: "image/*", multiple: true, "aria-label": "Selecionar imagens para conversão" });
    drop.append(fileInput);
    shell.append(drop);

    const batchPanel = element(documentObject, "section", { className: "catalog-batch-panel", "aria-label": "Missão de catálogo para pasta local" });
    const batchHeader = element(documentObject, "div", { className: "catalog-batch-header" });
    const batchHeading = element(documentObject, "div");
    batchHeading.append(element(documentObject, "p", { className: "catalog-kicker" }, "LONG TASK • OR DAX MCP"));
    batchHeading.append(element(documentObject, "h3", {}, "Catálogos grandes? Execute uma missão recuperável."));
    batchHeading.append(element(documentObject, "p", { className: "catalog-description" }, "O worker local processa pastas, converte WebP, deduplica por SHA-256 e salva checkpoint atômico. Exporte o plano e execute-o pelo OrdaX MCP com scripts/catalog-mission.ps1."));
    batchHeader.append(batchHeading);
    batchPanel.append(batchHeader);

    const batchGrid = element(documentObject, "div", { className: "catalog-batch-grid" });
    const batchSourceField = element(documentObject, "label", { className: "catalog-field" });
    batchSourceField.append(element(documentObject, "span", {}, "Pasta local de origem"));
    const batchSourceInput = element(documentObject, "input", { type: "text", id: "catalog-batch-source", name: "source", "aria-label": "Pasta local de origem" });
    batchSourceInput.placeholder = "C:\\Catalogo\\originais";
    batchSourceField.append(batchSourceInput);
    batchGrid.append(batchSourceField);

    const batchOutputField = element(documentObject, "label", { className: "catalog-field" });
    batchOutputField.append(element(documentObject, "span", {}, "Pasta de saída"));
    const batchOutputInput = element(documentObject, "input", { type: "text", id: "catalog-batch-output", name: "output", "aria-label": "Pasta de saída WebP" });
    batchOutputInput.placeholder = "C:\\Catalogo\\webp";
    batchOutputField.append(batchOutputInput);
    batchGrid.append(batchOutputField);

    const batchJobField = element(documentObject, "label", { className: "catalog-field" });
    batchJobField.append(element(documentObject, "span", {}, "ID estável do lote"));
    const batchJobInput = element(documentObject, "input", { type: "text", id: "catalog-batch-job", name: "jobId", value: "catalog-batch-001", maxlength: 80, "aria-label": "ID estável do lote" });
    batchJobInput.value = "catalog-batch-001";
    batchJobInput.maxLength = 80;
    batchJobField.append(batchJobInput);
    batchGrid.append(batchJobField);

    const resumeLabel = element(documentObject, "label", { className: "catalog-resume" });
    const resumeInput = element(documentObject, "input", { type: "checkbox", id: "catalog-batch-resume", "aria-label": "Retomar checkpoint existente" });
    resumeLabel.append(resumeInput, element(documentObject, "span", {}, "Retomar checkpoint existente"));
    batchGrid.append(resumeLabel);
    batchPanel.append(batchGrid);

    const batchActions = element(documentObject, "div", { className: "catalog-batch-actions" });
    const batchPlanButton = element(documentObject, "button", { type: "button", className: "catalog-secondary", "data-testid": "catalog-batch-plan" }, "Exportar plano de missão");
    batchActions.append(batchPlanButton);
    batchActions.append(element(documentObject, "p", { className: "catalog-batch-note" }, "O plano não inicia processos sozinho. O OrdaX MCP executa a missão local e pode retomá-la com o mesmo job ID."));
    batchPanel.append(batchActions);
    shell.append(batchPanel);

    const actionRow = element(documentObject, "div", { className: "catalog-action-row" });
    const processButton = element(documentObject, "button", { type: "button", className: "catalog-primary", "data-testid": "catalog-process" }, "Processar lote");
    const exportButton = element(documentObject, "button", { type: "button", className: "catalog-secondary", "data-testid": "catalog-export", disabled: true }, "Exportar manifesto");
    const clearButton = element(documentObject, "button", { type: "button", className: "catalog-quiet", "data-testid": "catalog-clear" }, "Limpar lote");
    actionRow.append(processButton, exportButton, clearButton);
    shell.append(actionRow);

    const status = element(documentObject, "p", { className: "catalog-status", role: "status", "aria-live": "polite" }, "Pronto para receber imagens.");
    shell.append(status);
    const progressWrap = element(documentObject, "div", { className: "catalog-progress-wrap" });
    const progress = element(documentObject, "progress", { className: "catalog-progress", max: 100, value: 0, "aria-label": "Progresso do processamento" });
    progressWrap.append(progress);
    shell.append(progressWrap);

    const summary = element(documentObject, "div", { className: "catalog-summary", "aria-live": "polite" });
    shell.append(summary);
    const resultsHeading = element(documentObject, "div", { className: "catalog-results-heading" });
    resultsHeading.append(element(documentObject, "h3", {}, "Arquivos preparados"));
    const count = element(documentObject, "span", { className: "catalog-count" }, "0 itens");
    resultsHeading.append(count);
    shell.append(resultsHeading);
    const results = element(documentObject, "div", { className: "catalog-results", "data-testid": "catalog-results" });
    shell.append(results);
    const footer = element(documentObject, "footer", { className: "catalog-footer" }, "OrdaX Catálogo • Sem upload automático • Manifesto versionado");
    shell.append(footer);
    root.replaceChildren(shell);

    function renderSummary() {
      summary.replaceChildren();
      const sourceBytes = entries.reduce((sum, item) => sum + item.sourceBytes, 0);
      const webpBytes = entries.reduce((sum, item) => sum + item.webpBytes, 0);
      const values = [
        ["Itens", String(entries.length)],
        ["Originais", bytesLabel(sourceBytes)],
        ["WebP", bytesLabel(webpBytes)],
        ["Economia", sourceBytes ? Math.round((sourceBytes - webpBytes) / sourceBytes * 100) + "%" : "—"],
      ];
      for (const [label, value] of values) {
        const card = element(documentObject, "div", { className: "catalog-stat" });
        card.append(element(documentObject, "span", {}, label), element(documentObject, "strong", {}, value));
        summary.append(card);
      }
      count.textContent = entries.length + (entries.length === 1 ? " item" : " itens");
      exportButton.disabled = entries.length === 0 || processing;
      studioInput.disabled = entries.length > 0 || processing;
    }

    function renderResults() {
      results.replaceChildren();
      if (entries.length === 0) {
        const empty = element(documentObject, "div", { className: "catalog-empty" });
        empty.append(element(documentObject, "span", { "aria-hidden": "true" }, "▧"));
        empty.append(element(documentObject, "strong", {}, "Seu lote ainda está vazio"));
        empty.append(element(documentObject, "p", {}, "As imagens processadas aparecerão aqui com tamanho, hash e download."));
        results.append(empty);
        return;
      }
      for (const entry of entries) {
        const card = element(documentObject, "article", { className: "catalog-file-card", "data-testid": "catalog-entry" });
        const thumb = element(documentObject, "img", { className: "catalog-thumb", alt: "Prévia de " + entry.sourceName });
        thumb.src = outputs.get(entry.id).url;
        const details = element(documentObject, "div", { className: "catalog-file-details" });
        details.append(element(documentObject, "strong", {}, entry.webpName));
        details.append(element(documentObject, "span", {}, entry.width + " × " + entry.height + " • " + bytesLabel(entry.webpBytes)));
        details.append(element(documentObject, "code", {}, entry.webpSha256.slice(0, 20) + "…"));
        const download = downloadBlob(documentObject, outputs.get(entry.id).blob, entry.webpName);
        download.setAttribute("aria-label", "Baixar " + entry.webpName);
        card.append(thumb, details, download);
        results.append(card);
      }
    }

    function setStatus(message) { status.textContent = message; }

    function exportBatchPlan() {
      try {
        const plan = createCatalogBatchPlan({
          source: batchSourceInput.value,
          output: batchOutputInput.value,
          studio: studioInput.value,
          jobId: batchJobInput.value,
          quality: Number(qualityInput.value),
          resume: resumeInput.checked,
          appVersion: appManifest.version,
        });
        const blob = new Blob([JSON.stringify(plan, null, 2) + "\n"], { type: "application/json;charset=utf-8" });
        const link = downloadBlob(documentObject, blob, "catalog-" + plan.jobId + ".mission.json");
        link.click();
        setStatus("Plano de missão exportado. Execute-o pelo OrdaX MCP; o plano não inicia processos sozinho.");
      } catch (error) {
        setStatus("Plano não exportado: " + error.message);
      }
    }

    async function processSelectedFiles() {
      if (processing) return;
      const files = [...(fileInput.files ?? [])];
      if (!files.length) { setStatus("Selecione pelo menos uma imagem."); return; }
      const studio = studioInput.value.trim();
      if (!studio) { setStatus("Informe o nome do studio ou coleção."); studioInput.focus(); return; }
      processing = true;
      processButton.disabled = true;
      clearButton.disabled = true;
      qualityInput.disabled = true;
      const seen = new Set(entries.map((entry) => entry.sourceSha256));
      let converted = 0;
      let duplicates = 0;
      let failed = 0;
      try {
        for (let index = 0; index < files.length; index += 1) {
          if (destroyed) return;
          const file = files[index];
          progress.value = Math.round((index / files.length) * 100);
          setStatus("Processando " + (index + 1) + " de " + files.length + ": " + file.name);
          try {
            const sourceBytes = await file.arrayBuffer();
            const sourceSha256 = await sha256Hex(sourceBytes);
            if (seen.has(sourceSha256)) { duplicates += 1; continue; }
            const convertedImage = await convertToWebp(file, quality, documentObject);
            const webpBytes = await convertedImage.blob.arrayBuffer();
            const webpSha256 = await sha256Hex(webpBytes);
            const id = "catalog-" + sourceSha256.slice(0, 20);
            const entry = createCatalogEntry({
              id, studio, sourceName: file.name, webpName: normalizeImageFilename(file.name),
              sourceBytes: file.size, webpBytes: convertedImage.blob.size,
              sourceSha256, webpSha256, width: convertedImage.width, height: convertedImage.height,
              quality, status: "converted",
            });
            const url = URL.createObjectURL(convertedImage.blob);
            entries.push(entry);
            outputs.set(id, { blob: convertedImage.blob, url });
            seen.add(sourceSha256);
            converted += 1;
            renderResults();
            renderSummary();
          } catch (error) {
            failed += 1;
            setStatus(file.name + ": " + (error?.message ?? "falha na conversão"));
          }
        }
        progress.value = 100;
        setStatus("Lote concluído: " + converted + " convertidos, " + duplicates + " duplicados ignorados, " + failed + " falhas.");
      } finally {
        processing = false;
        processButton.disabled = false;
        clearButton.disabled = false;
        qualityInput.disabled = false;
        renderSummary();
      }
    }

    function exportManifest() {
      if (!entries.length) return;
      try {
        const manifest = createCatalogManifest({ studio: entries[0].studio, entries });
        const blob = new Blob([JSON.stringify(manifest, null, 2) + "\n"], { type: "application/json;charset=utf-8" });
        const link = downloadBlob(documentObject, blob, "catalog-" + normalizeImageFilename(manifest.studio).replace(/\\.webp$/, ".json"));
        link.click();
        setStatus("Manifesto exportado com " + manifest.count + (manifest.count === 1 ? " item." : " itens."));
      } catch (error) { setStatus("Manifesto não exportado: " + error.message); }
    }

    function clearBatch() {
      if (processing) return;
      for (const output of outputs.values()) URL.revokeObjectURL(output.url);
      outputs = new Map();
      entries = [];
      fileInput.value = "";
      progress.value = 0;
      setStatus("Lote limpo. Pronto para receber novas imagens.");
      renderSummary();
      renderResults();
    }

    qualityInput.addEventListener("input", () => {
      quality = Number(qualityInput.value);
      qualityValue.textContent = quality + "%";
    });
    fileInput.addEventListener("change", () => {
      const count = fileInput.files?.length ?? 0;
      setStatus(count ? count + " imagem(ns) selecionada(s)." : "Pronto para receber imagens.");
    });
    batchPlanButton.addEventListener("click", exportBatchPlan);
    processButton.addEventListener("click", processSelectedFiles);
    exportButton.addEventListener("click", exportManifest);
    clearButton.addEventListener("click", clearBatch);
    renderSummary();
    renderResults();

    let destroyedOnce = false;
    return Object.freeze({
      destroy() {
        if (destroyedOnce) return;
        destroyedOnce = true;
        destroyed = true;
        for (const output of outputs.values()) URL.revokeObjectURL(output.url);
        outputs.clear();
        shell.remove();
        releaseStyles();
      },
    });
  },
});
