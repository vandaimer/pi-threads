import { SOURCE_LIMIT, TITLE_LIMIT } from "./text.ts";
import * as features from "./features-contract.ts";
import { SessionId, Session, obj, int, method, str, bool, arr, type Static } from "@earendil-works/pi-roam/v1";
import type { EntryId } from "@earendil-works/pi-durable";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { threadsPlugin as threads } from "./plugin.ts";

const entry = int<EntryId>({ min: 1 });
export const Source = obj({ at: entry, assistant: bool(), text: str({ max: SOURCE_LIMIT }) });
export type Source = Static<typeof Source>;
export const ThreadInfo = obj({
  conversation: ConversationKey,
  parent: ConversationKey,
  at: int<EntryId | 0>({ min: 0 }), // 0 = no source message
  title: str({ max: TITLE_LIMIT }),
  unnamed: bool(),
  titleFailed: bool(),
  count: int({ min: 1 }),
  busy: bool(),
  last: entry,
  lastAnswer: int<EntryId | 0>({ min: 0 }),
  answeredAt: int({ min: 0 }),
});
export type ThreadInfo = Static<typeof ThreadInfo>;

export const Threads = threads.remote("threads", {
  version: features.version,
  params: { session: SessionId },
  hostAddress: ({ session }) => Session({ session }),
  admission: obj({}),
  state: {},
  methods: {
    list: method(obj({}), arr(ThreadInfo)),
    ...features.methods,
    independent: method(obj({ parent: ConversationKey }), ConversationKey),
    branch: method(obj({ parent: ConversationKey, at: entry }), ConversationKey),
    prepare: method(obj({ conversation: ConversationKey }), bool()),
    rename: method(obj({ conversation: ConversationKey, title: str({ min: 1, max: TITLE_LIMIT }) })),
    sources: method(obj({ before: int({ min: 0 }) }), obj({ items: arr(Source), next: int({ min: 0 }) })),
  },
  ticks: {
    read: { gives: ["list", "sources", ...features.read] },
    send: { gives: [...features.send, "independent", "branch", "rename", "prepare"] },
    configure: { gives: [...features.configure] },
  },
});
