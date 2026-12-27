import { featureExtensions, featureHandlers } from "./features-worker.ts";
import { t } from "./strings.ts";
import { defineFacet, until, invalid, type Context } from "@earendil-works/pi-roam/v1";
import {
  conversationId,
  conversationKey,
  type ConversationKey,
  type InputAuthor,
} from "@earendil-works/pi-roam/v1/harness";
import { admitBySessionAccess } from "@earendil-works/pi-roam/v1/worker";
import {
  HarnessPlugins,
  SessionHarness,
  SessionSettings,
  type OpenHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { Threads } from "./contract.ts";
import { contextExtension, prepareThread } from "./context.ts";
import { independentThread, threadFor } from "./fork.ts";
import { listThreads, renameThread, sources, requireThread } from "./index-worker.ts";

export type Resolve = (ctx: Context) => Promise<{ open: OpenHarness; main: ConversationKey }>;
export type RequireActiveMain = (
  parent: ConversationKey,
  ctx: Context,
) => Promise<{
  open: OpenHarness;
  main: ConversationKey;
  author: Extract<InputAuthor, { kind: "person" }>;
}>;

export default defineFacet((host, facet) => {
  facet.contribute(HarnessPlugins, [...featureExtensions, contextExtension]);
  host.serve(
    Threads,
    (_params, principal, _admitted, self) => {
      const harness = self.registry(SessionHarness),
        settings = self.registry(SessionSettings);
      async function resolve(ctx: Context) {
        if (principal?.kind !== "person") throw invalid("args", t.person);
        const open = await until(harness, (v) => v !== undefined, ctx);
        const current = await until(settings, (v) => v !== undefined, ctx);
        if (!open || !current?.known || current.ended) throw invalid("args", t.session);
        return { open, main: current.main };
      }
      const requireActiveMain: RequireActiveMain = async (parent, ctx) => {
        const { open, main } = await resolve(ctx);
        if (main !== parent || principal?.kind !== "person") throw invalid("args", t.main);
        await open.ready(ctx);
        const active = await resolve(ctx);
        if (active.open !== open || active.main !== main || open.closing) throw invalid("args", t.main);
        return { open, main, author: { kind: "person", person: principal.person, name: principal.name } };
      };
      return {
        ...featureHandlers(requireActiveMain, resolve),
        async independent({ parent }, ctx) {
          const { open, main } = await resolve(ctx);
          if (main !== parent) throw invalid("args", t.main);
          await open.ready(ctx);
          return conversationKey(await open.durable.commit((tx) => independentThread(tx, conversationId(main)), ctx));
        },
        async branch({ parent, at }, ctx) {
          const { open, main } = await resolve(ctx);
          if (main !== parent) throw invalid("args", t.main);
          return conversationKey(await open.durable.commit((tx) => threadFor(tx, conversationId(main), at), ctx));
        },
        async prepare({ conversation }, ctx) {
          const { open, main } = await resolve(ctx);
          await open.ready(ctx);
          return open.durable.commit(async (tx) => {
            const { id, at } = await requireThread(tx, main, conversation);
            return prepareThread(tx, id, at);
          }, ctx);
        },
        async list(_, ctx) {
          const { open, main } = await resolve(ctx);
          return listThreads(open, main, ctx);
        },
        async rename({ conversation, title }, ctx) {
          const { open, main } = await resolve(ctx);
          await renameThread(open, main, conversation, title, ctx);
          return null;
        },
        async sources({ before }, ctx) {
          const { open, main } = await resolve(ctx);
          return sources(open, main, before, ctx);
        },
      };
    },
    { admit: admitBySessionAccess(Threads) },
  );
});
