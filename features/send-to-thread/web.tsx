import { Composer } from "@earendil-works/elanor-react";
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import { SubdirectoryArrowRightIcon, useAction, useHeld, useMe } from "@earendil-works/pi-roam/v1/web";
import type { SessionPartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { receipt } from "./receipt.ts";
import { Threads } from "../../contract.ts";
import type { useThreads } from "../../catalog.tsx";
import type { UseAfterFirstSend } from "../../features-web.tsx";
import { useLanguage } from "../../preferences.ts";
import { en, ptBR } from "./strings.ts";

const none = [] as const;
export function useSendToThread(
  { session, conversation }: SessionPartProps,
  useAfterFirstSend: UseAfterFirstSend,
  useCatalog: typeof useThreads,
) {
  const me = useMe(),
    person = me?.kind === "person" ? me.person : "";
  const [language] = useLanguage(person);
  const t = language.localeCode === "pt-BR" ? ptBR : en;
  const hold = useHeld(Threads, { session }, none);
  const can = hold.kind === "ready" ? hold.held.can : undefined;
  const send = can?.send,
    configure = can?.configure;
  const action = useAction(send);
  const { refresh } = useCatalog(session);
  const afterFirstSend = useAfterFirstSend(person, configure, refresh);
  const editor = Composer.useActions();
  const { disabled, readOnly } = Composer.useStatus();
  const allowed = Composer.useValue(
    (v) => v.length === 1 && typeof v[0] === "string" && !!v[0].trim() && v[0].length <= 32000,
  );
  const direct = allowed && !!send && !!can?.read && !!person && !disabled && !readOnly;
  async function submit() {
    const draft = editor.getValue(),
      text = draft[0];
    if (
      !send ||
      !direct ||
      action.pending ||
      draft.length !== 1 ||
      typeof text !== "string" ||
      !text.trim() ||
      text.length > 32000
    )
      return;
    const result = await action.run(async (ctx) => {
      let pending;
      try {
        pending = await receipt([person, session, conversation], text, sessionStorage, uuidv7);
      } catch {
        throw Error(t.threadStorage);
      }
      ctx.abortSignal?.throwIfAborted();
      const target = await send.dispatch({ parent: conversation, text, id: pending.id }, ctx);
      try {
        pending.done();
      } catch {
        /* A storage failure must not reject an accepted send. */
      }
      return target;
    });
    if (result.kind !== "done") return;
    // Never erase edits made while waiting for the worker.
    if (editor.getValue() === draft && editor.insert("", { at: { start: 0, end: text.length } })) editor.clearHistory();
    refresh();
    afterFirstSend?.(result.value);
  }
  return {
    active: direct,
    label: t.inThread,
    title: t.sendThread,
    icon: <SubdirectoryArrowRightIcon />,
    pending: action.pending,
    error: action.error,
    submit,
  };
}
