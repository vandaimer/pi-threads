import type {ReactElement} from 'react';
import type {SessionPartProps} from '@earendil-works/pi-roam/v1/web/transcript';
import {useSendToThread} from './features/send-to-thread/web.tsx';

import type {SessionId} from '@earendil-works/pi-roam/v1';
import type {ThreadInfo} from './contract.ts';
import {ThreadMeter} from './features/context-meter/web.tsx';

export type FooterProps=Pick<ThreadInfo,'conversation'|'at'> & {session:SessionId;locale:string;tail:number;busy:boolean};
const footer:{component?:(props:FooterProps)=>ReactElement|null}={
  component:ThreadMeter,
};
export const ThreadFooter=footer.component??(()=>null);

type ComposerAction={
  active:boolean; label:string; title:string; icon:ReactElement;
  pending:boolean; error:string|undefined; submit:()=>void;
};
// One contextual action on the existing button. Select the hook once, never during render.
const features:{useComposerAction?:(props:SessionPartProps)=>ComposerAction}={
  useComposerAction:useSendToThread,
};
export const useComposerAction=features.useComposerAction??(()=>undefined);
