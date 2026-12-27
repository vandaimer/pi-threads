import { method, obj, bool, type Static } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";

const request = obj({ conversation: ConversationKey, automatic: bool() });
export type TitleRequest = Static<typeof request>;
export const methods = { suggest: method(request, bool()) };
export const configure = ["suggest"] as const;
