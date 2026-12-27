import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { checkArchitecture } from "./architecture.mjs";

function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), "threads-architecture-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, source] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, source);
  }
  return root;
}

test("root bridges, shared core and same-feature imports are allowed", (t) => {
  const root = fixture(t, {
    "features-contract.ts": `export type {A} from './features/a/types.ts';`,
    "features-worker.ts": `import './features/a/worker.ts';`,
    "features-web.tsx": `import {View} from './features/a/web.tsx';`,
    "features/a/nested/web.tsx": `import '../../../contract.ts'; import '../types.ts';`,
    "features/a/tests/example.ts": `import '../../b/private.ts';`,
    "web.tsx": `import './features-web.tsx';
      // import './features/a/web.tsx';
      /* export * from './features/a/types.ts'; */
      const example="import('./features/a/worker.ts')";
      const docs=\`export * from './features/a/types.ts'\`;`,
  });
  checkArchitecture(root);
});

test("core cannot bypass bridges, including type imports and re-exports", (t) => {
  const root = fixture(t, {
    "contract.ts": `import type {A} /* note */ from\n "./features/a/types.ts";`,
    "web.tsx": `export * as ui from './other/../features/a/web.tsx';`,
    "worker.ts": `import './features/a/worker.ts';`,
  });
  assert.throws(() => checkArchitecture(root), {
    message: `Forbidden feature dependencies:
contract.ts -> features/a/types.ts
web.tsx -> features/a/web.tsx
worker.ts -> features/a/worker.ts`,
  });
});

test("nested feature files cannot dynamically import a sibling, even under a bridge name", (t) => {
  const root = fixture(t, {
    "features/a/nested/features-worker.ts": `const load=()=>import(/* lazy */ \`../../b/./worker.ts?raw\`);`,
  });
  assert.throws(() => checkArchitecture(root), /features\/a\/nested\/features-worker\.ts -> features\/b\/worker\.ts/);
});

test("feature code cannot re-export or lazy-load another feature", (t) => {
  const root = fixture(t, {
    "features/a/web.tsx": `export type {B} from '../b/types.ts';
      const load=()=>import('../../features/b/web.tsx');`,
  });
  assert.throws(() => checkArchitecture(root), {
    message: `Forbidden feature dependencies:
features/a/web.tsx -> features/b/types.ts
features/a/web.tsx -> features/b/web.tsx`,
  });
});

test("type-only imports and re-exports do not close runtime cycles", (t) => {
  checkArchitecture(
    fixture(t, {
      "a.ts": `import './b.tsx';`,
      "b.tsx": `import type {A} from './a.ts';
      import {type B, /* note */ type C as D,} from './a.ts';
      export type * from './a.ts';
      export {type E} from './a.ts';`,
    }),
  );
});

test("mixed bindings, re-exports and lazy imports close runtime cycles", (t) => {
  const root = fixture(t, {
    "a.ts": `import {type A, view} from './b.tsx';`,
    "b.tsx": `export * from './c.ts';`,
    "c.ts": `const load=()=>import('./nested/../a.ts');`,
  });
  assert.throws(() => checkArchitecture(root), { message: "Runtime import cycle: a.ts -> b.tsx -> c.ts -> a.ts" });
});

test("the former catalog runtime cycle is forbidden", (t) => {
  const root = fixture(t, {
    "catalog.tsx": `import './features-web.tsx';`,
    "features-web.tsx": `import './features/send-to-thread/web.tsx';`,
    "features/send-to-thread/web.tsx": `import '../../catalog.tsx';`,
  });
  assert.throws(() => checkArchitecture(root), {
    message: "Runtime import cycle: catalog.tsx -> features-web.tsx -> features/send-to-thread/web.tsx -> catalog.tsx",
  });
});

test("multiple runtime paths to the same module are allowed without a cycle", (t) => {
  checkArchitecture(
    fixture(t, {
      "catalog.tsx": `import './features-web.tsx'; import './extra.ts';`,
      "extra.ts": `import './features-web.tsx';`,
      "features-web.tsx": `import './features/send-to-thread/web.tsx';`,
      "features/send-to-thread/web.tsx": "",
    }),
  );
});

test("a shorter cycle through the same bridge is forbidden", (t) => {
  const root = fixture(t, {
    "catalog.tsx": `import './features-web.tsx';`,
    "features-web.tsx": `export * from './catalog.tsx';`,
  });
  assert.throws(() => checkArchitecture(root), {
    message: "Runtime import cycle: catalog.tsx -> features-web.tsx -> catalog.tsx",
  });
});
