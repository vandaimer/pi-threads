import type {Cursor} from '@earendil-works/pi-durable';
import {conversationId,inputAuthor} from '@earendil-works/pi-roam/v1/harness';
import {defineExtension,hook,ToolTask} from '@earendil-works/pi-roam/v1/worker';
import {ThreadOrigin} from './index-worker.ts';

// This controls outgoing delivery, not access to the session-wide registry.
// Only a waiting spawn returns its result to the invoking tool rather than
// notifying the session main. Never reuse a session-wide agent by name.
const delegationGuard=hook(ToolTask,{
  async beforeTool(call,api,ctx){
    const spawn=call.name==='pi__subagents__tools__spawn';
    if(!spawn&&call.name!=='pi__subagents__tools__send')return;
    const id=api.conversationId;
    const origin=await api.snapshot(ThreadOrigin,id,ctx);
    if(origin?.thread===id){
      if(spawn)return {arguments:{...call.arguments,once:true}};
      return {block:'Use a fresh one-shot subagent in this thread instead of messaging a session agent.'};
    }
    if(spawn)return;
    // A fork can contain inherited inputs. Only the first local assignment
    // identifies its creator, even after further messages or compaction.
    let cursor:Cursor|undefined;
    do{
      const page=await api.entries({order:'ascending'},100,cursor,ctx);
      for(const entry of page.items){
        if(entry.conversationId!==id)continue;
        const author=inputAuthor(entry);
        if(!author)continue;
        if(author.kind!=='conversation'||author.main||author.name!=='main')return;
        const parent=conversationId(author.conversation);
        if((await api.snapshot(ThreadOrigin,parent,ctx))?.thread===parent)
          return {block:'Return your result as a final answer to the originating thread. Do not send messages.'};
        return;
      }
      cursor=page.next;
    }while(cursor);
  }
});

export const delegationExtension=defineExtension({
  name:'pithreads.core.delegation',
  hooks:[delegationGuard],
});
