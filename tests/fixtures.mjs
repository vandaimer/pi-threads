import { cpSync, globSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// Stage the same source files for the SQLite and browser fixtures, not the tests.
export function copyPlugin(plugin, source = process.cwd()) {
  for (const name of globSync(["*.{ts,tsx,css,json,md}", "features/**/*.{ts,tsx,css,json,md}"], { cwd: source }))
    cpSync(join(source, name), join(plugin, name));
}

// Scenarios run serially against a shared fixture, in deterministic order.
export async function* featureModules(pattern) {
  for (const path of globSync("features/*/" + pattern).sort()) {
    yield { path, module: await import(pathToFileURL(path).href) };
  }
}
