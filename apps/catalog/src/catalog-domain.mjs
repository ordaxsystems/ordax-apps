export const CATALOG_SCHEMA = "ordax.catalog-manifest/1";
export const MAX_CATALOG_ENTRIES = 10000;
const SHA256 = /^[a-f0-9]{64}$/;
const ID = /^catalog-[a-f0-9]{20}$/;

function objectWithExactKeys(value, keys, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)
      || Object.keys(value).sort().join("|") !== [...keys].sort().join("|")) {
    throw new TypeError(label + " fields are invalid");
  }
  return value;
}

function text(value, label, max = 240) {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new TypeError(label + " is invalid");
  }
  return value.trim();
}

function integer(value, label, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new TypeError(label + " is invalid");
  }
  return value;
}

export function normalizeImageFilename(value) {
  const name = (typeof value === "string" ? value : "").split(/[\\/]/).pop().trim();
  const stem = name.replace(/\.[^.]+$/, "")
    .normalize("NFKD").replace(/\p{M}/gu, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-").replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 100);
  return (stem || "image") + ".webp";
}

export async function sha256Hex(bytes) {
  if (!(bytes instanceof ArrayBuffer) && !ArrayBuffer.isView(bytes)) {
    throw new TypeError("SHA-256 input must be binary");
  }
  const buffer = bytes instanceof ArrayBuffer
    ? bytes : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createCatalogEntry(value) {
  const entry = objectWithExactKeys(value, [
    "id", "studio", "sourceName", "webpName", "sourceBytes", "webpBytes",
    "sourceSha256", "webpSha256", "width", "height", "quality", "status",
  ], "Catalog entry");
  if (typeof entry.id !== "string" || !ID.test(entry.id)) throw new TypeError("Catalog entry id is invalid");
  if (typeof entry.sourceSha256 !== "string" || !SHA256.test(entry.sourceSha256)
      || typeof entry.webpSha256 !== "string" || !SHA256.test(entry.webpSha256)) {
    throw new TypeError("Catalog entry hash is invalid");
  }
  if (entry.status !== "converted") throw new TypeError("Catalog entry status is invalid");
  return Object.freeze({
    id: entry.id,
    studio: text(entry.studio, "studio", 120),
    sourceName: text(entry.sourceName, "sourceName", 1024),
    webpName: text(entry.webpName, "webpName", 120),
    sourceBytes: integer(entry.sourceBytes, "sourceBytes", 1),
    webpBytes: integer(entry.webpBytes, "webpBytes", 1),
    sourceSha256: entry.sourceSha256,
    webpSha256: entry.webpSha256,
    width: integer(entry.width, "width", 1, 100000),
    height: integer(entry.height, "height", 1, 100000),
    quality: integer(entry.quality, "quality", 1, 100),
    status: "converted",
  });
}

export function createCatalogManifest({ studio, entries, createdAt = new Date().toISOString() } = {}) {
  const catalogStudio = text(studio, "studio", 120);
  if (!Array.isArray(entries) || entries.length > MAX_CATALOG_ENTRIES) {
    throw new TypeError("Catalog entries must be a bounded array");
  }
  const timestamp = new Date(createdAt);
  if (!Number.isFinite(timestamp.getTime()) || timestamp.toISOString() !== createdAt) {
    throw new TypeError("Catalog createdAt must be canonical ISO UTC");
  }
  const validated = entries.map(createCatalogEntry);
  const ids = new Set();
  const sourceHashes = new Set();
  for (const entry of validated) {
    if (entry.studio !== catalogStudio) throw new TypeError("Catalog entry studio does not match manifest");
    if (ids.has(entry.id)) throw new TypeError("Duplicate catalog entry id");
    if (sourceHashes.has(entry.sourceSha256)) throw new TypeError("Duplicate source image hash");
    ids.add(entry.id);
    sourceHashes.add(entry.sourceSha256);
  }
  return Object.freeze({
    schema: CATALOG_SCHEMA,
    createdAt: timestamp.toISOString(),
    studio: catalogStudio,
    count: validated.length,
    entries: Object.freeze(validated),
  });
}

export function summarizeCatalog(manifest) {
  const validated = createCatalogManifest(manifest);
  const sourceBytes = validated.entries.reduce((sum, entry) => sum + entry.sourceBytes, 0);
  const webpBytes = validated.entries.reduce((sum, entry) => sum + entry.webpBytes, 0);
  return Object.freeze({
    count: validated.count,
    sourceBytes,
    webpBytes,
    savedBytes: sourceBytes - webpBytes,
    savedPercent: sourceBytes === 0 ? 0 : Math.round((sourceBytes - webpBytes) / sourceBytes * 1000) / 10,
  });
}
