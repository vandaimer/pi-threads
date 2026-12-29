import { PREVIEW_LIMIT, PREVIEW_MIN_LENGTH, PREVIEW_MIN_LINES } from "./limits.ts";
import { clip } from "../../text.ts";
import type { Resolve } from "../../worker.ts";
import { rawMessage, requireThread, ThreadOrigin } from "../../index-worker.ts";
import type { Context } from "@earendil-works/pi-roam/v1";
import { conversationId, type ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { OpenHarness } from "@earendil-works/pi-roam/v1/worker/harness";

export function sourcePreview(resolve: Resolve) {
  return {
    async excerpt({ conversation }: { conversation: ConversationKey }, ctx: Context) {
      const { open, main } = await resolve(ctx);
      return excerpt(open, main, conversation, ctx);
    },
  };
}

// Only the saved origin of a verified thread. Keep line breaks for the preview.
export async function excerpt(open: OpenHarness, main: ConversationKey, key: ConversationKey, ctx: Context) {
  return open.durable.commit(async (tx) => {
    const { id, at } = await requireThread(tx, main, key);
    if ((await tx.doc(ThreadOrigin, id)).snapshot !== undefined) return "";
    const page = await tx.scanEntries({ conversationId: conversationId(main), minEntryId: at, maxEntryId: at }, 1);
    const entry = page.items[0];
    const text = entry && rawMessage(entry)?.trim();
    if (!text) return "";
    const needsPreview = text.length >= PREVIEW_MIN_LENGTH || text.split("\n").length >= PREVIEW_MIN_LINES;
    return needsPreview ? clip(text, PREVIEW_LIMIT) : "";
  }, ctx);
}
