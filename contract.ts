import * as features from './features-contract.ts';
import {SessionId,Session,obj,int,method,str,bool,arr,type Static} from '@earendil-works/pi-roam/v1';
import type {EntryId} from '@earendil-works/pi-durable';
import {ConversationKey} from '@earendil-works/pi-roam/v1/harness';
import {threadsPlugin as threads} from './plugin.ts';

const entry=int<EntryId>({min:1});
export const Source=obj({at:entry,assistant:bool(),text:str({max:240})});
export type Source=Static<typeof Source>;
export const ThreadInfo=obj({
  conversation:ConversationKey,parent:ConversationKey,at:int<EntryId|0>({min:0}), // 0 = no source message
  title:str({max:120}),unnamed:bool(),titleFailed:bool(),count:int({min:1}),busy:bool(),answeredAt:int({min:0}),last:entry,
});
export type ThreadInfo=Static<typeof ThreadInfo>;

export const Threads=threads.remote('threads',{
  version:features.version, params:{session:SessionId},hostAddress:({session})=>Session({session}),
  admission:obj({}),state:{},
  methods:{
    ...features.contextMethods,
    excerpt:method(obj({conversation:ConversationKey}),str({max:600})),
    list:method(obj({}),arr(ThreadInfo)),
    ...features.methods,
    independent:method(obj({parent:ConversationKey}),ConversationKey),
    branch:method(obj({parent:ConversationKey,at:entry}),ConversationKey),
    prepare:method(obj({conversation:ConversationKey})),
    sync:method(obj({parent:ConversationKey,conversation:ConversationKey}),bool()),
    suggest:method(obj({conversation:ConversationKey,automatic:bool()}),bool()),
    rename:method(obj({conversation:ConversationKey,title:str({min:1,max:120})})),
    sources:method(obj({before:int({min:0})}),obj({items:arr(Source),next:int({min:0})})),
  },
  ticks:{read:{gives:['list','sources','excerpt',...features.contextReads]},send:{gives:[...features.send,'independent','branch','rename','prepare']},configure:{gives:['sync','suggest']}}
});
