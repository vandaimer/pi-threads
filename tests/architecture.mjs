import {globSync,readFileSync} from 'node:fs';
import {join,relative,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const bridges=new Set(['features-contract.ts','features-web.tsx','features-worker.ts']);

// Both checks need the same edges, but only boundaries count type-only clauses.
function typeOnly(clause){
  if(clause[0]==='type')return clause.length>1&&clause[1]!==',';
  if(clause[0]!=='{'||clause.length===2)return false;
  // Every binding must have a type modifier. `type as T` renames a value.
  for(let i=1;i<clause.length-1;){
    if(clause[i]!=='type'||clause[i+1]===','||clause[i+1]==='}')return false;
    i+=2;
    if(clause[i]==='as')i+=2;
    if(clause[i]==='}')return true;
    if(clause[i++]!==',')return false;
  }
  return true;
}

// Keep quoted tokens intact: examples inside comments and strings aren't edges.
function* specifiers(source){
  const tokens=/\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|`(?:\\[\s\S]|[^`\\])*`|[\w$]+|\S/g;
  let previous,before,clause;
  for(const [token] of source.matchAll(tokens)){
    if(token.startsWith('//')||token.startsWith('/*'))continue;
    const dynamic=before==='import'&&previous==='(';
    if(dynamic||previous==='import'||previous==='from'){
      const quote=token[0];
      if(quote==="'"||quote==='"'||(dynamic&&quote==='`'&&!token.includes('${')))
        yield {specifier:token.slice(1,-1),types:previous==='from'&&typeOnly(clause?.slice(0,-1)??[])};
    }
    if(token==='import'||token==='export')clause=[];
    else if(token===';'||previous==='from')clause=undefined;
    else clause?.push(token);
    before=previous;
    previous=token;
  }
}

function feature(path){
  const [folder,name]=path.split('/');
  return folder==='features'?name:undefined;
}

// Temporary until step 5. Every other simple cycle omits at least one of
// these edges, so it survives at least one pass (even with shared nodes).
const known=['catalog.tsx','features-web.tsx','features/send-to-thread/web.tsx','catalog.tsx'];
function checkCycles(graph){
  for(let i=1;i<known.length;i++){
    const done=new Set(),active=new Set();
    function visit(from){
      if(done.has(from))return;
      if(active.has(from)){
        const path=[...active];
        throw new Error('Runtime import cycle: '+[...path.slice(path.indexOf(from)),from].join(' -> '));
      }
      active.add(from);
      for(const to of graph.get(from)){
        if(from===known[i-1]&&to===known[i])continue;
        visit(to);
      }
      active.delete(from);
      done.add(from);
    }
    for(const from of graph.keys())visit(from);
  }
}

export function checkArchitecture(root=process.cwd()){
  const violations=[];
  // Match the production sources in tsconfig.json, not feature test fixtures.
  const graph=new Map();
  for(const path of globSync(['*.{ts,tsx}','features/**/*.{ts,tsx}'],{cwd:root}).sort()){
    const from=path.split(sep).join('/');
    if(!from.includes('/tests/'))graph.set(from,new Set());
  }
  for(const [from,edges] of graph){
    const file=join(root,from);
    for(const {specifier,types} of specifiers(readFileSync(file,'utf8'))){
      if(!/^\.\.?\//.test(specifier))continue;
      const target=fileURLToPath(new URL(specifier,pathToFileURL(file)));
      const to=relative(root,target).split(sep).join('/');
      if(!types&&graph.has(to))edges.add(to);
      if(!bridges.has(from)&&feature(to)&&feature(to)!==feature(from))violations.push(`${from} -> ${to}`);
    }
  }
  if(violations.length)throw new Error('Forbidden feature dependencies:\n'+violations.join('\n'));
  checkCycles(graph);
}
