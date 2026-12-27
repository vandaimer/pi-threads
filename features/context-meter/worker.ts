import { invalid, type Context } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { Resolve } from "../../worker.ts";
import { requireThread } from "../../index-worker.ts";
import { t } from "../../strings.ts";
import { measure } from "./meter.ts";

export function contextMeter(resolve: Resolve) {
  return {
    async meter({ conversation }: { conversation: ConversationKey }, ctx: Context) {
      const { open, main } = await resolve(ctx);
      const { id, at } = await open.durable.commit((tx) => requireThread(tx, main, conversation), ctx);
      const thread = await open.durable.conversation(id, ctx);
      if (!thread) throw invalid("args", t.missing);
      const view = await thread.context(ctx);
      const { model } = await thread.agent(ctx);
      return { ...measure(view, at), provider: model?.provider ?? "", model: model?.modelId ?? "" };
    },
  };
}
