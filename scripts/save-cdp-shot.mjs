#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const [,, jsonPath, outName] = process.argv;
if (!jsonPath || !outName) {
  console.error("Usage: node scripts/save-cdp-shot.mjs <cdp-json> <out-name.png>");
  process.exit(1);
}
const outDir = path.resolve("docs/presentations/screenshots");
fs.mkdirSync(outDir, { recursive: true });
const j = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
const data = j.result?.data || j.data;
if (!data) {
  console.error("No screenshot data in", jsonPath);
  process.exit(1);
}
const out = path.join(outDir, outName);
fs.writeFileSync(out, Buffer.from(data, "base64"));
console.log("wrote", out, fs.statSync(out).size);
