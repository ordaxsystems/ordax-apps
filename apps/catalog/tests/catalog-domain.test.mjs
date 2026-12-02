import test from "node:test";
import assert from "node:assert/strict";
import {
  CATALOG_SCHEMA,
  createCatalogEntry,
  createCatalogManifest,
  normalizeImageFilename,
  sha256Hex,
  summarizeCatalog,
} from "../src/catalog-domain.mjs";

const hash = (char) => char.repeat(64);
function entry(overrides = {}) {
  return {
    id: "catalog-" + hash("a").slice(0, 20),
    studio: "Studio Alpha",
    sourceName: "hero image.png",
    webpName: "hero-image.webp",
    sourceBytes: 1000,
    webpBytes: 600,
    sourceSha256: hash("a"),
    webpSha256: hash("b"),
    width: 1200,
    height: 800,
    quality: 82,
    status: "converted",
    ...overrides,
  };
}

test("normalizes filenames to safe WebP names", () => {
  assert.equal(normalizeImageFilename("C:\\Users\\Ana\\Árvore 01.JPG"), "Arvore-01.webp");
  assert.equal(normalizeImageFilename("..\\..\\bad:name?.png"), "bad-name.webp");
  assert.equal(normalizeImageFilename("   "), "image.webp");
});

test("creates a canonical manifest with exact count and immutable entries", () => {
  const manifest = createCatalogManifest({ studio: "Studio Alpha", entries: [entry()] });
  assert.equal(manifest.schema, CATALOG_SCHEMA);
  assert.equal(manifest.count, 1);
  assert.equal(manifest.entries[0].id, entry().id);
  assert.ok(Object.isFrozen(manifest));
  assert.ok(Object.isFrozen(manifest.entries));
});

test("rejects malformed hashes and unsafe dimensions", () => {
  assert.throws(() => createCatalogEntry(entry({ sourceSha256: "bad" })), /hash/i);
  assert.throws(() => createCatalogEntry(entry({ width: 0 })), /width/i);
  assert.throws(() => createCatalogEntry(entry({ quality: 101 })), /quality/i);
});

test("rejects duplicate IDs and duplicate source content", () => {
  assert.throws(() => createCatalogManifest({ studio: "Studio Alpha", entries: [entry(), entry()] }), /duplicate/i);
  assert.throws(() => createCatalogManifest({
    studio: "Studio Alpha",
    entries: [entry(), entry({ id: "catalog-" + hash("c").slice(0, 20) })],
  }), /duplicate source/i);
});

test("rejects mixed studios and noncanonical timestamps", () => {
  assert.throws(() => createCatalogManifest({ studio: "Studio Alpha", entries: [entry({ studio: "Other" })] }), /studio/i);
  assert.throws(() => createCatalogManifest({ studio: "Studio Alpha", entries: [], createdAt: "2026-12-02" }), /ISO UTC/i);
});

test("summarizes batch sizes without losing signed savings", () => {
  const summary = summarizeCatalog(createCatalogManifest({ studio: "Studio Alpha", entries: [entry()] }));
  assert.deepEqual(summary, { count: 1, sourceBytes: 1000, webpBytes: 600, savedBytes: 400, savedPercent: 40 });
});

test("computes SHA-256 for binary input", async () => {
  const digest = await sha256Hex(new TextEncoder().encode("abc"));
  assert.equal(digest, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  await assert.rejects(() => sha256Hex("abc"), /binary/i);
});
