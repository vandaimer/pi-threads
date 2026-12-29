import { checkArchitecture } from "./tests/architecture.mjs";
import { featureModules } from "./tests/fixtures.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { en, ptBR } from "./strings.ts";
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const pkg = read("package.json");
const manifest = read("plugin.json");
assert.equal(pkg.version, manifest.version);
assert.equal(pkg.license, "MIT");
assert.equal(manifest.default, "on");
function checkTranslations({ en, ptBR }) {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(ptBR).sort());
  for (const labels of [en, ptBR]) for (const value of Object.values(labels)) assert.ok(value.trim());
}
checkTranslations({ en, ptBR });
for await (const { module } of featureModules("strings.ts")) checkTranslations(module);
assert.ok(readFileSync("plugin.ts", "utf8").includes(JSON.stringify(manifest.name)));
console.log("OK: metadata and translations");

checkArchitecture();
console.log("OK: feature boundaries and runtime import cycles");
await import("./tests/architecture.test.mjs");
await import("./tests/text.test.mjs");
for await (const { path } of featureModules("tests/*.test.mjs")) console.log("Loaded:", path);
