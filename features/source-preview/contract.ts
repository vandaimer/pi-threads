import { method, obj, str } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";

export const methods = { excerpt: method(obj({ conversation: ConversationKey }), str({ max: 600 })) };
export const read = ["excerpt"] as const;
