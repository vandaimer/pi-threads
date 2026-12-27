import { focus } from "./context.ts";
import { ThreadOrigin } from "./index-worker.ts";
import { t } from "./strings.ts";
import type { Tx, ConversationId, EntryId, Cursor } from "@earendil-works/pi-durable";

// Read and create in one serialized commit. Only direct, unowned forks of main.
export async function threadFor(tx: Tx, main: ConversationId, at: EntryId) {
  const page = await tx.scanEntries({ conversationId: main, minEntryId: at, maxEntryId: at }, 1);
  const root = page.items[0];
  if (
    !root ||
    !["pi.harness.input", "pi.assistant"].includes(root.kind) ||
    (root.kind === "pi.harness.input" && (root.data as { author?: { kind?: string } })?.author?.kind !== "person") ||
    !["user", "assistant"].includes(root.model?.[0]?.role ?? "") ||
    (root.model?.[0]?.role === "assistant" && root.model[0].content.some((p) => p.type === "toolCall"))
  )
    throw new Error(t.root);
  let cursor: Cursor | undefined;
  do {
    const batch = await tx.scanConversations({}, 100, cursor);
    for (const c of batch.items) {
      if (c.owner || c.parent?.conversationId !== main || c.parent.at !== at) continue;
      const origin = await tx.doc(ThreadOrigin, c.id);
      if (origin.thread === c.id && origin.parent === main && origin.at === at) return c.id;
    }
    cursor = batch.next;
  } while (cursor);
  const child = await tx.forkConversation(main, at, { ownership: { kind: "ownerless" } });
  Object.assign(await tx.doc(ThreadOrigin, child.id), { thread: child.id, parent: main, at });
  await focus(tx, child.id, at, root);
  return child.id;
}

// Snapshot the history for on-demand reads, but never select a message or
// reuse a sibling. The first visible context entry belongs to the child.
export async function independentThread(tx: Tx, main: ConversationId) {
  const snapshot = await tx.latestEntryId(main);
  const options = { ownership: { kind: "ownerless" as const } };
  const child = snapshot ? await tx.forkConversation(main, snapshot, options) : await tx.createConversation(options);
  const boundary = await tx.appendEntry(child.id, { kind: "pithreads.core.independent", data: {}, head: "self" });
  Object.assign(await tx.doc(ThreadOrigin, child.id), {
    thread: child.id,
    parent: main,
    snapshot: snapshot ?? 0,
    at: boundary.id,
    boundary: boundary.id,
  });
  return child.id;
}
