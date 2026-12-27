import { method, obj, str, type Static } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";

const request = obj({ parent: ConversationKey, text: str({ min: 1, max: 32000 }), id: str({ min: 36, max: 36 }) });
export type DispatchRequest = Static<typeof request>;
export const methods = { dispatch: method(request, ConversationKey) };
export const send = ["dispatch"] as const;
