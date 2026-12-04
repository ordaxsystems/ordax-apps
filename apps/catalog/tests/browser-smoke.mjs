import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EDGE = process.env.ORDAX_EDGE_PATH
  ?? "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const MIME = new Map([
  [".html", "text/html; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
]);

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
    const filePath = path.resolve(APP_ROOT, "." + pathname);
    const relative = path.relative(APP_ROOT, filePath);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      response.writeHead(403).end("forbidden");
      return;
    }
    const bytes = await readFile(filePath);
    response.writeHead(200, {
      "content-type": MIME.get(path.extname(filePath).toLowerCase()) ?? "application/octet-stream",
      "cache-control": "no-store",
    });
    response.end(bytes);
  } catch {
    response.writeHead(404).end("not found");
  }
});

let edge;
let profile;
let serverPort;
let stdout = "";
let stderr = "";
let timeoutHandle;
let dumpKillHandle;

try {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  serverPort = server.address().port;
  profile = await mkdtemp(path.join(os.tmpdir(), "ordax-catalog-smoke-"));
  const pageUrl = "http://127.0.0.1:" + serverPort + "/tests/interactive-fixture.html";
  edge = spawn(EDGE, [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-sync",
    "--disable-extensions",
    "--virtual-time-budget=20000",
    "--user-data-dir=" + profile,
    "--dump-dom",
    pageUrl,
  ], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  dumpKillHandle = setTimeout(() => edge.kill(), 90000);
  edge.stdout.on("data", (chunk) => {
    stdout = (stdout + chunk.toString()).slice(-2000000);
    if (stdout.includes("BROWSER_SMOKE=PASS steps=7 errors=0") || stdout.includes("BROWSER_SMOKE=FAIL")) edge.kill();
  });
  edge.stderr.on("data", (chunk) => { stderr = (stderr + chunk.toString()).slice(-12000); });

  const exitCode = await new Promise((resolve, reject) => {
    timeoutHandle = setTimeout(() => {
      edge.kill();
      reject(new Error("Edge browser smoke exceeded 150 seconds"));
    }, 150000);
    edge.once("error", reject);
    edge.once("exit", (code) => { if (dumpKillHandle) clearTimeout(dumpKillHandle); resolve(code); });
  });
  clearTimeout(timeoutHandle);
  const browserPassed = stdout.includes("BROWSER_SMOKE=PASS steps=7 errors=0");
  assert.ok(browserPassed, "browser test did not pass (exit " + exitCode + "). DOM tail: " + stdout.slice(-8000) + " stderr: " + stderr.slice(-3000));
  console.log("BROWSER_SMOKE=PASS steps=7 errors=0");
  console.log("BROWSER_SMOKE_BROWSER=Microsoft Edge headless");
} catch (error) {
  console.error("BROWSER_SMOKE=FAIL " + (error?.stack ?? error));
  console.error("BROWSER_SMOKE_DOM=" + stdout.slice(-8000));
  console.error("BROWSER_SMOKE_STDERR=" + stderr.slice(-3000));
  process.exitCode = 1;
} finally {
  if (timeoutHandle) clearTimeout(timeoutHandle);
  if (dumpKillHandle) clearTimeout(dumpKillHandle);
  try { edge?.kill(); } catch {}
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections?.();
  });
  if (profile) {
    try { await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch {}
  }
}
