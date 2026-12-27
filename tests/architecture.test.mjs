import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import test from 'node:test';
import {checkArchitecture} from './architecture.mjs';

function fixture(t,files){
  const root=mkdtempSync(join(tmpdir(),'threads-architecture-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const [path,source] of Object.entries(files)){
    const file=join(root,path);
    mkdirSync(dirname(file),{recursive:true});
    writeFileSync(file,source);
  }
  return root;
}

test('root bridges, shared core and same-feature imports are allowed',t=>{
  const root=fixture(t,{
    'features-contract.ts':`export type {A} from './features/a/types.ts';`,
    'features-worker.ts':`import './features/a/worker.ts';`,
    'features-web.tsx':`import {View} from './features/a/web.tsx';`,
    'features/a/nested/web.tsx':`import '../../../contract.ts'; import '../types.ts';`,
    'features/a/tests/example.ts':`import '../../b/private.ts';`,
    'web.tsx':`import './features-web.tsx';
      // import './features/a/web.tsx';
      /* export * from './features/a/types.ts'; */
      const example="import('./features/a/worker.ts')";
      const docs=\`export * from './features/a/types.ts'\`;`,
  });
  checkArchitecture(root);
});

test('core cannot bypass bridges, including type imports and re-exports',t=>{
  const root=fixture(t,{
    'contract.ts':`import type {A} /* note */ from\n "./features/a/types.ts";`,
    'web.tsx':`export * as ui from './other/../features/a/web.tsx';`,
    'worker.ts':`import './features/a/worker.ts';`,
  });
  assert.throws(()=>checkArchitecture(root),{message:`Forbidden feature dependencies:
contract.ts -> features/a/types.ts
web.tsx -> features/a/web.tsx
worker.ts -> features/a/worker.ts`});
});

test('nested feature files cannot dynamically import a sibling, even under a bridge name',t=>{
  const root=fixture(t,{
    'features/a/nested/features-worker.ts':`const load=()=>import(/* lazy */ \`../../b/./worker.ts?raw\`);`,
  });
  assert.throws(()=>checkArchitecture(root),/features\/a\/nested\/features-worker\.ts -> features\/b\/worker\.ts/);
});

test('feature code cannot re-export or lazy-load another feature',t=>{
  const root=fixture(t,{
    'features/a/web.tsx':`export type {B} from '../b/types.ts';
      const load=()=>import('../../features/b/web.tsx');`,
  });
  assert.throws(()=>checkArchitecture(root),{message:`Forbidden feature dependencies:
features/a/web.tsx -> features/b/types.ts
features/a/web.tsx -> features/b/web.tsx`});
});
