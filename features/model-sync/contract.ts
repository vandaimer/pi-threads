import {method,obj,bool,type Static} from '@earendil-works/pi-roam/v1';
import {ConversationKey} from '@earendil-works/pi-roam/v1/harness';

const request=obj({parent:ConversationKey,conversation:ConversationKey});
export type SyncRequest=Static<typeof request>;
export const methods={sync:method(request,bool())};
export const configure=['sync'] as const;
