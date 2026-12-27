import type { RequireActiveMain } from "../../worker.ts";
import type { DispatchRequest } from "./contract.ts";
import { invalid, type Context } from "@earendil-works/pi-roam/v1";
import { conversationId, conversationKey, type InputAuthor } from "@earendil-works/pi-roam/v1/harness";
import type { OpenHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import type { ConversationId, EntryId } from "@earendil-works/pi-durable";
import { defineDoc } from "@earendil-works/pi-roam/v1/worker";
import { ThreadOrigin } from "../../index-worker.ts";

type Author = Extract<InputAuthor, { kind: "person" }>;

// One durable receipt per origin. A retry after a lost response must target the
// same conversation and use the same harness request id, even across a restart.
const Receipts = defineDoc<{ items: Record<string, { at: EntryId; child?: ConversationId }> }>({
  kind: "pithreads.core.receipts",
  scope: "conversation",
  version: 1,
  history: "latest",
  fork: "initial",
  initial: () => ({ items: {} }),
  checkpointWhen: () => true,
});

export async function publish(
  open: OpenHarness,
  main: ConversationId,
  author: Author,
  text: string,
  request: string,
  ctx: Context,
) {
  // Durable can only fork at a committed entry. Save the receipt alongside it.
  await open.durable.commit(async (tx) => {
    const { items } = await tx.doc(Receipts, main);
    if (items[request]) {
      const root = await tx.entry(items[request].at);
      if (root?.kind !== "pithreads.core.task" || (root.data as { text: string }).text !== text)
        throw invalid("args", "Conflicting thread request");
      return;
    }
    const root = await tx.appendEntry(main, {
      kind: "pithreads.core.task",
      data: { text, author, main: conversationKey(main) },
    });
    items[request] = { at: root.id };
  }, ctx);
  return open.durable.commit(async (tx) => {
    const item = (await tx.doc(Receipts, main)).items[request]!;
    if (item.child) return item.child;
    const child = await tx.forkConversation(main, item.at, { ownership: { kind: "ownerless" } });
    const boundary = await tx.appendEntry(child.id, { kind: "pithreads.core.independent", data: {}, head: "self" });
    Object.assign(await tx.doc(ThreadOrigin, child.id), {
      thread: child.id,
      parent: main,
      at: item.at,
      direct: true,
      boundary: boundary.id,
    });
    item.child = child.id;
    return child.id;
  }, ctx);
}

async function dispatch(
  open: OpenHarness,
  main: ConversationId,
  author: Author,
  text: string,
  id: string,
  ctx: Context,
) {
  if (!text.trim()) throw invalid("args", "Empty thread request");
  const requestId = `pithreads:${author.person}:${id}`;
  const child = await publish(open, main, author, text, requestId, ctx);
  const conversation = conversationKey(child);
  await open.submit(conversation, { author, text, requestId }, ctx);
  return conversation;
}

export function sendToThread(requireActiveMain: RequireActiveMain) {
  return {
    async dispatch({ parent, text, id }: DispatchRequest, ctx: Context) {
      const { open, main, author } = await requireActiveMain(parent, ctx);
      return dispatch(open, conversationId(main), author, text, id, ctx);
    },
  };
}
