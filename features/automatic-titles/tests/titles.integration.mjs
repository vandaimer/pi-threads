import assert from 'node:assert/strict';

export default async function({plugin,open,main,original,ctx,db,write,models,answer,draft}){
  const {suggest}=await import(plugin+'/features/automatic-titles/worker.ts');
  const {listThreads,renameThread}=await import(plugin+'/index-worker.ts');
  const {threadFor}=await import(plugin+'/fork.ts');
  const parent=String(main.id),list=()=>listThreads(open,parent,ctx);
  async function create(text){
    const at=(await write('Root')).id;
    const id=await db.commit(tx=>threadFor(tx,main.id,at),ctx);
    const child=await db.conversation(id,ctx);
    await (await child.submit(draft(text),ctx)).wait(ctx);
    return String(id);
  }
  const key=await create('Hello\n world');
  await original.configure({model:{provider:'other',modelId:'B'}},ctx);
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
  assert.equal((await list())[0].titleFailed,true);
  assert.equal(titles[0].model.id,'B');
  assert.deepEqual(JSON.parse(titles[0].input.messages[0].content),{root:'Root',first:'Hello world'});
  assert.equal(titles[0].options.maxRetries,0);
  assert.equal((await list())[0].title,'Hello world');
  response=()=>({...answer,content:[{type:'text',text:'“Generated title”'}]});
  assert.equal(await ask(false),true);
  assert.equal((await list())[0].title,'Generated title');
  assert.equal((await list())[0].unnamed,false);
  assert.equal(await ask(false),false);
  assert.equal(titles.length,2);
  const second=await create('Next');
  const started=Promise.withResolvers(),pending=Promise.withResolvers();
  response=()=>{started.resolve();return pending.promise};
  const slow=suggest(open,parent,String(second),true,ctx);
  await started.promise;
  assert.equal((await list())[0].unnamed,false);
  await renameThread(open,parent,String(second),'Chosen name',ctx);
  pending.resolve({...answer,content:[{type:'text',text:'Late title'}]});
  assert.equal(await slow,false);
  assert.equal(await suggest(open,parent,String(second),false,ctx),false);
  assert.equal(titles.length,3);
  assert.equal((await list())[0].title,'Chosen name');
  console.log('OK: failed title recovery, no regeneration and manual rename wins');
  await original.configure({model:{provider:'local',modelId:'A'}},ctx);
  delete models.completeSimple;
}
