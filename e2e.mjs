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
const requests=[];
let failed=false;
const failTitle=process.env.FAIL_TITLE==='1';
const provider=http.createServer(async(req,res)=>{
  let body='';
  for await(const part of req)body+=part;
  const {model}=JSON.parse(body||'{}');
  const title=body.includes('word thread title');
  if(!title)requests.push(JSON.parse(body));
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
  // Hold a real streamed turn open until Stop cancels it.
  if(!title&&JSON.stringify(requests.at(-1).messages.at(-1)).includes('Stop fixture')){
    write({role:'assistant',content:'Waiting for interruption'});
    return;
  }
  if(!title&&body.includes('Check earlier context')&&requests.at(-1).messages.at(-1).role==='user'){
    const code='return await tools.pi__context__tools__read({mode:"tail",count:6})';
    write({role:'assistant',tool_calls:[{index:0,id:'call_history',type:'function',
      function:{name:'codemode',arguments:JSON.stringify({code})}}]});
    write({},'tool_calls');
    res.end('data: [DONE]\n\n');
    return;
  }
  write({role:'assistant',content:title?'Generated topic '+calls.length:'Synthetic reply '+calls.length+(calls.length===1?' **bold** [label](https://example.invalid/)\n### Heading\n'+' sample'.repeat(60):'')});
  write({},'stop');
  res.end('data: [DONE]\n\n');
});
let browser,started=false,phase='setup';
try{
  fs.mkdirSync(plugin);
  fs.mkdirSync(state);
  fs.cpSync('features',join(plugin,'features'),{recursive:true});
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
  const language=page.locator('[data-pithreads-language]');
  const automatic=page.locator('[data-pithreads-auto]');
  const ownerRow=page.locator('[data-pithreads-settings]');
  const group=page.locator('[data-things-this-pi]');
  const personal=async()=>{
    await page.locator('[data-account]').click();
    await page.locator('[data-me-section="pi-threads"]').click();
    await language.waitFor();
  };
  const closePersonal=async()=>{
    await page.locator('[data-me-close]').click();
    await language.waitFor({state:'detached'});
  };
  phase='native settings before first thread';
  await page.locator('[data-coding-pi-settings]').click();
  await group.locator('[data-pithreads-settings]').click();
  await language.filter({hasText:'English'}).waitFor();
  assert.equal(await automatic.getAttribute('aria-checked'),'true');
  await language.click();
  await page.locator('[data-pick-option="pt-BR"]').click();
  await page.keyboard.press('Escape');
  await language.waitFor({state:'detached'});
  await personal();
  await language.filter({hasText:'Português'}).waitFor();
  await language.click();
  await page.locator('[data-pick-option="en"]').click();
  await closePersonal();
  await ownerRow.filter({hasText:'English'}).waitFor();
  await page.locator('[data-coding-pi-settings]').click();
  phase='send main message';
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
  assert.equal(await header.getByRole('button').count(),2);
  const origin=page.locator('[data-pi-threads-slot="origin"]');
  const original=page.locator('[data-transcript]').last().locator('[data-transcript-answer="final"]').first();
  await origin.getByText('Show more').waitFor();
  const preview=await origin.locator('[dir=auto]').innerText();
  assert.match(preview,/bold label/);
  assert.doesNotMatch(preview,/\*\*|###|example\.invalid/);
  assert.equal(await original.isVisible(),false);
  assert.equal(await page.locator('[data-transcript]').last().locator('[data-transcript-user]:visible').count(),0);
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
    await personal();
    assert.equal(await automatic.getAttribute('aria-checked'),'false');
    assert.deepEqual(calls,['sample-a','sample-a']);
    await closePersonal();
    await button('Thread options').click();
    await action('Generate AI title').click();
    await button('Confirm and generate').click();
  }
  await slot('rail').filter({hasText:'Generated topic 3'}).waitFor();
  await slot('answer').filter({hasText:'2 replies'}).waitFor();
  phase='request context';
  const branchBody=JSON.stringify(requests[1].messages);
  assert.ok(branchBody.includes('This is a side thread')&&branchBody.includes('pi__context__tools__read'));
  assert.ok(branchBody.includes('Synthetic reply 1')&&branchBody.includes('First branch'));
  assert.ok(!branchBody.includes('Example question'));
  assert.ok(!JSON.stringify(requests[0].messages).includes('This is a side thread'));
  phase='model switch';
  await page.locator('button[aria-label="Model"]').first().click();
  phase='search models';
  await page.getByText('Search models',{exact:false}).first().waitFor();
  await page.getByRole('option').filter({hasText:'sample-b'}).click();
  phase='wait model B';
  await page.locator('button[aria-label="Model"]').filter({hasText:'sample-b'}).waitFor();
  await page.waitForTimeout(600);
  phase='send second';
  await send(editors.nth(1),'Second message');
  phase='second reply';
  await slot('answer').filter({hasText:'4 replies'}).waitFor();
  assert.deepEqual(calls,['sample-a','sample-a','sample-a','sample-b']);
  assert.ok(!JSON.stringify(requests[2].messages).includes('Example question'));
  assert.ok(JSON.stringify(requests[2].messages).includes('First branch'));
  phase='open preferences';
  await personal();
  if(!failTitle&&await automatic.getAttribute('aria-checked')==='true')await automatic.click();
  phase='language and human source';
  await language.click();
  await page.locator('[data-pick-option="pt-BR"]').click();
  await closePersonal();
  await button('Opções da thread').waitFor();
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
    await personal();
    await automatic.click();
    await closePersonal();
  }
  phase='return to answer branch';
  await slot('rail').filter({hasText:'Generated topic 3'}).click();
  await waitText(page.locator('[data-transcript]').last(),'Second message');
  await origin.getByText('Mostrar mais').waitFor();
  phase='on-demand context';
  const start=requests.length;
  await send(editors.nth(1),'Check earlier context');
  await slot('answer').filter({hasText:'6 respostas'}).waitFor();
  assert.equal(requests.length,start+2);
  assert.ok(!JSON.stringify(requests[start].messages).includes('Example question'));
  const quoted=requests[start+1].messages.find(m=>m.role==='tool');
  assert.ok(quoted&&JSON.stringify(quoted).includes('Example question'));
  assert.ok(!JSON.stringify(quoted).includes('Other branch'));
  console.log('OK: focused provider payload, earlier context only after native read');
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
  const focusedOptions=()=>header.locator('button:focus[aria-label="Opções da thread"]').waitFor();
  await field.fill('Unsaved draft');
  await field.press('Control+a');
  await page.emulateMedia({colorScheme:'dark'});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.deepEqual(await field.evaluate(el=>[document.activeElement===el,el.value,el.selectionStart,el.selectionEnd]),[true,'Unsaved draft',0,13]);
  await field.press('Escape');
  await focusedOptions();
  await page.emulateMedia({colorScheme:'light'});
  await button('Opções da thread').click();
  await action('Renomear').click();
  await field.fill('Renamed branch');
  await field.press('Enter');
  await slot('rail').filter({hasText:'Renamed branch'}).waitFor();
  await focusedOptions();
  await page.locator('[aria-current=page][title="Renamed branch"]').waitFor();
  phase='manual title menu';
  await button('Opções da thread').click();
  await action('Renomear').waitFor();
  await action('Ver origem').waitFor();
  assert.equal(await action('Gerar título com IA').count(),0);
  await page.mouse.click(10,10);
  await action('Renomear').waitFor({state:'hidden'});
  phase='back to thread list';
  await button('Voltar para threads').click();
  phase='independent thread';
  await button('A partir de mensagem').click();
  await page.getByText('Escolha uma mensagem da conversa principal').waitFor();
  await button('Voltar para threads').click();
  const beforeNew=requests.length;
  await header.getByRole('button',{name:'Nova thread'}).click();
  await editors.nth(1).waitFor();
  const firstDraft=await page.locator('[data-pi-threads-conversation] [data-transcript]').getAttribute('data-transcript');
  await button('Voltar para threads').click();
  await header.getByRole('button',{name:'Nova thread'}).click();
  await page.locator('[data-pi-threads-conversation] [data-transcript="'+firstDraft+'"]').waitFor({state:'detached'});
  await editors.nth(1).waitFor();
  await page.waitForFunction(()=>document.querySelector('[data-pi-threads-conversation] [contenteditable=true]')===document.activeElement);
  assert.equal(requests.length,beforeNew);
  const side=page.locator('[data-pi-threads-conversation]');
  assert.equal(await side.locator('[data-transcript-user]:visible,[data-transcript-answer]:visible').count(),0);
  const meter=side.locator('[data-thread-meter]');
  await meter.getByText('Início sem mensagens do principal').click();
  await meter.getByText(/≈ 0 .*tokens/).waitFor();
  await meter.locator('button').click();
  await send(editors.nth(1),'Independent idea');
  await side.locator('[data-transcript-answer="final"]:visible').waitFor();
  await meter.locator('button').click();
  await meter.getByText(/≈ [1-9].*tokens/).waitFor();
  await meter.getByText(/Tokens livres estimados/).waitFor();
  await meter.locator('button').click();
  assert.equal(requests.length,beforeNew+1);
  const independent=JSON.stringify(requests[beforeNew].messages);
  assert.ok(independent.includes('Independent idea')&&!/Example question|Synthetic reply 1|First branch/.test(independent));
  assert.equal(await page.locator('[data-transcript]').first().getByText('Independent idea').count(),0);
  await button('Opções da thread').click();
  await action('Renomear').waitFor();
  assert.equal(await action('Ver origem').count(),0);
  await page.keyboard.press('Escape');
  await button('Voltar para threads').click();
  console.log('OK: independent thread, focus, isolated transcript and model');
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
  await personal();
  await language.filter({hasText:'Português'}).waitFor();
  assert.equal(await automatic.getAttribute('aria-checked'),'false');
  await closePersonal();
  phase='direct thread sends';
  const initialRequests=requests.length;
  const direct=page.locator('[data-thread-send]');
  const control=page.locator('[data-thread-control]');
  assert.equal(await control.count(),1);
  assert.equal(await control.getAttribute('title'),'Abrir threads');
  const size=await control.boundingBox();
  await editors.first().fill('Test draft');
  await direct.waitFor();
  assert.equal(await direct.getAttribute('title'),'Enviar para uma thread');
  assert.equal((await direct.boundingBox()).width,size.width);
  await editors.first().fill('');
  await direct.waitFor({state:'detached'});
  assert.equal(await control.getAttribute('title'),'Abrir threads');
  for(const name of ['A1','A2','A3']){
    await editors.first().fill('Task '+name);
    await direct.click();
    await page.waitForFunction(()=>!document.querySelector('[contenteditable=true]').textContent.trim());
    await direct.waitFor({state:'detached'});
    await page.locator('[data-thread-task]').filter({hasText:'Task '+name}).waitFor();
  }
  await page.waitForFunction(()=>document.querySelectorAll('[data-thread-task]').length===3);
  await send(editors.first(),'Fourth normal input');
  const taskLinks=page.locator('[data-row-key]').filter({has:page.locator('[data-thread-task]')}).locator('button[data-populated=true]');
  await taskLinks.nth(2).waitFor();
  await slot('answer').nth(1).waitFor();
  assert.equal(requests.length,initialRequests+4);
  for(const name of ['A1','A2','A3']){
    const matching=requests.slice(initialRequests).filter(r=>JSON.stringify(r.messages).includes('Task '+name));
    assert.equal(matching.length,1);
    assert.ok(JSON.stringify(matching[0].messages).includes('side thread'));
  }
  console.log('OK: direct A1/A2/A3 and normal fourth send');
  phase='remove';
  cli('plugin','remove',plugin);
  await page.locator('[data-pi-threads-slot]').first().waitFor({state:'detached'});
  assert.equal(await origin.count(),0);
  await page.locator('[data-transcript-user]').first().waitFor();
  phase='reinstall';
  cli('plugin','install',plugin,'--yes');
  await slot('rail').filter({hasText:'Renamed branch'}).waitFor();
  await taskLinks.nth(2).waitFor();
  assert.equal(await slot('user').count(),5);
  assert.equal(await slot('answer').count(),2);
  await taskLinks.nth(1).click();
  await waitText(page.locator('[data-pi-threads-conversation]'),'Task A2');
  assert.doesNotMatch(await page.locator('[data-pi-threads-conversation]').innerText(),/Task A[13]/);
  phase='concurrent main and thread runs';
  const mainStop=page.locator('[data-composer-stop]').first();
  const threadStop=side.locator('[data-composer-stop]');
  await send(editors.first(),'Stop fixture main');
  await mainStop.waitFor();
  await send(editors.nth(1),'Stop fixture thread');
  await threadStop.waitFor();
  await page.getByText('Waiting for interruption',{exact:false}).nth(1).waitFor();
  phase='stop thread';
  await threadStop.click();
  await threadStop.waitFor({state:'hidden'});
  await side.getByText('Stopped',{exact:true}).last().waitFor();
  assert.doesNotMatch(await side.innerText(),/is not a function/);
  assert.equal(await mainStop.isVisible(),true);
  console.log('OK: thread Stop leaves the main run active');
  await mainStop.click();
  await mainStop.waitFor({state:'hidden'});
  const nextReply=calls.length+1;
  await send(editors.nth(1),'Corrected instruction');
  await waitText(side,'Synthetic reply '+nextReply);
  console.log('OK: thread Stop and corrected follow-up');
  phase='settings after reinstall';
  await page.locator('[data-coding-pi-settings]').click();
  await ownerRow.click();
  await language.filter({hasText:'Português'}).waitFor();
  assert.equal(await automatic.getAttribute('aria-checked'),'false');
  await page.keyboard.press('Escape');
  await language.waitFor({state:'detached'});
  const settingsUrl=page.url();
  const pluginSwitch=page.getByRole('switch',{name:'Pi Threads',exact:true});
  for(const on of [false,true]){
    phase=on?'re-enable plugin':'disable plugin';
    await page.locator('[data-chrome-plugins-row]').click();
    await pluginSwitch.click();
    await page.locator('[data-chrome-plugin][aria-checked="'+on+'"]').and(pluginSwitch).waitFor();
    await page.goto(settingsUrl);
    await group.waitFor();
    if(on)await ownerRow.filter({hasText:'Português'}).waitFor();
    else{
      assert.equal(await ownerRow.count(),0);
      await page.locator('[data-account]').click();
      await page.locator('[data-me-section="preferences"]').waitFor();
      assert.equal(await page.locator('[data-me-section="pi-threads"]').count(),0);
      await closePersonal();
    }
  }
  assert.deepEqual(errors,[]);
  console.log('OK: shared native settings, live language, disable, re-enable and retained preferences');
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
