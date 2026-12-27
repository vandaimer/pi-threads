import {Composer,Button} from '@earendil-works/elanor-react';
import {uuidv7} from '@earendil-works/pi-roam/v1';
import {ChatBubbleIcon,SubdirectoryArrowRightIcon,useAction,useHeld,useMe} from '@earendil-works/pi-roam/v1/web';
import type {SessionPartProps,EntryRendererProps} from '@earendil-works/pi-roam/v1/web/transcript';
import {receipt} from './receipt.ts';
import {Threads} from '../../contract.ts';
import {useThreads} from '../../catalog.tsx';
import {enabled,useLanguage} from '../../preferences.ts';
import styles from './task.module.css';

export type Task={text:string;main:string;author:{name:string}};
export function TaskRow({entry,conversation}:EntryRendererProps<Task>){
  const task=entry.data;
  if(task.main!==conversation)return <span hidden/>;
  return <div className={styles.task} data-thread-task="" dir="auto"><strong>{task.author.name}</strong>{task.text}</div>;
}

const none=[] as const;
export function ThreadControl({session,conversation,show}:SessionPartProps & {show:()=>void}){
  const me=useMe(),person=me?.kind==='person'?me.person:'';
  const [t]=useLanguage(person);
  const hold=useHeld(Threads,{session},none);
  const can=hold.kind==='ready'?hold.held.can:undefined;
  const send=can?.send,configure=can?.configure;
  const action=useAction(send),title=useAction(configure);
  const {refresh}=useThreads(session);
  const editor=Composer.useActions();
  const {disabled,readOnly}=Composer.useStatus();
  const allowed=Composer.useValue(v=>v.length===1&&typeof v[0]==='string'&&!!v[0].trim()&&v[0].length<=32000);
  const direct=allowed&&!!send&&!!can?.read&&!!person&&!disabled&&!readOnly;
  async function submit(){
    const draft=editor.getValue(),text=draft[0];
    if(!send||!direct||action.pending||draft.length!==1||typeof text!=='string'||!text.trim()||text.length>32000)return;
    const result=await action.run(async ctx=>{
      let pending;
      try{pending=await receipt([person,session,conversation],text,sessionStorage,uuidv7)}
      catch{throw Error(t.threadStorage)}
      ctx.abortSignal?.throwIfAborted();
      const target=await send.dispatch({parent:conversation,text,id:pending.id},ctx);
      try{pending.done()}catch{/* A storage failure must not reject an accepted send. */}
      return target;
    });
    if(result.kind!=='done')return;
    // Never erase edits made while waiting for the worker.
    if(editor.getValue()===draft&&editor.insert('',{at:{start:0,end:text.length}}))editor.clearHistory();
    refresh();
    if(configure&&enabled(person))void title.run(ctx=>configure.suggest({conversation:result.value,automatic:true},ctx)).then(refresh,()=>{});
  }
  return <><Button hierarchy="tertiary" density="compact" type="button" data-thread-control=""
    data-thread-send={direct?'':undefined} title={direct?t.sendThread:t.openThreads}
    iconStart={direct?<SubdirectoryArrowRightIcon/>:<ChatBubbleIcon/>}
    disabled={action.pending} onClick={direct?submit:show}>
    <span className={styles.labels}>
      <span aria-hidden={direct}>Threads</span>
      <span aria-hidden={!direct}>{t.inThread}</span>
    </span>
  </Button>
    {action.error&&<span role="alert">{action.error}</span>}</>;
}
