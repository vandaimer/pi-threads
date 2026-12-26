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
  for(const name of ['titles.ts','sync.ts','fork.ts','index-worker.ts','strings.ts','package.json']){
    cpSync(name,join(plugin,name));
  }
  symlinkSync(base+'/node_modules',join(tmp,'node_modules'),'dir');
  const {Harness,createRegistry}=await import(base+'/packages/durable/dist/index.js');
  const {openNodeSqliteStorage}=await import(base+'/packages/durable/dist/storage/sqlite/node.js');
  const {inputDraft}=await import(root+'/dist/plugins/harness/contract.js');
  const {threadFor}=await import(plugin+'/fork.ts');
  const {listThreads,renameThread,sources,excerpt}=await import(plugin+'/index-worker.ts');
  const {syncIdle}=await import(plugin+'/sync.ts');
  const {titleExtension,suggest}=await import(plugin+'/titles.ts');
  const registry=createRegistry();
  registry.install(titleExtension);
  const requests=[];
  const gate=Promise.withResolvers();
  const answer={role:'assistant',content:[{type:'thinking',thinking:'PRIVATE'},{type:'text',text:'Answer'}],timestamp:Date.now(),api:'fixture',provider:'local',model:'A',stopReason:'stop',usage:{input:0,output:0,cacheRead:0,cacheWrite:0,totalTokens:0,cost:{input:0,output:0,cacheRead:0,cacheWrite:0,total:0}}};
  const models={getAuth:()=>null,getModel:(provider,id)=>({provider,id,api:'fixture',contextWindow:64000,maxTokens:4000,reasoning:true,cost:{input:0,output:0,cacheRead:0,cacheWrite:0},input:['text']}),streamSimple(model){requests.push([model.provider,model.id]);
    return {async *[Symbol.asyncIterator](){await gate.promise},result(){return {...answer,provider:model.provider,model:model.id,timestamp:Date.now()}}};
  }};
  const boot=async()=>Harness.open(await openNodeSqliteStorage(tmp+'/index.db'),{models,registry},ctx);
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
    assert.equal(await excerpt(open,parent,key,ctx),'');
    await assert.rejects(excerpt(open,parent,String(generic.id),ctx));
    const rename=title=>renameThread(open,parent,key,title,ctx);
    assert.deepEqual(await list(),[]);
    await assert.rejects(renameThread(open,parent,String(generic.id),'No',ctx));
    await assert.rejects(rename('   '));
    await assert.rejects(rename('x'.repeat(121)));
    const busy=await thread.submit(draft('Hello\n world'),ctx);
    const last=await h.commit(tx=>tx.latestEntryId(id),ctx);
    assert.deepEqual(await list(),[{conversation:key,parent,at,manual:false,title:'Hello world',count:1,busy:true,answeredAt:0,last}]);
    const sync=target=>h.commit(tx=>syncIdle(tx,main.id,target),ctx);
    const next={model:{provider:'other',modelId:'B'},thinkingLevel:'high'};
    await main.configure(next,ctx);
    assert.equal(await sync(id),'busy');
    assert.equal((await thread.agent(ctx)).model.modelId,'A');
    const queued=await thread.submit({...draft('Queued'),whenBusy:'followUp'},ctx);
    assert.equal(await sync(id),'busy');
    gate.resolve();
    for(const result of await Promise.all([run.wait(ctx),busy.wait(ctx),queued.wait(ctx)]))assert.equal(result.status,'done');
    assert.deepEqual(requests.at(-1),['local','A']);
    const [item]=await list();
    assert.ok(item.answeredAt>=answer.timestamp);assert.equal(item.count,4);assert.equal(item.busy,false);
    assert.equal((await thread.agent(ctx)).model.modelId,'A');
    assert.equal(await sync(generic.id),'unrelated');
    assert.equal(await sync(main.id),'unrelated');
    assert.equal(await sync(id),'updated');
    assert.equal(await sync(id),'unchanged');
    assert.equal((await thread.agent(ctx)).thinkingLevel,'high');
    const probe=await thread.submit(draft('Probe'),ctx);
    assert.equal((await probe.wait(ctx)).status,'done');
    assert.deepEqual(requests.at(-1),['other','B']);
    const [updated]=await list();
    assert.equal(updated.count,6);
    console.log('OK: no implicit sync, busy deferred, unrelated fork excluded, idle sync, next model request');
    const titles=[];
    const ask=(auto=true)=>suggest(open,parent,key,auto,ctx);
    let response=()=>{throw Error('offline')};
    models.completeSimple=async(model,input,options)=>{
      titles.push({model,input,options});
      return response();
    };
    assert.equal(await ask(),false);
    assert.equal(await ask(),false);
    assert.equal(titles.length,1);
    assert.equal(titles[0].model.id,'B');
    assert.deepEqual(JSON.parse(titles[0].input.messages[0].content),{root:'Root',first:'Hello world'});
    assert.equal(titles[0].options.maxRetries,0);
    assert.equal((await list())[0].title,'Hello world');
    response=()=>({...answer,content:[{type:'text',text:'“Generated title”'}]});
    assert.equal(await ask(false),true);
    assert.equal((await list())[0].title,'Generated title');
    const started=Promise.withResolvers(),pending=Promise.withResolvers();
    response=()=>{started.resolve();return pending.promise};
    const slow=ask(false);
    await started.promise;
    await rename('  New\n title ');
    pending.resolve({...answer,content:[{type:'text',text:'Late title'}]});
    assert.equal(await slow,false);
    assert.equal(await ask(false),false);
    assert.equal(titles.length,3);
    assert.equal((await list())[0].title,'New title');
    console.log('OK: bounded title input, no automatic retry, explicit generation and manual rename wins');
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
    assert.deepEqual(rows[1],{...updated,title:'New title',manual:true});
    const restored=await open.durable.conversation(id,ctx);
    assert.deepEqual((await restored.agent(ctx)).model,next.model);
    assert.equal((await restored.agent(ctx)).thinkingLevel,'high');
    console.log('OK: synchronized model and thinking persisted across SQLite reopen');
    const original=await open.durable.conversation(main.id,ctx);
    await original.configure({model:{provider:'local',modelId:'A'},thinkingLevel:null},ctx);
    assert.equal(await open.durable.commit(tx=>syncIdle(tx,main.id,id),ctx),'updated');
    assert.equal((await restored.agent(ctx)).thinkingLevel,(await original.agent(ctx)).thinkingLevel);
    assert.equal((await restored.agent(ctx)).model.modelId,'A');
    console.log('OK: queued work retained old model; idle sync returned to A and cleared thinking');
    console.log('OK: index, pagination, busy status, ordering, fork and inheritance exclusions, clean excerpts, titles and SQLite reopen.');
  } finally {gate.resolve();await open.durable.close(ctx)}
} finally {rmSync(tmp,{recursive:true,force:true})}
