// Only called under Configure. Resolve both choices inside the same Durable commit.
import {AgentDoc,LiveDoc,InboxDoc,configure} from '@earendil-works/pi-roam/v1/worker';
import type {Tx, ConversationId} from '@earendil-works/pi-durable';
import {invalid,type Context} from '@earendil-works/pi-roam/v1';
import {conversationId} from '@earendil-works/pi-roam/v1/harness';
import {origin,ThreadOrigin} from '../../index-worker.ts';
import {t} from '../../strings.ts';
import type {Resolve} from '../../worker.ts';
import type {SyncRequest} from './contract.ts';
import {en} from './strings.ts';

export async function syncIdle(tx:Tx,main:ConversationId,target:ConversationId){
  if(!Number.isSafeInteger(target)||target===main)return 'unrelated';
  const c=await tx.conversation(target);
  if(!c||!await origin(tx,main,c))return 'unrelated';
  const live=await tx.doc(LiveDoc,target);
  if(live.run||live.compactions?.length||(await tx.doc(InboxDoc,target)).items.length)return 'busy';
  const {model,thinkingLevel}=await tx.doc(AgentDoc,main);
  if(!model)return 'unavailable';
  const current=await tx.doc(AgentDoc,target);
  if(current.model?.provider===model.provider&&current.model?.modelId===model.modelId&&
     current.thinkingLevel===thinkingLevel)return 'unchanged';
  await configure(tx,target,{model:{...model},thinkingLevel:thinkingLevel??null});
  return 'updated';
}

export function modelSync(resolve:Resolve){
  return {
    async sync({parent,conversation}:SyncRequest,ctx:Context){
      const {open}=await resolve(ctx);
      await open.ready(ctx);
      const {open:active,main}=await resolve(ctx);
      if(open!==active||parent!==main||open.closing)throw invalid('args',t.main);
      const {result,first}=await open.durable.commit(async tx=>{
        const id=conversationId(conversation);
        if(!Number.isSafeInteger(id)||!await tx.conversation(id))throw invalid('args',t.missing);
        const marker=await tx.doc(ThreadOrigin,id);
        const first=(await tx.latestEntryId(id)??0)<=(marker.initial??marker.at);
        return {first,result:await syncIdle(tx,conversationId(main),id)};
      },ctx);
      if(result==='unrelated')throw invalid('args',t.missing);
      if(result==='unavailable')throw invalid('args',en.noModel);
      return first&&result!=='busy';
    },
  };
}
