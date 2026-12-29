import { clip, SOURCE_LIMIT, TITLE_LIMIT } from "./text.ts";
import { t } from "./strings.ts";
import type {
  ConversationId,
  ConversationRecord,
  Cursor,
  EntryId,
  EntryRecord,
  TaskId,
  Tx,
} from "@earendil-works/pi-durable";
import { type Context, invalid } from "@earendil-works/pi-roam/v1";
import {
  type ConversationKey,
  conversationId,
  conversationKey,
  INPUT_ENTRY,
  inputAuthor,
  saidParts,
} from "@earendil-works/pi-roam/v1/harness";
import { defineDoc, InboxDoc, LiveDoc } from "@earendil-works/pi-roam/v1/worker";
import type { OpenHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import type { ThreadInfo } from "./contract.ts";

const FALLBACK_TITLE_LIMIT = 72;

// Never adopt other forks, even at the same entry.
export const ThreadOrigin = defineDoc<{
  thread: number;
  parent: number;
  at: number;
  direct?: boolean;
  snapshot?: number;
  boundary?: number;
  initial?: number;
}>({
  kind: "pithreads.core.origin",
  version: 1,
  scope: "conversation",
  history: "latest",
  fork: "initial",
  initial: () => ({ thread: 0, parent: 0, at: 0 }),
  checkpointWhen: () => true,
});
export const ThreadTitle = defineDoc<{ title: string; task?: number; generated?: boolean }>({
  kind: "pithreads.core.title",
  version: 1,
  scope: "conversation",
  history: "latest",
  fork: "initial",
  initial: () => ({ title: "" }),
  checkpointWhen: () => true,
});

export async function origin(tx: Tx, main: ConversationId, c: ConversationRecord) {
  if (c.owner || c.id === main || (c.parent && c.parent.conversationId !== main)) return;
  const mark = await tx.doc(ThreadOrigin, c.id);
  if (mark.thread !== c.id || mark.parent !== main) return;
  if (mark.snapshot !== undefined) {
    if (mark.snapshot === (c.parent?.at ?? 0) && mark.at === mark.boundary) return mark.at as EntryId;
    return;
  }
  if (c.parent && mark.at === c.parent.at) return c.parent.at;
}

export async function requireThread(tx: Tx, main: ConversationKey, key: ConversationKey) {
  const id = conversationId(key);
  const c = Number.isSafeInteger(id) && conversationKey(id) === key ? await tx.conversation(id) : undefined;
  const at = c && (await origin(tx, conversationId(main), c));
  if (!at) throw invalid("args", t.missing);
  return { id, at };
}

function clean(text: string) {
  return text.replace(/\s+/gu, " ").trim();
}

// undefined = not a message. An attachment-only input still counts. Match the
// sessions reporter's final-answer test, but never include thinking in previews.
export function rawMessage(entry: EntryRecord): string | undefined {
  const m = entry.model?.[0];
  if (entry.kind === INPUT_ENTRY && m?.role === "user" && inputAuthor(entry)?.kind === "person") {
    if (typeof m.content === "string") return "";
    return saidParts(m.content, entry)
      .map((p) => (p.type === "text" ? p.text : ""))
      .join(" ");
  }
  if (entry.kind !== "pi.assistant" || m?.role !== "assistant" || m.content.some((p) => p.type === "toolCall")) return;
  const text = m.content.map((p) => (p.type === "text" ? p.text : "")).join(" ");
  if (text.trim() || m.content.some((p) => p.type === "thinking" && p.thinking.trim())) return text;
}

export function message(entry: EntryRecord) {
  const text = rawMessage(entry);
  return text === undefined ? undefined : clip(clean(text), SOURCE_LIMIT);
}

// Entries are append-only. Cache the scanned tail separately from the last
// counted message (tool steps advance only the former). Never cache live state.
type Summary = {
  tail: EntryId;
  last?: EntryId;
  first?: string;
  count: number;
  lastAnswer: EntryId | 0;
  answeredAt: number;
};
const summaries = new WeakMap<OpenHarness["durable"], Map<ConversationId, Summary>>();

async function history(tx: Tx, id: ConversationId, at: EntryId, cache: Map<ConversationId, Summary>) {
  const tail = (await tx.latestEntryId(id)) ?? at;
  const previous = cache.get(id);
  if (previous?.tail === tail) return previous;
  const start: Summary =
    previous && previous.tail <= tail ? previous : { tail: at, count: 0, lastAnswer: 0, answeredAt: 0 };
  let { last, first, count, lastAnswer, answeredAt } = start;
  let cursor: Cursor | undefined;
  do {
    const page = await tx.scanEntries({ conversationId: id, minEntryId: start.tail, order: "ascending" }, 100, cursor);
    for (const e of page.items) {
      if (e.id <= start.tail || e.conversationId !== id) continue;
      const text = message(e);
      if (text === undefined) continue;
      count++;
      last = e.id;
      const model = e.model?.[0];
      if (model?.role === "assistant") {
        lastAnswer = e.id;
        answeredAt = Number.isSafeInteger(model.timestamp) && model.timestamp > 0 ? model.timestamp : 0;
      }
      if (first === undefined && e.kind === INPUT_ENTRY) first = text;
    }
    cursor = page.next;
  } while (cursor);
  const summary = { tail, count, last, first, lastAnswer, answeredAt };
  cache.set(id, summary);
  return summary;
}

export async function listThreads(open: OpenHarness, main: ConversationKey, ctx: Context): Promise<ThreadInfo[]> {
  return open.durable.commit(async (tx) => {
    let cache = summaries.get(open.durable);
    if (!cache) summaries.set(open.durable, (cache = new Map()));
    const items: ThreadInfo[] = [];
    let cursor: Cursor | undefined;
    do {
      const page = await tx.scanConversations({}, 100, cursor);
      for (const c of page.items) {
        const at = await origin(tx, conversationId(main), c);
        if (!at) continue;
        const { count, last, first, lastAnswer, answeredAt } = await history(tx, c.id, at, cache);
        if (!last) continue;
        const { title, task } = await tx.doc(ThreadTitle, c.id);
        const pending = !title && task ? await tx.task(task as TaskId) : undefined;
        const unnamed = !title && !!first && (!pending || pending.state.status === "terminal");
        const live = await tx.doc(LiveDoc, c.id);
        const busy = !!(live.run || live.compactions?.length || (await tx.doc(InboxDoc, c.id)).items.length);
        items.push({
          conversation: conversationKey(c.id),
          parent: main,
          at: (await tx.doc(ThreadOrigin, c.id)).snapshot === undefined ? at : 0,
          count,
          last,
          busy,
          lastAnswer,
          answeredAt,
          unnamed,
          titleFailed: unnamed && !!task,
          title: title || clip(first ?? "", FALLBACK_TITLE_LIMIT).trimEnd() || `Thread #${at}`,
        });
      }
      cursor = page.next;
    } while (cursor);
    return items.sort((a, b) => b.last - a.last);
  }, ctx);
}

export async function sources(open: OpenHarness, main: ConversationKey, before: number, ctx: Context) {
  return open.durable.commit(async (tx) => {
    const page = await tx.scanEntries(
      {
        conversationId: conversationId(main),
        order: "descending",
        ...(before ? { maxEntryId: (before - 1) as EntryId } : {}),
      },
      60,
    );
    const items = page.items.flatMap((entry) => {
      // Preserve Markdown block boundaries in the source picker.
      const text = rawMessage(entry);
      return text === undefined
        ? []
        : [{ at: entry.id, assistant: entry.kind === "pi.assistant", text: clip(text.trim(), SOURCE_LIMIT) }];
    });
    return { items, next: page.next ? (page.items.at(-1)?.id ?? 0) : 0 };
  }, ctx);
}

export async function renameThread(
  open: OpenHarness,
  main: ConversationKey,
  conversation: ConversationKey,
  title: string,
  ctx: Context,
) {
  // Reject oversized manual titles instead of silently clipping them like generated titles.
  const text = clean(title);
  if (!text || text.length > TITLE_LIMIT) throw invalid("args", t.length);
  await open.durable.commit(async (tx) => {
    const { id } = await requireThread(tx, main, conversation);
    const doc = await tx.doc(ThreadTitle, id);
    doc.title = text;
    doc.generated = false;
  }, ctx);
}
