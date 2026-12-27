import {globSync,readFileSync} from 'node:fs';
import {join,relative,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const bridges=new Set(['features-contract.ts','features-web.tsx','features-worker.ts']);

// Scan literal ESM edges without loading the plugin or stripping type imports.
// Keep quoted tokens intact: examples inside comments and strings aren't edges.
function* specifiers(source){
  const tokens=/\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|`(?:\\[\s\S]|[^`\\])*`|[\w$]+|\S/g;
  let previous,before;
  for(const [token] of source.matchAll(tokens)){
    if(token.startsWith('//')||token.startsWith('/*'))continue;
    const dynamic=before==='import'&&previous==='(';
    if(dynamic||previous==='import'||previous==='from'){
      const quote=token[0];
      if(quote==="'"||quote==='"'||(dynamic&&quote==='`'&&!token.includes('${')))
        yield token.slice(1,-1);
    }
    before=previous;
    previous=token;
  }
}

function feature(path){
  const [folder,name]=path.split('/');
  return folder==='features'?name:undefined;
}

export function checkArchitecture(root=process.cwd()){
  const violations=[];
  // Match the production sources in tsconfig.json, not feature test fixtures.
  for(const path of globSync(['*.{ts,tsx}','features/**/*.{ts,tsx}'],{cwd:root}).sort()){
    const from=path.split(sep).join('/');
    if(bridges.has(from)||from.includes('/tests/'))continue;
    const file=join(root,path);
    for(const specifier of specifiers(readFileSync(file,'utf8'))){
      if(!/^\.\.?\//.test(specifier))continue;
      const target=fileURLToPath(new URL(specifier,pathToFileURL(file)));
      const to=relative(root,target).split(sep).join('/');
      if(feature(to)&&feature(to)!==feature(from))violations.push(`${from} -> ${to}`);
    }
  }
  if(violations.length)throw new Error('Forbidden feature dependencies:\n'+violations.join('\n'));
}
