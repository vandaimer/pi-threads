import {defineFacet,uuidv7,Translations,type SessionId} from '@earendil-works/pi-roam/v1';
import type {ConversationKey} from '@earendil-works/pi-roam/v1/harness';
import {Mentions} from '@earendil-works/pi-roam/v1/mentions';
import {AgentConversation} from '@earendil-works/pi-roam/v1/sessions';
import {Popover,ArrowBackIcon,SettingsIcon,RefreshIcon,AddIcon,ReplyIcon,CheckIcon,CloseIcon,Menu,MoreHorizIcon,EditIcon,AutoAwesomeIcon,ChatBubbleIcon,plugin,useAction,useHeld,useMe} from '@earendil-works/pi-roam/v1/web';
import {useMainConversation} from '@earendil-works/pi-roam/v1/web/sessions';
import {composerPart,type ComposerButtonProps,SessionParts,sidePart,type SessionPartProps,type SidePartProps,Transcript,Composer,
  TranscriptDock,AttachDrop,type ComposerHandle,TranscriptEntryLink,useSessionSide} from '@earendil-works/pi-roam/v1/web/transcript';
import {useEffect,useRef,useState} from 'react';
import {threadsPlugin} from './plugin.ts';
import {Threads,type Source,type ThreadInfo} from './contract.ts';
import {useThreads} from './catalog.tsx';
import {type en,ptBR} from './strings.ts';
import {CodingRailSections} from '@earendil-works/pi-roam/v1/web/coding';
import {Origin} from './origin.tsx';
import {Inline,Rail,useSelection,useLanguage} from './inline.tsx';
import {useAutoTitles,enabled,setAutoTitles,claimNotice} from './preferences.ts';
import styles from './threads.module.css';

const messages=threadsPlugin.messages({en:{title:'Threads'}});
const pane=plugin('pithreads.core').sidePart<undefined>('threads');
const none=[] as const;
const viewFields=['view'] as const;
type Address=Pick<ThreadInfo,'conversation'|'at'>;
type Props={session:SessionId;main:ConversationKey;person:string};

function Control({where}:ComposerButtonProps){
  return where.session&&where.conversation
    ? <Header session={where.session} conversation={where.conversation}/> : null;
}

function Header(props:SessionPartProps){
  const main=useMainConversation(props.session);
  const side=useSessionSide();
  if(!side||main.kind!=='ready'||main.main!==props.conversation)return null;
  return <><Inline {...props} show={()=>side.open(pane)}/><button type="button" className={styles.trigger} onClick={()=>side.open(pane)}>Threads</button></>;
}

function Panel({session}:SidePartProps<undefined>){
  const main=useMainConversation(session);
  const me=useMe();
  if(main.kind!=='ready'||me?.kind!=='person')return null;
  return <Browser key={JSON.stringify([session,main.main,me.person])}
    session={session} main={main.main} person={me.person}/>;
}

