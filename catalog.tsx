import {t} from './strings.ts';
import {type SessionId, withAbortSignal} from '@earendil-works/pi-roam/v1';
import type {ConversationKey} from '@earendil-works/pi-roam/v1/harness';
import {useAction, useHeld, useMe} from '@earendil-works/pi-roam/v1/web';
import {useCallback, useEffect, useMemo, useState, useSyncExternalStore} from 'react';
import {Threads, type ThreadInfo} from './contract.ts';

type Items = readonly ThreadInfo[];
type Reader = (signal:AbortSignal) => Promise<
  {kind:'done'; value:Items} | {kind:'failed'; error:string}
>;
type Snapshot = {items:Items; loaded:boolean; error?:string; marks:ReadonlyMap<ConversationKey,number>};
const empty:Snapshot = {items:[], loaded:false, marks:new Map()};
const none = [] as const;
const catalogs = new Map<string,Catalog>();

// A reader belongs to a mounted component; its in-flight call has its own keep.
class Catalog {
  snapshot = empty;
  listeners = new Map<()=>void,Reader|undefined>();
  private timer?: ReturnType<typeof setTimeout>;
  private request?: AbortController;
  private again = false;
  private prefix:string;

  constructor(key:string){ this.prefix = `pithreads.core.read:${key}:`; }

  private publish(snapshot:Snapshot){
    this.snapshot = snapshot;
    for(const notify of this.listeners.keys()) notify();
  }

  revoke(){
    if(this.snapshot!==empty) this.publish(empty);
  }

  private marks(items:Items){
    const marks = new Map<ConversationKey,number>();
    for(const {conversation} of items){
      let last = this.snapshot.marks.get(conversation) ?? 0;
      try {
        const stored = Number(localStorage.getItem(this.prefix + conversation));
        if(Number.isSafeInteger(stored)) last = Math.max(last, stored);
      } catch { /* Storage blocked: keep the mark in memory. */ }
      marks.set(conversation,last);
    }
    return marks;
  }

  markRead({conversation,last}:ThreadInfo){
    if((this.snapshot.marks.get(conversation) ?? 0) >= last) return;
    const marks = new Map(this.snapshot.marks);
    try {
      const stored = Number(localStorage.getItem(this.prefix + conversation));
      if(!Number.isSafeInteger(stored) || stored < last) localStorage.setItem(this.prefix + conversation,String(last));
      else marks.set(conversation,stored);
    } catch { /* Private browsing or quota. */ }
    if((marks.get(conversation) ?? 0) < last) marks.set(conversation,last);
    this.publish({...this.snapshot,marks});
  }

  private reader(){
    for(const read of this.listeners.values()) if(read) return read;
  }

  private schedule(delay:number){
    clearTimeout(this.timer);
    if(!document.hidden && this.reader()) this.timer = setTimeout(this.poll,delay);
  }

  refresh(){
    if(this.request) this.again = true;
    else this.schedule(0);
  }

  private poll = async () => {
    const read = this.reader();
    if(!read || document.hidden || this.request) return;
    const request = this.request = new AbortController();
    this.again = false;
    const result = await read(request.signal);
    if(request.signal.aborted) return;
    this.request = undefined;
    if(result.kind === 'done'){
      const items = result.value;
      const marks = this.marks(items);
      const prev = this.snapshot;
      // Do not rerender the thread list on an unchanged poll.
      if(!prev.loaded || prev.error !== undefined || JSON.stringify(prev.items) !== JSON.stringify(items)
        || items.some(t=>marks.get(t.conversation)!==prev.marks.get(t.conversation)))
        this.publish({items,marks,loaded:true});
    } else if(this.snapshot.error !== result.error){
      this.publish({...this.snapshot,error:result.error});
    }
    this.schedule(this.again ? 0 : this.snapshot.items.some(t=>t.busy) ? 3000 : 8000);
  };

  private visibility = () => this.schedule(0);

  subscribe(notify:()=>void, read?:Reader){
    const start = read && !this.reader();
    this.listeners.set(notify,read);
    if(start){
      document.addEventListener('visibilitychange',this.visibility);
      this.refresh();
    }
    return ()=>{
      this.listeners.delete(notify);
      if(read && !this.reader()){
        document.removeEventListener('visibilitychange',this.visibility);
        clearTimeout(this.timer);
        this.request?.abort();
        this.request = undefined;
      }
    };
  }
}

export function useThreads(session:SessionId, enabled=true){
  const me = useMe();
  const key = me?.kind==='person' ? JSON.stringify([me.person,session]) : undefined;
  const active = enabled && key !== undefined;
  const [retake,setRetake] = useState(false);
  useEffect(()=>{ if(retake) setRetake(false); },[retake]);
  const hold = useHeld(Threads,active && !retake ? {session} : undefined,none);
  const held = hold.kind==='ready' ? hold.held : undefined;
  const read = held?.can.read;
  const send = held?.can.send;

  const {overlap} = useAction(read);
  const {run} = useAction(held);
  const reader = useMemo<Reader|undefined>(()=>read && (signal=>
    overlap(ctx=>read.list({},withAbortSignal(signal,ctx)))),[read,overlap]);

  const subscribe = useCallback((notify:()=>void)=>{
    if(key===undefined) return ()=>{};
    const catalog = catalogs.get(key) ?? new Catalog(key);
    catalogs.set(key,catalog);
    const unsubscribe = catalog.subscribe(notify,reader);
    return ()=>{
      unsubscribe();
      if(catalog.listeners.size) return;
      catalogs.delete(key);
      if(catalog.snapshot.loaded) catalogs.set(key,catalog);
      // Bound the cache of sessions no longer on screen.
      if(catalogs.size>64){
        const idle = [...catalogs].filter(([,c])=>!c.listeners.size);
        for(const [id] of idle.slice(0,-64)) catalogs.delete(id);
      }
    };
  },[key,reader]);
  const snapshot = useSyncExternalStore(subscribe,()=>key===undefined ? empty : catalogs.get(key)?.snapshot ?? empty);
  const denied = hold.kind==='unavailable' || (hold.kind==='ready' && !read);
  useEffect(()=>{
    if(denied && key!==undefined) catalogs.get(key)?.revoke();
  },[denied,key]);
  const retryHold = denied || hold.kind==='failed';
  const refresh = useCallback(()=>{
    if(retryHold) setRetake(true);
    else if(key!==undefined) catalogs.get(key)?.refresh();
  },[key,retryHold]);
  const markRead = useCallback((item:ThreadInfo)=>{ if(key!==undefined) catalogs.get(key)?.markRead(item); },[key]);
  const unread = useCallback((item:ThreadInfo)=>(snapshot.marks.get(item.conversation) ?? 0)<item.last,[snapshot.marks]);
  const rename = useMemo(()=>send && (async (conversation:ConversationKey,title:string)=>{
    const reply = await run(ctx=>send.rename({conversation,title},ctx));
    if(reply.kind!=='done') throw new Error(reply.kind==='failed' ? reply.error : t.pending);
    refresh();
  }),[send,run,refresh]);
  const error = !active ? undefined : hold.kind==='failed' ? hold.error : hold.kind==='unavailable' ?
    hold.why ?? t.unavailable : denied ? t.denied : snapshot.error;
  const loading = active && !snapshot.loaded && error===undefined;
  return {items:denied ? empty.items : snapshot.items, refresh, loading, error, rename, unread, markRead};
}
