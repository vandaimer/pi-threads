// Run from the repository root. Only temporary copies are ever edited.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, globSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { copyPlugin } from "./fixtures.mjs";

const portable = process.argv[2] === "--portable";
assert.deepEqual(process.argv.slice(2), portable ? ["--portable"] : [], "Only --portable is supported");
const env = { ...process.env };
for (const key of [
  "THREADS_INITIAL_SOURCE",
  "THREADS_REINSTALL_SOURCE",
  "THREADS_EXPECT_CORE_ONLY",
  "FAIL_TITLE",
  "DISABLE_FIRST",
]) {
  delete env[key];
}
if (!portable) {
  assert.ok(env.PI_ROAM_ROOT, "Set PI_ROAM_ROOT or pass --portable (no integration, browser or history tests).");
  env.PI_ROAM_ROOT = resolve(env.PI_ROAM_ROOT);
  env.PLAYWRIGHT_ENTRY ||= import.meta.resolve("playwright");
}

const features = readdirSync("features", { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const registries = ["features-contract.ts", "features-worker.ts", "features-web.tsx"];
const variants = new Map([
  ["full", []],
  ...features.map((name) => [`without-${name}`, [name]]),
  ["core-only", features],
]);

// Composition files use one feature import and one contribution per line.
// Derive the local names from imports, never edit matching lines in core files.
function unregister(source, omitted, registered) {
  const bindings = new Set();
  const kept = source.split("\n").filter((line) => {
    const match = line.match(/^import\s+(?:\* as (\w+)|\{([^}]+)\})\s+from\s+['"]\.\/features\/([^/]+)\//);
    if (!match || !omitted.includes(match[3])) return true;
    const [, namespace, named, feature] = match;
    registered.add(feature);
    for (const binding of namespace ? [namespace] : named.split(",")) {
      const name = binding.trim();
      assert.match(name, /^\w+$/, `Unsupported import in ${line}`);
      bindings.add(name);
    }
    return false;
  });
  const removed = new Set();
  const result = kept.filter((line) => {
    const match = line.match(/^\s*(?:\.\.\.|\w+:\s*)?(\w+)(?:\.\w+|\(\w+\))?,\s*$/);
    if (!match || !bindings.has(match[1])) return true;
    removed.add(match[1]);
    return false;
  });
  assert.deepEqual(removed, bindings, "Expected one or more registration lines for every removed import");
  return result.join("\n");
}

function stage(dir, omitted, index) {
  copyPlugin(dir);
  for (const file of globSync(["*.mjs", "tests/**/*.mjs", "features/**/*.mjs"])) {
    cpSync(file, join(dir, file));
  }
  for (const name of omitted) rmSync(join(dir, "features", name), { recursive: true });
  const registered = new Set();
  for (const file of registries) {
    const path = join(dir, file);
    const original = readFileSync(path, "utf8");
    let source = unregister(original, omitted, registered);
    if (file === "features-contract.ts" && source !== original) {
      // Unique test-only versions, never used by the installed plugin.
      const version = /export const version\s*=\s*\d+;/;
      assert.match(source, version);
      source = source.replace(version, `export const version=${10000 + index};`);
    }
    writeFileSync(path, source);
  }
  assert.deepEqual(registered, new Set(omitted), `Missing registration in ${dir}`);
}

function run(label, dir, script, extra = {}) {
  const child = spawnSync(process.execPath, [script], { cwd: dir, env: { ...env, ...extra }, stdio: "inherit" });
  if (child.error) throw child.error;
  assert.equal(child.status, 0, `${label}: ${script} failed (${child.signal ?? child.status})`);
}

const root = mkdtempSync(join(tmpdir(), "threads-matrix-"));
const suites = portable ? ["check.mjs"] : ["check.mjs", "integration.mjs", "browser-probe.mjs", "e2e.mjs"];
const results = [];
try {
  for (const [label, omitted] of variants) {
    console.log(`\n=== ${label} ===`);
    const dir = join(root, label);
    stage(dir, omitted, results.length);
    for (const suite of suites) run(label, dir, suite);
    results.push(label);
  }
  if (!portable) {
    console.log("\n=== full → core-only history ===");
    run("history", join(root, "full"), "e2e.mjs", {
      THREADS_REINSTALL_SOURCE: join(root, "core-only"),
      THREADS_EXPECT_CORE_ONLY: "1",
    });
  }
  console.log(`\nReversibility: ${results.length}/${variants.size} configurations passed`);
  console.log(`Suites: ${suites.join(", ")}`);
  for (const label of results) console.log(`PASS  ${label}`);
  console.log(portable ? "SKIPPED  integration, browser, E2E and history" : "PASS  full → core-only history");
} finally {
  rmSync(root, { recursive: true, force: true });
}
