import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";

const generatedPath = new URL("../dist/server/wrangler.json", import.meta.url);
const workerPath = new URL("../dist/server/index.js", import.meta.url);
const manifestPath = new URL("../public/manifest.webmanifest", import.meta.url);

await Promise.all([
  access(workerPath),
  access(generatedPath),
  access(manifestPath),
  access(new URL("../public/sw.js", import.meta.url)),
  access(new URL("../public/offline.html", import.meta.url)),
]);

const generated = JSON.parse(await readFile(generatedPath, "utf8"));
const d1 = generated.d1_databases ?? [];
const r2 = generated.r2_buckets ?? [];

assert.equal(
  d1.filter((item) => item.binding === "DB").length,
  1,
  "Generated Worker must contain exactly one DB binding",
);
assert.equal(
  r2.filter((item) => item.binding === "BUCKET").length,
  1,
  "Generated Worker must contain exactly one BUCKET binding",
);
assert.ok(generated.assets, "Generated Worker must include static assets");

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
assert.equal(manifest.display, "standalone");
assert.equal(manifest.start_url, "/");

console.log(
  "Cloudflare Worker, unique D1/R2 bindings and PWA assets validated.",
);
