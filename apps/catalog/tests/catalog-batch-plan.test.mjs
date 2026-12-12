import test from "node:test";
import assert from "node:assert/strict";
import { createCatalogBatchPlan, normalizeBatchPath } from "../src/catalog-batch-plan.mjs";

test("creates a stable OrdaX mission plan for a local folder", () => {
  const plan = createCatalogBatchPlan({
    source: "C:/Catalog/originals/",
    output: "C:/Catalog/webp/",
    studio: "Studio Test",
    jobId: "batch-001",
    quality: 82,
  });
  assert.equal(plan.schema, "ordax.catalog-batch-plan/1");
  assert.equal(plan.source, "C:\\Catalog\\originals");
  assert.equal(plan.output, "C:\\Catalog\\webp");
  assert.equal(plan.missionId, "ordax-catalog-batch-001");
  assert.equal(plan.worker, "scripts/catalog-mission.ps1");
  assert.equal(plan.environment.ORDAX_CATALOG_RESUME, "false");
  assert.equal(plan.environment.ORDAX_CATALOG_SOURCE, plan.source);
  assert.equal(JSON.parse(plan.environment.ORDAX_MISSION_SPEC).steps[0].id, "catalog-batch");
  assert.equal(plan.resumable, true);
});

test("normalizes slash direction and keeps a drive root", () => {
  assert.equal(normalizeBatchPath("C:/Catalog/input/"), "C:\\Catalog\\input");
  assert.equal(normalizeBatchPath("C:\\"), "C:\\");
  assert.throws(() => normalizeBatchPath(""), /required/);
});

test("rejects relative paths and output nested in source", () => {
  assert.throws(() => createCatalogBatchPlan({
    source: "images",
    output: "C:/Catalog/webp",
    studio: "Studio Test",
    jobId: "batch-002",
  }), /absolute local Windows paths/);
  assert.throws(() => createCatalogBatchPlan({
    source: "C:/Catalog",
    output: "C:/Catalog/webp",
    studio: "Studio Test",
    jobId: "batch-003",
  }), /outside the source/);
});

test("validates job identity and quality and preserves resume intent", () => {
  assert.throws(() => createCatalogBatchPlan({
    source: "C:/Catalog/input",
    output: "C:/Catalog/output",
    studio: "Studio Test",
    jobId: "bad job",
  }), /jobId/);
  assert.throws(() => createCatalogBatchPlan({
    source: "C:/Catalog/input",
    output: "C:/Catalog/output",
    studio: "Studio Test",
    jobId: "batch-004",
    quality: 101,
  }), /Quality/);
  const resumed = createCatalogBatchPlan({
    source: "C:/Catalog/input",
    output: "C:/Catalog/output",
    studio: "Studio Test",
    jobId: "batch-005",
    resume: true,
  });
  assert.equal(resumed.resume, true);
  assert.equal(resumed.environment.ORDAX_CATALOG_RESUME, "true");
});
