import {useSyncExternalStore} from 'react';
import {en,ptBR} from './strings.ts';

// Preferences are per person on this browser, shared by every open session.
const fallback=new Map<string,string>();
const listeners=new Set<()=>void>();
function notify(){for(const listener of listeners)listener()}
function subscribe(listener:()=>void){
  if(!listeners.size)window.addEventListener('storage',notify);
  listeners.add(listener);
  return ()=>{
    listeners.delete(listener);
    if(!listeners.size)window.removeEventListener('storage',notify);
  };
}
function read(key:string){
  if(fallback.has(key))return fallback.get(key);
  try{return localStorage.getItem(key)}catch{return null}
}
function write(key:string,value:string){
  try{localStorage.setItem(key,value);fallback.delete(key)}catch{fallback.set(key,value)}
  notify();
}
const enabledKey=(person:string)=>'pithreads.core.autoTitles:'+person;
const seenKey=(person:string)=>'pithreads.core.titleNotice:'+person;
export function enabled(person:string){return read(enabledKey(person))!=='off'}
export function useAutoTitles(person:string){
  return useSyncExternalStore(subscribe,()=>enabled(person));
}
export function setAutoTitles(person:string,on:boolean){
  write(enabledKey(person),on?'on':'off');
  write(seenKey(person),'seen');
}
export function claimNotice(person:string){
  if(!enabled(person)||read(seenKey(person))==='seen')return false;
  write(seenKey(person),'seen');
  return true;
}

export function useLanguage(person:string){
  const key='pithreads.core.language:'+person;
  const t=useSyncExternalStore(subscribe,()=>read(key)==='pt-BR'?ptBR:en);
  return [t,(value:string)=>write(key,value)] as const;
}
