import {featureHandlers} from './features-worker.ts';
import {measure} from './meter.ts';
import {t} from './strings.ts';
import {defineFacet,until,invalid,type Context} from '@earendil-works/pi-roam/v1';
import {conversationId,conversationKey,type ConversationKey,type InputAuthor} from '@earendil-works/pi-roam/v1/harness';
import {admitBySessionAccess} from '@earendil-works/pi-roam/v1/worker';
import {HarnessPlugins,SessionHarness,SessionSettings,type OpenHarness} from '@earendil-works/pi-roam/v1/worker/harness';
import {Threads} from './contract.ts';
import {syncIdle} from './sync.ts';
import {contextExtension,focus} from './context.ts';
import {independentThread,threadFor} from './fork.ts';
import {excerpt,listThreads,renameThread,sources,ThreadOrigin,requireThread} from './index-worker.ts';
import {titleExtension,suggest} from './titles.ts';

export type RequireActiveMain=(parent:ConversationKey,ctx:Context)=>Promise<{
  open:OpenHarness;main:ConversationKey;author:Extract<InputAuthor,{kind:'person'}>;
}>;

export default defineFacet((host,facet)=>{
  facet.contribute(HarnessPlugins,[titleExtension,contextExtension]);
  host.serve(Threads,(_params,principal,_admitted,self)=>{
    const harness=self.registry(SessionHarness), settings=self.registry(SessionSettings);
    async function resolve(ctx:Context){
      if(principal?.kind!=='person') throw invalid('args',t.person);
      const open=await until(harness,v=>v!==undefined,ctx);
      const current=await until(settings,v=>v!==undefined,ctx);
      if(!open || !current?.known || current.ended) throw invalid('args',t.session);
      return {open,main:current.main};
    }
    const requireActiveMain:RequireActiveMain=async(parent,ctx)=>{
      const {open,main}=await resolve(ctx);
      if(main!==parent||principal?.kind!=='person')throw invalid('args',t.main);
      await open.ready(ctx);
      const active=await resolve(ctx);
      if(active.open!==open||active.main!==main||open.closing)throw invalid('args',t.main);
      return {open,main,author:{kind:'person',person:principal.person,name:principal.name}};
    };
    return {
      ...featureHandlers(requireActiveMain),
      async independent({parent},ctx){
        const {open,main}=await resolve(ctx);
        if(main!==parent)throw invalid('args',t.main);
        await open.ready(ctx);
        return conversationKey(await open.durable.commit(tx=>independentThread(tx,conversationId(main)),ctx));
      },
      async branch({parent,at},ctx){
        const {open,main}=await resolve(ctx);
        if(main!==parent)throw invalid('args',t.main);
        return conversationKey(await open.durable.commit(tx=>threadFor(tx,conversationId(main),at),ctx));
      },
      async prepare({conversation},ctx){
        const {open,main}=await resolve(ctx);
        await open.ready(ctx);
        await open.durable.commit(async tx=>{
          const {id,at}=await requireThread(tx,main,conversation);
          await focus(tx,id,at);
        },ctx);
        return null;
      },
      async sync({parent,conversation},ctx){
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
        if(result==='unavailable')throw invalid('args',t.noModel);
        return first&&result!=='busy';
      },
      async suggest({conversation,automatic},ctx){
        const {open,main}=await resolve(ctx);
        await open.ready(ctx);
        return suggest(open,main,conversation,automatic,ctx);
      },
      async meter({conversation},ctx){
        const {open,main}=await resolve(ctx);
        const {id,at}=await open.durable.commit(tx=>requireThread(tx,main,conversation),ctx);
        const thread=await open.durable.conversation(id,ctx);
        if(!thread)throw invalid('args',t.missing);
        const view=await thread.context(ctx);
        const {model}=await thread.agent(ctx);
        return {...measure(view,at),provider:model?.provider??'',model:model?.modelId??''};
      },
      async excerpt({conversation},ctx){
        const {open,main}=await resolve(ctx);
        return excerpt(open,main,conversation,ctx);
      },
      async list(_,ctx){
        const {open,main}=await resolve(ctx);
        return listThreads(open,main,ctx);
      },
      async rename({conversation,title},ctx){
        const {open,main}=await resolve(ctx);
        await renameThread(open,main,conversation,title,ctx);
        return null;
      },
      async sources({before},ctx){
        const {open,main}=await resolve(ctx);
        return sources(open,main,before,ctx);
      },
    };
  },{admit:admitBySessionAccess(Threads)});
});
