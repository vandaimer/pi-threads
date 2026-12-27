import { int, obj, str, method, type Static } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";

const count = int({ min: 0 });
export const Meter = obj({
  used: count,
  source: count,
  system: count,
  chat: count,
  tools: count,
  provider: str(),
  model: str(),
});
export type Meter = Static<typeof Meter>;

export const methods = {
  meter: method(obj({ conversation: ConversationKey }), Meter),
};
export const read = ["meter"] as const;
