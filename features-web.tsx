import type {ReactElement} from 'react';
import type {SessionPartProps} from '@earendil-works/pi-roam/v1/web/transcript';
import {useSendToThread} from './features/send-to-thread/web.tsx';

type ComposerAction={
  active:boolean; label:string; title:string; icon:ReactElement;
  pending:boolean; error:string|undefined; submit:()=>void;
};
// One contextual action on the existing button. Select the hook once, never during render.
const features:{useComposerAction?:(props:SessionPartProps)=>ComposerAction}={
  useComposerAction:useSendToThread,
};
export const useComposerAction=features.useComposerAction??(()=>undefined);
