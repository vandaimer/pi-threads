// Only called under Configure. Resolve both choices inside the same Durable commit.
import {AgentDoc,LiveDoc,InboxDoc,configure} from '@earendil-works/pi-roam/v1/worker';
import type {Tx, ConversationId} from '@earendil-works/pi-durable';
import {origin} from './index-worker.ts';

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
