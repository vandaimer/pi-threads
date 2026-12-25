// Contributor-only tests against an unmodified Pi Roam distribution.
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempSync,rmSync,cpSync,symlinkSync,realpathSync,readFileSync} from 'node:fs';

if(!process.env.PI_ROAM_ROOT)throw Error('Set PI_ROAM_ROOT to the distribution containing apps/roam and packages.');
const base=realpathSync(process.env.PI_ROAM_ROOT),root=join(base,'apps/roam');
const version=JSON.parse(readFileSync(join(root,'package.json'),'utf8')).version;
const {BACKGROUND_CONTEXT:ctx}=await import(base+'/packages/chord/dist/context/index.js');
const {builtFacet,pluginFacet}=await import(root+'/dist/src/api/v1/testing/plugin-facet.js');
const {WEB_MODULES}=await import(root+'/dist/src/web/web-modules.js');
const {stage}=await import(root+'/dist/src/plugin-sources/staging.js');
const {KINDS}=await import(root+'/dist/src/app.js');
const tmp=mkdtempSync(join(tmpdir(),'threads-test-'));
try {
  const preview=await stage(process.cwd(),undefined,{
    version,kinds:Object.keys(KINDS),hostPackages:new Set(['@earendil-works/pi-roam','react','react-dom']),
    home:tmp,copies:tmp,roots:[],pluginDirs:[],admits:()=>true,against:{revision:0},
    stateOf:()=> 'on',tools:new Map(),log:console.log,
  },ctx);
  assert.equal(preview.kind,'staged',preview.why);
  assert.deepEqual(preview.warnings,[]);
  assert.deepEqual(preview.plugins.map(p=>p.facets),[['web','worker']]);
  await pluginFacet('.','worker',ctx);
  await builtFacet('.','web',WEB_MODULES,ctx);
  console.log('OK: source preview, worker and web facets');
  const plugin=join(tmp,'source');
  for(const name of ['fork.ts','index-worker.ts','strings.ts','package.json']){
    cpSync(name,join(plugin,name));
  }
  symlinkSync(base+'/node_modules',join(tmp,'node_modules'),'dir');
  const {Harness,createRegistry}=await import(base+'/packages/durable/dist/index.js');
  const {openNodeSqliteStorage}=await import(base+'/packages/durable/dist/storage/sqlite/node.js');
  const {inputDraft}=await import(root+'/dist/plugins/harness/contract.js');
  const {threadFor}=await import(plugin+'/fork.ts');
  const {listThreads,renameThread,sources}=await import(plugin+'/index-worker.ts');
  const gate=Promise.withResolvers();
  const answer={role:'assistant',content:[{type:'thinking',thinking:'PRIVATE'},{type:'text',text:'Answer'}],timestamp:Date.now(),api:'fixture',provider:'local',model:'A',stopReason:'stop',usage:{input:0,output:0,cacheRead:0,cacheWrite:0,totalTokens:0,cost:{input:0,output:0,cacheRead:0,total:0}}};
  const models={getAuth:()=>null,getModel:(provider,id)=>({provider,id,api:'fixture',contextWindow:64000,maxTokens:4000,input:['text']}),streamSimple(){
    return {async *[Symbol.asyncIterator](){await gate.promise},result(){return answer}};
  }};
  const boot=async()=>Harness.open(await openNodeSqliteStorage(tmp+'/index.db'),{models,registry:createRegistry()},ctx);
  const open={durable:await boot()};
  try {
    const h=open.durable,main=await h.root(ctx,{agent:{model:{provider:'local',modelId:'A'}}});
    const parent=String(main.id),list=()=>listThreads(open,parent,ctx);
    const draft=text=>inputDraft({kind:'person',name:'Fixture',person:'00000000-0000-7000-8000-000000000001'},text,
      [{mention:{},content:[{type:'text',text:'PRIVATE MENTION'}]}],undefined,{messages:1,text:'PRIVATE CHAT'});
    const branch=at=>h.commit(tx=>threadFor(tx,main.id,at),ctx);
    const run=await main.submit(draft('Root'),ctx);
    const at=await h.commit(tx=>tx.latestEntryId(main.id),ctx);
    const generic=await main.fork(at,{ownership:{kind:'ownerless'}},ctx);
    assert.deepEqual((await sources(open,parent,0,ctx)).items,[{at,assistant:false,text:'Root'}]);
    const [id,again]=await Promise.all([branch(at),branch(at)]);
    assert.equal(id,again);
    assert.notEqual(id,generic.id);
    const key=String(id),thread=await h.conversation(id,ctx);
    const rename=title=>renameThread(open,parent,key,title,ctx);
    assert.deepEqual(await list(),[]);
    await assert.rejects(renameThread(open,parent,String(generic.id),'No',ctx));
    await assert.rejects(rename('   '));
    await assert.rejects(rename('x'.repeat(121)));
    const busy=await thread.submit(draft('Hello\n world'),ctx);
    const last=await h.commit(tx=>tx.latestEntryId(id),ctx);
    assert.deepEqual(await list(),[{conversation:key,parent,at,title:'Hello world',count:1,busy:true,answeredAt:0,last}]);
    gate.resolve();await Promise.all([run.wait(ctx),busy.wait(ctx)]);
    const [item]=await list();
    assert.equal(item.answeredAt,answer.timestamp);assert.equal(item.count,2);assert.equal(item.busy,false);
    await rename('  New\n title ');
    const second=await branch(await h.commit(tx=>tx.latestEntryId(main.id),ctx));
    const other=await h.conversation(second,ctx);
    await (await other.submit(draft('x'.repeat(400)),ctx)).wait(ctx);
    await h.commit(async tx=>{
      const add=(target,content)=>tx.appendEntry(target,{kind:'pi.assistant',model:[{...answer,content}]});
      await add(generic.id,answer.content);
      await add(id,[{type:'text',text:'Step'},{type:'toolCall',id:'1',name:'test',arguments:{}}]);
      await add(id,[{type:'text',text:'  '}]);
      for(let i=0;i<101;i++) await add(second,answer.content);
    },ctx);
    await h.commit(async tx=>{
      for(let i=0;i<65;i++)await tx.appendEntry(main.id,{kind:'pi.assistant',model:[answer]});
    },ctx);
    const first=await sources(open,parent,0,ctx);
    assert.equal(first.items.length,60);
    assert.ok(first.next);
    const older=await sources(open,parent,first.next,ctx);
    assert.ok(older.items.every(row=>row.at<first.next));
    assert.equal(older.items.at(-1).at,at);
    assert.equal(older.next,0);
    const cached=await list();
    await h.close(ctx);open.durable=await boot();
    const rows=await list();
    assert.deepEqual(rows,cached);
    assert.equal(rows.length,2);
    assert.equal(rows[0].count,103);assert.equal(rows[0].title,'x'.repeat(72));
    assert.deepEqual(rows[1],{...item,title:'New title'});
    console.log('OK: index, pagination, busy status, ordering, fork and inheritance exclusions, clean excerpts, titles and SQLite reopen.');
  } finally {gate.resolve();await open.durable.close(ctx)}
} finally {rmSync(tmp,{recursive:true,force:true})}