function Browser({session,main,person}:Props){
  const [t,setLanguage]=useLanguage(person);
  const automatic=useAutoTitles(person);
  const [notice,setNotice]=useState(false);
  const [selected,select]=useState<Address>();
  const [picking,setPicking]=useState(false);
  const requested=useSelection(session,person);
  useEffect(()=>{if(requested){select(requested);setPicking(false)}},[requested]);
  const [before,setBefore]=useState(0);
  const [page,setPage]=useState<{items:readonly Source[];next:number}>();
  const [tick,reload]=useState(0);
  const catalog=useThreads(session);
  const hold=useHeld(Threads,{session},none);
  const can=hold.kind==='ready'?hold.held.can:undefined;
  const read=can?.read,send=can?.send;
  const load=useAction(read),branch=useAction(send);
  useEffect(()=>{
    if(!read||!picking)return;
    let active=true;
    setPage(undefined);
    void load.overlap(ctx=>read.sources({before},ctx)).then(result=>{
      if(active && result.kind==='done')setPage(result.value);
    });
    return ()=>{active=false};
  },[picking,read,before,tick,load.overlap]);
  function open(address:Address){
    select(address);
    setPicking(false);
  }
  async function choose(at:Source['at']){
    if(!send)return;
    const result=await branch.run(ctx=>send.branch({parent:main,at},ctx));
    if(result.kind==='done')open({conversation:result.value,at});
  }
  const item=catalog.items.find(i=>i.conversation===selected?.conversation);
  const configure=can?.configure;
  const suggest=useAction(configure);
  useEffect(()=>{
    if(selected&&configure&&automatic&&!item&&!catalog.loading&&!catalog.error&&claimNotice(person))setNotice(true);
  },[selected,configure,automatic,item,catalog.loading,catalog.error,person]);
  async function generate(){
    if(!selected||!configure)return false;
    const result=await suggest.run(ctx=>configure.suggest({conversation:selected.conversation,automatic:false},ctx));
    catalog.refresh();
    return result.kind==='done'&&result.value;
  }
  const error=catalog.error || (picking && (load.error||branch.error));
  return <div className={styles.pane} lang={t===ptBR?'pt-BR':'en'}>
    <header className={styles.toolbar} data-pi-threads-header="">
      {(selected||picking)&&<button className={styles.icon} aria-label={t.back} title={t.back}
        disabled={branch.pending} onClick={()=>{select(undefined);setPicking(false);catalog.refresh()}}>
        <ArrowBackIcon/>
      </button>}
      {selected&&read?<Title key={selected.conversation} item={item} t={t}
        session={session} main={main} at={selected.at}
        mark={item&&catalog.unread(item)?()=>catalog.markRead(item):undefined}
        generate={configure&&item?.unnamed&&(!automatic||item.titleFailed)?generate:undefined}
        rename={catalog.rename}/> : <>
        {picking?<strong className={styles.threadTitle}>{t.newThread}</strong>:
          send&&<button className={styles.start} onClick={()=>{setBefore(0);setPicking(true)}}>
            <AddIcon/>{t.newThread}
          </button>}
        <button className={styles.icon} aria-label={t.refresh} title={t.refresh}
          onClick={()=>{catalog.refresh();setBefore(0);reload(n=>n+1)}}><RefreshIcon/></button>
      </>}
      <Popover.Root>
        <Popover.Trigger className={styles.icon} aria-label={t.settings} title={t.settings}>
          <SettingsIcon/>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner align="end" sideOffset={5}>
            <Popover.Popup aria-label={t.settings} className={styles.preferences} lang={t===ptBR?'pt-BR':'en'}>
              <strong>{t.settings}</strong>
              <label>{t.language}
                <select aria-label={t.language} value={t===ptBR?'pt-BR':'en'} onChange={event=>setLanguage(event.target.value)}>
                  <option value="en">English</option><option value="pt-BR">Português (BR)</option>
                </select>
              </label>
              {configure&&<div className={styles.preference}>
                <label>{t.autoTitles}<input type="checkbox" checked={automatic} onChange={event=>{
                  setAutoTitles(person,event.currentTarget.checked);setNotice(false);
                }}/></label>
                <p>{t.autoDetail}</p>
              </div>}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </header>
    {configure&&automatic&&notice&&selected&&<div className={styles.notice} role="status">
      <strong>{t.autoNotice}</strong><span>{t.autoDetail}</span>
      <div className={styles.bar}>
        <button onClick={()=>{setAutoTitles(person,false);setNotice(false)}}>{t.disable}</button>
        <button className={styles.primary} onClick={()=>setNotice(false)}>{t.gotIt}</button>
      </div>
    </div>}
    {error&&<div role="alert">{error}</div>}
    {selected&&read ? <>
      <Conversation at={selected.at} t={t} key={selected.conversation} session={session} conversation={selected.conversation} main={main} person={person} item={item} refresh={catalog.refresh} markRead={catalog.markRead}/>
    </> : <div className={styles.list}>
      {picking ? <>
        <p>{t.pick}</p>
        {!page&&!error&&<p>{t.loading}</p>}
        {page&&!page.items.length&&<p>{t.noMessages}</p>}
        {page?.items.map(source=>{
          const existing=catalog.items.find(row=>row.at===source.at);
          return <button className={styles.row} key={source.at} disabled={branch.pending||!send}
            onClick={()=>existing?open(existing):void choose(source.at)}>
            <small>{source.assistant?t.agent:t.user} · #{source.at}{existing?' · '+existing.title:''}</small>
            <span dir="auto">{source.text||t.attachment}</span>
          </button>;
        })}
        {!!page?.next&&<button disabled={branch.pending} onClick={()=>setBefore(page.next)}>{t.older}</button>}
      </> : <>
        {!catalog.items.length&&!error&&<p>{catalog.loading?t.loading:t.empty}</p>}
        {catalog.items.map(row=><button key={row.conversation} className={styles.row} onClick={()=>open(row)}>
          <span dir="auto">{row.title}</span>
          <small>{row.count} {row.count===1?t.reply:t.replies}{row.busy&&t.busy}
            {catalog.unread(row)&&<strong> · {t.unread}</strong>}</small>
        </button>)}
      </>}
    </div>}
  </div>;
}

