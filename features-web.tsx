import type {Context} from '@earendil-works/pi-roam/v1';
import type {ConversationKey} from '@earendil-works/pi-roam/v1/harness';
import type {Hold} from '@earendil-works/pi-roam/v1/web';
import type {ReactElement,ReactNode,ComponentType,RefObject} from 'react';
import type {SessionId} from '@earendil-works/pi-roam/v1';
import type {SessionPartProps} from '@earendil-works/pi-roam/v1/web/transcript';
import type {ThreadInfo,Threads} from './contract.ts';
import type {useThreads} from './catalog.tsx';
import {SourcePreview} from './features/source-preview/web.tsx';
import {ThreadMeter} from './features/context-meter/web.tsx';
import {TitleSettings,useAutomaticTitle,useTitleExtras} from './features/automatic-titles/web.tsx';
import {syncBeforeSubmit} from './features/model-sync/web.ts';
import {unreadIndicator} from './features/unread-indicator/web.tsx';
import {useSendToThread} from './features/send-to-thread/web.tsx';

export type BeforeSubmit=(configure:NonNullable<Configure>,
  target:{parent:ConversationKey;conversation:ConversationKey},ctx:Context)=>Promise<boolean>;
const submission:{beforeSubmit?:BeforeSubmit}={
  beforeSubmit:syncBeforeSubmit,
};
export const beforeSubmit=submission.beforeSubmit;

export type FooterProps=Pick<ThreadInfo,'conversation'|'at'> & {session:SessionId;locale:string;tail:number;busy:boolean};
const footer:{component?:(props:FooterProps)=>ReactElement|null}={
  component:ThreadMeter,
};
export const ThreadFooter=footer.component??(()=>null);

type Configure=Extract<Hold<typeof Threads>,{kind:'ready'}>['held']['can']['configure'];
export type UseAfterFirstSend=(person:string,configure:Configure,refresh:()=>void)=>((conversation:ConversationKey)=>void)|undefined;
export type ThreadExtras={
  person:string;configure:Configure;selected:Pick<ThreadInfo,'conversation'|'at'>|undefined;
  item:ThreadInfo|undefined;catalog:ReturnType<typeof useThreads>;
};
export type OptionEditor={close:()=>void;saving:boolean;setSaving:(saving:boolean)=>void};
export type ThreadOption={label:string;icon:ReactElement;editor:(props:OptionEditor)=>ReactElement};
type ComposerAction={
  active:boolean; label:string; title:string; icon:ReactElement;
  pending:boolean; error:string|undefined; submit:()=>void;
};
// Select hooks once, never during render. Inject the follow-up in both send paths.
const features:{
  useComposerAction?:(props:SessionPartProps,useAfterFirstSend:UseAfterFirstSend)=>ComposerAction;
  useAfterFirstSend?:UseAfterFirstSend;
  useThreadExtras?:(props:ThreadExtras)=>{notice:ReactNode;option:ThreadOption|undefined};
  ThreadSettings?:ComponentType<{person:string}>;
}={
  useComposerAction:useSendToThread,
  useAfterFirstSend:useAutomaticTitle,
  useThreadExtras:useTitleExtras,
  ThreadSettings:TitleSettings,
};
export const ThreadSettings=features.ThreadSettings;
export const useThreadExtras=features.useThreadExtras??(()=>undefined);
export const useAfterFirstSend=features.useAfterFirstSend??(()=>undefined);
const useAction=features.useComposerAction??(()=>undefined);
export function useComposerAction(props:SessionPartProps){return useAction(props,useAfterFirstSend)}

export type TranscriptProps=SessionPartProps & Pick<ThreadInfo,'at'> & {
  pane:RefObject<HTMLDivElement|null>;locale:string;
};
const transcript:{preview?:ComponentType<TranscriptProps>}={
  preview:SourcePreview,
};
export const TranscriptPreview=transcript.preview;

export type ThreadStatus={
  label:(row:ThreadInfo,locale:string,list?:boolean)=>ReactElement|null;
  badge:(rows:readonly ThreadInfo[],locale:string)=>ReactElement|null;
  menu:(row:ThreadInfo,locale:string)=>ReactElement|null;
  shown:(row:ThreadInfo,at:number)=>void;
};
export type ThreadStatusStore={poll:(rows:readonly ThreadInfo[])=>boolean;snapshot:()=>ThreadStatus};
const statusFeatures:{create?:(key:string,notify:()=>void)=>ThreadStatusStore}={
  create:unreadIndicator,
};
export const createThreadStatus=statusFeatures.create;
