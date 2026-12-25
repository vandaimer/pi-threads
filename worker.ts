import {t} from './strings.ts';
import {defineFacet,until,invalid,type Context} from '@earendil-works/pi-roam/v1';
import {conversationId,conversationKey} from '@earendil-works/pi-roam/v1/harness';
import {admitBySessionAccess} from '@earendil-works/pi-roam/v1/worker';
import {SessionHarness,SessionSettings} from '@earendil-works/pi-roam/v1/worker/harness';
import {Threads} from './contract.ts';
import {threadFor} from './fork.ts';
import {listThreads,renameThread,sources} from './index-worker.ts';


export default defineFacet(host=>{
  host.serve(Threads,(_params,principal,_admitted,self)=>{
    const harness=self.registry(SessionHarness), settings=self.registry(SessionSettings);
    async function resolve(ctx:Context){
      if(principal?.kind!=='person') throw invalid('args',t.person);
      const open=await until(harness,v=>v!==undefined,ctx);
      const current=await until(settings,v=>v!==undefined,ctx);
      if(!open || !current?.known || current.ended) throw invalid('args',t.session);
      return {open,main:current.main};
    }
    return {
      async branch({parent,at},ctx){
        const {open,main}=await resolve(ctx);
        if(main!==parent)throw invalid('args',t.main);
        return conversationKey(await open.durable.commit(tx=>threadFor(tx,conversationId(main),at),ctx));
      },
      async list(_,ctx){
        const {open,main}=await resolve(ctx);
        return listThreads(open,main,ctx);
      },
      async rename({conversation,title},ctx){
        const {open,main}=await resolve(ctx);
        await renameThread(open,main,conversation,title,ctx);
      },
      async sources({before},ctx){
        const {open,main}=await resolve(ctx);
        return sources(open,main,before,ctx);
      },
    };
  },{admit:admitBySessionAccess(Threads)});
});