function Title({item,t,rename,generate,session,main,at,mark}:{
  session:SessionId;main:ConversationKey;at:Address['at'];mark:(()=>void)|undefined;
  item:ThreadInfo|undefined;t:typeof en;rename:ReturnType<typeof useThreads>['rename'];generate:(()=>Promise<boolean>)|undefined;
}){
  const [draft,setDraft]=useState<string>();
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState(false);
  const [confirm,setConfirm]=useState(false);
  if(draft===undefined||!rename||!item)return <>
    <strong className={styles.threadTitle} dir="auto" title={item?.title}>{item?.title||t.newThread}</strong>
    <Menu.Root>
      <Menu.Trigger className={styles.icon} aria-label={t.options} title={t.options} disabled={saving}>
        <MoreHorizIcon/>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4}>
          <Menu.Popup>
            <TranscriptEntryLink session={session} conversation={main} entry={at}>
              {href=><Menu.LinkItem href={href}><span className={styles.command}><ReplyIcon/>{t.source}</span></Menu.LinkItem>}
            </TranscriptEntryLink>
            {mark&&<Menu.Item onClick={mark}><span className={styles.command}><CheckIcon/>{t.read}</span></Menu.Item>}
            {item&&rename&&<Menu.Item onClick={()=>{setDraft(item.title);setConfirm(false);setError(false)}}>
              <span className={styles.command}><EditIcon/>{t.rename}</span>
            </Menu.Item>}
            {generate&&<Menu.Item onClick={()=>{setConfirm(true);setError(false)}}>
              <span className={styles.command}><AutoAwesomeIcon/>{t.generate}</span>
            </Menu.Item>}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
    {confirm&&generate&&<div className={styles.notice} onKeyDown={e=>{
      if(e.key==='Escape'&&!saving){setConfirm(false);e.stopPropagation()}
    }}>
      <span>{t.confirmTitle}</span>
      <div className={styles.bar}>
        <button autoFocus disabled={saving} onClick={()=>setConfirm(false)}>{t.cancel}</button>
        <button disabled={saving} onClick={async()=>{
          setSaving(true);setError(false);
          try{if(await generate())setConfirm(false);else setError(true)}
          catch{setError(true)}finally{setSaving(false)}
        }}>{saving?t.generating:t.confirm}</button>
      </div>
      {error&&<span role="alert">{t.failedTitle}</span>}
    </div>}
  </>;
  return <form className={styles.edit} onKeyDown={event=>{
    if(event.key==='Escape'&&!saving){event.stopPropagation();setDraft(undefined)}
  }} onSubmit={async event=>{
    event.preventDefault();
    if(saving||!draft.trim())return;
    setSaving(true);
    try{await rename(item.conversation,draft.trim());setDraft(undefined)}
    catch{setError(true)}finally{setSaving(false)}
  }}>
    <input aria-label={t.title} autoFocus value={draft} maxLength={120} disabled={saving} onChange={e=>setDraft(e.target.value)}/>
    <button className={styles.icon} aria-label={saving?t.saving:t.save} title={t.save} disabled={saving||!draft.trim()}><CheckIcon/></button>
    <button className={styles.icon} aria-label={t.cancel} title={t.cancel} type="button" disabled={saving} onClick={()=>setDraft(undefined)}><CloseIcon/></button>
    {error&&<span role="alert">{t.updateError}</span>}
  </form>;
}

