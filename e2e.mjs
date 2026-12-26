// Contributor test only. No account, external model, real workspace or host edits.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const {chromium}=process.env.PLAYWRIGHT_ENTRY?await import(process.env.PLAYWRIGHT_ENTRY):await import('playwright');
const cliPath=join(process.env.PI_ROAM_ROOT,'apps/roam/dist/pi-roam.js');
const dir=fs.mkdtempSync(join(tmpdir(),'threads-e2e-'));
const state=join(dir,'state'),plugin=join(dir,'pithreads');
const env={HOME:dir,PATH:process.env.PATH,LANG:'en_US.UTF-8',npm_config_offline:'true'};
function cli(...args){
  const result=spawnSync(process.execPath,[cliPath,...args,'--dir',state],{
    env,cwd:dir,encoding:'utf8',timeout:45000
  });
  // CLI output can contain an owner sign-in link.
  if(result.status!==0)throw Error('Failed: '+args.slice(0,2).join(' '));
  return result.stdout;
}
const calls=[];
let failed=false;
const failTitle=process.env.FAIL_TITLE==='1';
const provider=http.createServer(async(req,res)=>{
  let body='';
  for await(const part of req)body+=part;
  const {model}=JSON.parse(body||'{}');
  const title=body.includes('word thread title');
  if(title&&failTitle&&!failed&&body.includes('Other branch')){
    failed=true;
    calls.push(model);
    res.writeHead(400,{'Content-Type':'application/json'});
    res.end(JSON.stringify({error:{message:'Simulated title failure'}}));
    return;
  }
  calls.push(model);
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const write=(delta,finish_reason=null)=>res.write('data: '+JSON.stringify({
    id:'test'+calls.length,object:'chat.completion.chunk',created:Math.floor(Date.now()/1000),model,
    choices:[{index:0,delta,finish_reason}]
  })+'\n\n');
  write({role:'assistant',content:title?'Generated topic '+calls.length:'Synthetic reply '+calls.length+(calls.length===1?' sample'.repeat(60):'')});
  write({},'stop');
  res.end('data: [DONE]\n\n');
});
let browser,started=false,phase='setup';
try{
  fs.mkdirSync(plugin);
  fs.mkdirSync(state);
  for(const name of fs.readdirSync('.'))if(/\.(tsx?|css|json|md)$/.test(name))
    fs.copyFileSync(name,join(plugin,name));
  await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
  fs.writeFileSync(join(state,'models.json'),JSON.stringify({providers:{fixture:{
    api:'openai-completions',baseUrl:'http://127.0.0.1:'+provider.address().port+'/v1',
    apiKey:'fixture',models:[{id:'sample-a'},{id:'sample-b'}]
  }}}));
  phase='start';
  const output=cli('start');
  started=true;
  const link=output.match(/https?:\/\/[^\s]+/)?.[0];
  assert.ok(link&&['127.0.0.1','localhost','[::1]'].includes(new URL(link).hostname));
  phase='install';
  cli('plugin','install',plugin,'--yes');
  browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true});
  const page=await browser.newPage({viewport:{width:1600,height:940}});
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',()=>errors.push(phase));
  const slot=kind=>page.locator('[data-pi-threads-slot="'+kind+'"] button');
  const editors=page.locator('[contenteditable=true]');
  const send=async(input,text)=>{
    await input.pressSequentially(text);
    await input.press('Enter');
  };
  const waitText=(locator,text)=>locator.filter({hasText:text}).waitFor();
  phase='main conversation';
  await page.goto(link);
  await page.getByText('Coding',{exact:true}).first().click();
  await send(editors.first(),'Example question'+' topic'.repeat(33));
  await slot('answer').click();
  phase='branch from answer';
  await editors.nth(1).waitFor();
  phase='one-time notice';
  const action=name=>page.getByRole('menuitem',{name,exact:true});
  const button=name=>page.getByRole('button',{name,exact:true}).last();
  phase='compact original answer';
  const header=page.locator('[data-pi-threads-header]');
  assert.equal(await header.locator('select').count(),0);
  assert.equal(await header.getByText('View original').count(),0);
  const origin=page.locator('[data-pi-threads-slot="origin"]');
  const original=page.locator('[data-transcript]').last().locator('[data-transcript-answer="final"]').first();
  await origin.getByText('Show more').waitFor();
  assert.equal(await original.isVisible(),false);
  assert.ok(await origin.locator('[dir=auto]').evaluate(node=>{
    const height=parseFloat(getComputedStyle(node).lineHeight);
    return node.scrollHeight>node.clientHeight&&node.clientHeight<=Math.ceil(3*height);
  }));
  assert.equal(await page.locator('[data-transcript]').first().locator('[data-transcript-answer="final"]').first().isVisible(),true);
  await origin.getByText('Show more').click();
  await original.waitFor();
  await origin.getByText('Show less').click();
  await original.waitFor({state:'hidden'});
  const disableFirst=process.env.DISABLE_FIRST==='1';
  await button(disableFirst?'Disable':'Got it').click();
  phase='automatic title';
  await send(editors.nth(1),'First branch');
  if(disableFirst){
    await slot('answer').filter({hasText:'2 replies'}).waitFor();
    await button('Thread settings').click();
    const toggle=page.getByLabel('Automatic AI titles',{exact:true});
    assert.equal(await toggle.isChecked(),false);
    assert.deepEqual(calls,['sample-a','sample-a']);
    await button('Thread settings').click();
    await button('Thread options').click();
    await action('Generate AI title').click();
    await button('Confirm and generate').click();
  }
  await slot('rail').filter({hasText:'Generated topic 3'}).waitFor();
  await slot('answer').filter({hasText:'2 replies'}).waitFor();
  phase='model switch';
  await page.locator('button[aria-label="Model"]').first().click();
  phase='search models';
  await page.getByText('Search models',{exact:false}).first().waitFor();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  phase='wait model B';
  await page.locator('button[aria-label="Model"]').filter({hasText:'sample-b'}).waitFor();
  await page.waitForTimeout(600);
  phase='send second';
  await send(editors.nth(1),'Second message');
  phase='second reply';
  await slot('answer').filter({hasText:'4 replies'}).waitFor();
  assert.deepEqual(calls,['sample-a','sample-a','sample-a','sample-b']);
  phase='open preferences';
  await button('Thread settings').click();
  if(!failTitle)await page.getByLabel('Automatic AI titles',{exact:true}).uncheck();
  phase='language and human source';
  await page.getByRole('combobox',{name:'Language'}).selectOption('pt-BR');
  await page.keyboard.press('Escape');
  await button('Configurações de threads').waitFor();
  await page.getByRole('combobox',{name:'Idioma'}).waitFor({state:'hidden'});
  assert.equal(await header.locator('select').count(),0);
  assert.ok((await header.boundingBox()).height<50);
  await slot('user').filter({hasText:'Responder em thread'}).click();
  phase='human branch ready';
  await page.waitForFunction(()=>document.querySelectorAll('[data-transcript]').length===2&&!document.querySelectorAll('[data-transcript]')[1].innerText.includes('First branch'));
  phase='compact original question';
  await origin.getByText('Mostrar mais').click();
  await page.locator('[data-transcript]').last().locator('[data-transcript-user]').first().waitFor();
  await origin.getByText('Mostrar menos').click();
  phase='human branch send';
  assert.equal(await button('Entendi').count(),0);
  await send(editors.nth(1),'Other branch');
  await slot('user').filter({hasText:'2 respostas'}).waitFor();
  phase=failTitle?'failed automatic title recovery':'disabled and manual generation';
  await page.waitForTimeout(500);
  const beforeManual=failTitle?6:5;
  assert.equal(calls.length,beforeManual);
  assert.equal(failed,failTitle);
  await button('Opções da thread').click();
  phase='manual menu item';
  await action('Gerar título com IA').click();
  phase='recover title confirmation';
  await button('Confirmar e gerar').click();
  phase='recovered title result';
  await slot('rail').filter({hasText:'Generated topic '+(beforeManual+1)}).waitFor();
  assert.equal(calls[beforeManual],'sample-b');
  if(failTitle){
    await button('Configurações de threads').click();
    await page.getByLabel('Títulos automáticos por IA',{exact:true}).uncheck();
    await button('Configurações de threads').click();
  }
  phase='return to answer branch';
  await slot('rail').filter({hasText:'Generated topic 3'}).click();
  await waitText(page.locator('[data-transcript]').last(),'Second message');
  await origin.getByText('Mostrar mais').waitFor();
  phase='rename';
  await button('Opções da thread').click();
  await action('Renomear').waitFor();
  await action('Ver origem').waitFor();
  assert.equal(await action('Gerar título com IA').count(),0);
  await page.keyboard.press('Escape');
  await action('Renomear').waitFor({state:'hidden'});
  await button('Opções da thread').click();
  await action('Renomear').click();
  const field=page.locator('input[maxlength="120"]').last();
  await field.fill('Renamed branch');
  await field.press('Enter');
  await slot('rail').filter({hasText:'Renamed branch'}).waitFor();
  phase='manual title menu';
  await button('Opções da thread').click();
  await action('Renomear').waitFor();
  await action('Ver origem').waitFor();
  assert.equal(await action('Gerar título com IA').count(),0);
  await page.mouse.click(10,10);
  await action('Renomear').waitFor({state:'hidden'});
  phase='back to thread list';
  await button('Voltar para threads').click();
  await button('Nova thread').waitFor();
  await page.getByRole('button',{name:/Renamed branch/}).last().click();
  await header.getByText('Renamed branch').waitFor();
  await waitText(page.locator('[data-transcript]').last(),'Second message');
  phase='cross-session navigation';
  await page.getByText('New',{exact:true}).first().click();
  await page.locator('[data-coding-session]').waitFor({state:'detached'});
  await send(editors.first(),'Another session');
  await slot('answer').waitFor();
  await page.reload();
  await slot('answer').waitFor();
  await slot('rail').filter({hasText:'Threads'}).first().click();
  await slot('rail').filter({hasText:'Renamed branch'}).click();
  await waitText(page.locator('[data-transcript]').last(),'Second message');
  await button('Configurações de threads').click();
  assert.equal(await page.getByLabel('Títulos automáticos por IA',{exact:true}).isChecked(),false);
  phase='remove';
  cli('plugin','remove',plugin);
  await page.locator('[data-pi-threads-slot]').first().waitFor({state:'detached'});
  assert.equal(await origin.count(),0);
  await page.locator('[data-transcript-user]').first().waitFor();
  phase='reinstall';
  cli('plugin','install',plugin,'--yes');
  await slot('rail').filter({hasText:'Renamed branch'}).waitFor();
  assert.equal(await slot('user').count(),1);
  assert.equal(await slot('answer').count(),1);
  assert.deepEqual(errors,[]);
  if(failTitle)console.log('OK: manual recovery from failed automatic title');
  console.log('OK: title notice, '+(disableFirst?'immediate opt-out':'automatic generation')+', manual titles, real install, both compact origins, model change, localization, rename, cross-session navigation, removal and reinstall');
}catch{
  console.error('E2E failed at '+phase);
  process.exitCode=1;
}finally{
  try{await browser?.close()}finally{
    provider.close();
    if(started)cli('stop');
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
