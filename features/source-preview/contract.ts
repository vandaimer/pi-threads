import { PREVIEW_LIMIT } from "./limits.ts";
import { method, obj, str } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";

export const methods = { excerpt: method(obj({ conversation: ConversationKey }), str({ max: PREVIEW_LIMIT })) };
export const read = ["excerpt"] as const;