function Conversation({session,conversation,at,t,main,person,item,refresh,markRead}:SessionPartProps & {
  at:ThreadInfo['at'];t:typeof en;main:ConversationKey;person:string;refresh:()=>void;item:ThreadInfo|undefined;markRead:(row:ThreadInfo)=>void;
}){
  const [shown,setShown]=useState(0);
  useEffect(()=>{
    if(item&&item.answeredAt>0&&item.answeredAt===shown)markRead(item);
  },[shown,item,markRead]);
  const feed=useHeld(AgentConversation,{session,conversation},viewFields);
  const threads=useHeld(Threads,{session},none);
  const mentions=useHeld(Mentions,{session,conversation},none);
  const check=mentions.kind==='ready'?mentions.held.can.send?.check:undefined;
  const can=feed.kind==='ready'?feed.held.can:undefined;
  const sender=can?.send;
  const view=feed.kind==='ready'?feed.held.data.view as {docs?:{'pi.live'?:{run?:unknown}}}|null:null;
  const busy=view?.docs?.['pi.live']?.run!==undefined;
  const configure=threads.kind==='ready'?threads.held.can.configure:undefined;
  const title=useAction(configure);
  const writes=sender!==undefined&&threads.kind==='ready'&&!!threads.held.can.send;
  const stop=busy?can?.stop?.abort:undefined;
  useEffect(()=>{if(!busy)refresh()},[busy,refresh]);
  const composer=useRef<ComposerHandle>(null);
  const pane=useRef<HTMLDivElement>(null);
  return <AttachDrop to={composer}><div ref={pane} className={styles.pane}>
    <Origin pane={pane} session={session} conversation={conversation} at={at} t={t}/>
    <Transcript onShown={at=>setShown(at)} session={session} conversation={conversation} onQuote={writes?q=>composer.current?.quote(q):undefined}/>
    {writes&&<TranscriptDock><Composer
      draft={session+'/'+conversation} where={{workspace:session,session,conversation}} ref={composer}
      check={check?((asked,ctx)=>check({mentions:[...asked]},ctx)):undefined}
      stop={stop?(ctx=>stop({},ctx)):undefined}
      send={async(parts,{whenBusy},ctx)=>{
        const requestId=uuidv7();
        const first=configure&&await configure.sync({parent:main,conversation},ctx);
        ctx.abortSignal?.throwIfAborted();
        const result=await sender.submit({parts:[...parts],whenBusy,to:'agent',requestId},ctx);
        refresh();
        // Keep the paid follow-up separate: a title failure must never reject a sent message.
        if(first&&configure&&enabled(person)){
          void title.run(taskCtx=>configure.suggest({conversation,automatic:true},taskCtx))
            .then(refresh,()=>{});
        }
        return result;
      }}/></TranscriptDock>}
  </div></AttachDrop>;
}

export default defineFacet((_host,self)=>{
  self.contribute(Translations,messages.translations);
  self.contribute(CodingRailSections,[{slot:'header',order:75,part:'pithreads.core.tree',component:Rail}]);
  composerPart(self,{slot:'controls',part:'pithreads.core.open',component:Control});
  self.contribute(SessionParts,[
    sidePart({token:pane,title:messages.message('title'),icon:ChatBubbleIcon,component:Panel}),
  ]);
});
