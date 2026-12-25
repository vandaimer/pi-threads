import {defineFacet,Translations,type SessionId} from '@earendil-works/pi-roam/v1';
import type {ConversationKey} from '@earendil-works/pi-roam/v1/harness';
import {AgentConversation} from '@earendil-works/pi-roam/v1/sessions';
import {ChatBubbleIcon,plugin,useAction,useHeld,useMe} from '@earendil-works/pi-roam/v1/web';
import {useMainConversation} from '@earendil-works/pi-roam/v1/web/sessions';
import {SessionParts,sidePart,type SessionPartProps,type SidePartProps,Transcript,SessionComposer,
  TranscriptDock,AttachDrop,type SessionComposerHandle,TranscriptEntryLink,useSessionSide} from '@earendil-works/pi-roam/v1/web/transcript';
import {useEffect,useRef,useState} from 'react';
import {threadsPlugin} from './plugin.ts';
import {Threads,type Source,type ThreadInfo} from './contract.ts';
import {useThreads} from './catalog.tsx';
import {en,ptBR} from './strings.ts';
import {CodingRailSections} from '@earendil-works/pi-roam/v1/web/coding';
import {Inline,Rail,useSelection} from './inline.tsx';
import styles from './threads.module.css';

const messages=threadsPlugin.messages({en:{title:'Threads'}});
const pane=plugin('pithreads.core').sidePart<undefined>('threads');
const none=[] as const;
type Address=Pick<ThreadInfo,'conversation'|'at'>;
type Props={session:SessionId;main:ConversationKey;storage:string};

function Header(props:SessionPartProps){
  const side=useSessionSide();
  if(!side)return null;
  return <><Inline {...props} show={()=>side.open(pane)}/><button type="button" className={styles.trigger} onClick={()=>side.open(pane)}>Threads</button></>;
}

function Panel({session}:SidePartProps<undefined>){
  const main=useMainConversation(session);
  const me=useMe();
  if(main.kind!=='ready'||me?.kind!=='person')return null;
  return <Browser key={JSON.stringify([session,main.main,me.person])}
    session={session} main={main.main} storage={'pithreads.core.language:'+me.person}/>;
}

function Browser({session,main,storage}:Props){
  const [pt,setPt]=useState(()=>{
    try{return localStorage.getItem(storage)==='pt-BR'}catch{return false}
  });
  const t=pt?ptBR:en;
  const [selected,select]=useState<Address>();
  const [picking,setPicking]=useState(false);
  const requested=useSelection(session,storage.slice('pithreads.core.language:'.length));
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
  const error=catalog.error || (picking && (load.error||branch.error));
  return <div className={styles.pane} lang={pt?'pt-BR':'en'}>
    <div className={styles.bar}>
      {selected||picking ? <button disabled={branch.pending} onClick={()=>{
        select(undefined);setPicking(false);catalog.refresh();
      }}>← {t.back}</button> :
        send&&<button className={styles.primary} onClick={()=>{setBefore(0);setPicking(true)}}>+ {t.newThread}</button>}
      {!selected&&<button onClick={()=>{catalog.refresh();setBefore(0);reload(n=>n+1)}}>{t.refresh}</button>}
      <select aria-label={t.language} value={pt?'pt-BR':'en'} onChange={event=>{
        setPt(event.target.value==='pt-BR');
        try{localStorage.setItem(storage,event.target.value)}catch{/* Keep in memory. */}
      }}>
        <option value="en">English</option><option value="pt-BR">Português (BR)</option>
      </select>
    </div>
    {error&&<div role="alert">{error}</div>}
    {selected&&read ? <>
      <div className={styles.bar}>
        <TranscriptEntryLink session={session} conversation={main} entry={selected.at}>
          {href=><a href={href}>{t.source}</a>}
        </TranscriptEntryLink>
        {item&&catalog.unread(item)&&<button onClick={()=>catalog.markRead(item)}>{t.read}</button>}
      </div>
      {item&&<Title item={item} t={t} rename={catalog.rename}/>}
      <Conversation key={selected.conversation} session={session} conversation={selected.conversation} item={item} markRead={catalog.markRead}/>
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

function Title({item,t,rename}:{item:ThreadInfo;t:typeof en;rename:ReturnType<typeof useThreads>['rename']}){
  const [draft,setDraft]=useState<string>();
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState(false);
  if(draft===undefined||!rename)return <div className={styles.bar}>
    <strong dir="auto">{item.title}</strong>
    {rename&&<button onClick={()=>{setDraft(item.title);setError(false)}}>{t.rename}</button>}
  </div>;
  return <form className={styles.bar} onSubmit={async event=>{
    event.preventDefault();
    if(saving||!draft.trim())return;
    setSaving(true);
    try{await rename(item.conversation,draft.trim());setDraft(undefined)}
    catch{setError(true)}finally{setSaving(false)}
  }}>
    <input aria-label={t.title} autoFocus value={draft} maxLength={120} disabled={saving} onChange={e=>setDraft(e.target.value)}/>
    <button disabled={saving||!draft.trim()}>{saving?t.saving:t.save}</button>
    <button type="button" disabled={saving} onClick={()=>setDraft(undefined)}>{t.cancel}</button>
    {error&&<span role="alert">{t.updateError}</span>}
  </form>;
}

function Conversation({session,conversation,item,markRead}:SessionPartProps & {
  item:ThreadInfo|undefined;markRead:(row:ThreadInfo)=>void;
}){
  const [shown,setShown]=useState(0);
  useEffect(()=>{
    if(item&&item.answeredAt>0&&item.answeredAt===shown)markRead(item);
  },[shown,item,markRead]);
  const feed=useHeld(AgentConversation,{session,conversation},none);
  const writes=feed.kind==='ready'&&feed.held.can.send!==undefined;
  const composer=useRef<SessionComposerHandle>(null);
  return <AttachDrop to={composer}><div className={styles.pane}>
    <Transcript onShown={at=>setShown(at)} session={session} conversation={conversation} onQuote={writes?q=>composer.current?.quote(q):undefined}/>
    {writes&&<TranscriptDock><SessionComposer session={session} conversation={conversation} ref={composer}/></TranscriptDock>}
  </div></AttachDrop>;
}

export default defineFacet((_host,self)=>{
  self.contribute(Translations,messages.translations);
  self.contribute(CodingRailSections,[{slot:'header',order:75,part:'pithreads.core.tree',component:Rail}]);
  self.contribute(SessionParts,[
    {slot:'header',part:'pithreads.core.open',component:Header},
    sidePart({token:pane,title:messages.message('title'),icon:ChatBubbleIcon,component:Panel}),
  ]);
});
