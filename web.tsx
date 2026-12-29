import { TITLE_LIMIT } from "./text.ts";
import {
  type ThreadStatus,
  TranscriptPreview,
  beforeSubmit,
  ThreadFooter,
  useComposerAction,
  useThreadExtras,
  useAfterFirstSend,
  type ThreadOption,
} from "./features-web.tsx";
import { Button, IconButton, Input } from "@earendil-works/elanor-react";
import { defineFacet, uuidv7, Translations, type SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { Mentions } from "@earendil-works/pi-roam/v1/mentions";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import {
  PiSettings,
  ErrorLine,
  ArrowBackIcon,
  RefreshIcon,
  AddIcon,
  ReplyIcon,
  CheckIcon,
  CloseIcon,
  Menu,
  MoreHorizIcon,
  EditIcon,
  ChatBubbleIcon,
  plugin,
  useAction,
  useHeld,
  useMe,
} from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import {
  entryRenderer,
  type EntryRendererProps,
  composerPart,
  type ComposerButtonProps,
  SessionParts,
  sidePart,
  type SessionPartProps,
  type SidePartProps,
  Transcript,
  Composer,
  TranscriptDock,
  AttachDrop,
  type ComposerHandle,
  TranscriptEntryLink,
  useSessionSide,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { threadsPlugin } from "./plugin.ts";
import { Threads, type Source, type ThreadInfo } from "./contract.ts";
import { useThreads } from "./catalog.tsx";
import { en, ptBR } from "./strings.ts";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { Loading, SourcePicker, ThreadList, useSourcePicker } from "./thread-lists.tsx";
import { PersonalSettings, PiSettingsRow } from "./settings.tsx";
import { Inline, Rail, useSelection, useActiveThread } from "./inline.tsx";
import { useLanguage } from "./preferences.ts";
import styles from "./threads.module.css";

const messages = threadsPlugin.messages({ en: { title: "Threads", preferences: "Pi Threads" } });
const pane = plugin("pithreads.core").sidePart<undefined>("threads");
const none = [] as const;
const viewFields = ["view"] as const;
type Address = Pick<ThreadInfo, "conversation" | "at">;
type Props = { session: SessionId; main: ConversationKey; person: string };

// Task entries outlive the optional action that created them.
type Task = { text: string; main: string; author: { name: string } };
function TaskRow({ entry, conversation }: EntryRendererProps<Task>) {
  const task = entry.data;
  if (task.main !== conversation) return <span hidden />;
  return (
    <div className={styles.task} data-thread-task="" data-thread-anchor="existing" dir="auto">
      <strong>{task.author.name}</strong>
      {task.text}
    </div>
  );
}

function ThreadControl({ show, ...props }: SessionPartProps & { show: () => void }) {
  const me = useMe();
  const [t] = useLanguage(me?.kind === "person" ? me.person : "");
  const action = useComposerAction(props, useThreads);
  return (
    <>
      <Button
        hierarchy="tertiary"
        density="compact"
        type="button"
        data-thread-control=""
        data-thread-send={action?.active ? "" : undefined}
        title={action?.active ? action.title : t.openThreads}
        iconStart={action?.active ? action.icon : <ChatBubbleIcon />}
        disabled={action?.pending}
        onClick={action?.active ? action.submit : show}
      >
        <span className={styles.labels}>
          <span aria-hidden={!!action?.active}>Threads</span>
          {action && <span aria-hidden={!action.active}>{action.label}</span>}
        </span>
      </Button>
      {action?.error && <span role="alert">{action.error}</span>}
    </>
  );
}

function Control({ where }: ComposerButtonProps) {
  return where.session && where.conversation ? (
    <Header session={where.session} conversation={where.conversation} />
  ) : null;
}

function Header(props: SessionPartProps) {
  const main = useMainConversation(props.session);
  const side = useSessionSide();
  if (!side || main.kind !== "ready" || main.main !== props.conversation) return null;
  return (
    <>
      <ThreadControl key={props.session + props.conversation} {...props} show={() => side.open(pane)} />
      <Inline {...props} show={() => side.open(pane)} />
    </>
  );
}

function Panel({ session }: SidePartProps<undefined>) {
  const main = useMainConversation(session);
  const me = useMe();
  const [t] = useLanguage(me?.kind === "person" ? me.person : "");
  if (main.kind === "loading" || !me) return <Loading label={t.loading} />;
  if (main.kind !== "ready" || me.kind !== "person")
    return (
      <div className={styles.status} role="status">
        {me.kind !== "person" ? t.person : t.main}
      </div>
    );
  return (
    <Browser
      key={JSON.stringify([session, main.main, me.person])}
      session={session}
      main={main.main}
      person={me.person}
    />
  );
}

function Browser({ session, main, person }: Props) {
  const [t] = useLanguage(person);
  const [view, navigate] = useState<"list" | "picker" | Address>("list");
  const selected = typeof view === "object" ? view : undefined;
  const picking = view === "picker";
  useActiveThread(session, person, selected?.conversation);
  const requested = useSelection(session, person);
  useEffect(() => {
    if (requested) navigate(requested);
  }, [requested]);
  const catalog = useThreads(session);
  const [retake, setRetake] = useState(false);
  useEffect(() => {
    if (retake) setRetake(false);
  }, [retake]);
  const hold = useHeld(Threads, retake ? undefined : { session }, none);
  const can = hold.kind === "ready" ? hold.held.can : undefined;
  const read = can?.read,
    send = can?.send;
  const branch = useAction(send);
  const picker = useSourcePicker(read, picking);
  function open(address: Address) {
    navigate(address);
  }
  function back() {
    navigate("list");
    catalog.refresh();
  }
  function refresh() {
    if (unavailable) setRetake(true);
    catalog.refresh();
    picker.refresh();
  }
  async function start() {
    if (!send) return;
    const result = await branch.run((ctx) => send.independent({ parent: main }, ctx));
    if (result.kind === "done") open({ conversation: result.value, at: 0 });
  }
  async function choose(at: Source["at"]) {
    if (!send) return;
    const result = await branch.run((ctx) => send.branch({ parent: main, at }, ctx));
    if (result.kind === "done") open({ conversation: result.value, at });
  }
  const item = catalog.items.find((i) => i.conversation === selected?.conversation);
  const configure = can?.configure;
  const extras = useThreadExtras({ person, configure, selected, item, catalog });
  const unavailable = hold.kind === "unavailable" || hold.kind === "failed" || (hold.kind === "ready" && !read);
  const error = unavailable
    ? hold.kind === "ready"
      ? t.denied
      : t.unavailable
    : catalog.error === en.denied
      ? t.denied
      : catalog.error === en.unavailable
        ? t.unavailable
        : catalog.error || (!selected && (branch.error || (picking && picker.error)));
  const listProps = { t, catalog, canSend: !!send, hasError: !!error, open };
  return (
    <div className={styles.pane} lang={t === ptBR ? "pt-BR" : "en"}>
      <header className={styles.toolbar} data-pi-threads-header="">
        {(selected || picking) && (
          <IconButton aria-label={t.back} title={t.back} disabled={branch.pending} onClick={back}>
            <ArrowBackIcon />
          </IconButton>
        )}
        {selected && read ? (
          <Title
            key={selected.conversation}
            item={item}
            t={t}
            session={session}
            main={main}
            at={selected.at}
            statusMenu={item ? catalog.status?.menu(item, t.localeCode) : null}
            option={extras?.option}
            rename={catalog.rename}
          />
        ) : (
          <>
            {picking ? (
              <strong className={styles.threadTitle}>{t.fromMessage}</strong>
            ) : (
              send &&
              read && (
                <>
                  <Button
                    hierarchy="tertiary"
                    density="compact"
                    iconStart={<AddIcon />}
                    pending={branch.pending}
                    onClick={start}
                  >
                    {t.newThread}
                  </Button>
                  <Button
                    hierarchy="tertiary"
                    density="compact"
                    iconStart={<ReplyIcon />}
                    disabled={branch.pending}
                    onClick={() => {
                      picker.reset();
                      navigate("picker");
                    }}
                  >
                    {t.fromMessage}
                  </Button>
                </>
              )
            )}
            <IconButton className={styles.refresh} aria-label={t.refresh} title={t.refresh} onClick={refresh}>
              <RefreshIcon />
            </IconButton>
          </>
        )}
      </header>
      {extras?.notice}
      {error && (
        <div className={styles.error}>
          <ErrorLine text={error} />
        </div>
      )}
      {!read ? (
        !error && <Loading label={t.loading} />
      ) : selected ? (
        <Conversation
          at={selected.at}
          t={t}
          key={selected.conversation}
          session={session}
          conversation={selected.conversation}
          main={main}
          person={person}
          item={item}
          refresh={catalog.refresh}
          onShown={catalog.status?.shown}
        />
      ) : picking ? (
        <SourcePicker {...listProps} picker={picker} pending={branch.pending} choose={choose} />
      ) : (
        <ThreadList {...listProps} />
      )}
    </div>
  );
}

function Title({
  item,
  t,
  rename,
  option,
  session,
  main,
  at,
  statusMenu,
}: {
  session: SessionId;
  main: ConversationKey;
  at: Address["at"];
  statusMenu: ReturnType<ThreadStatus["menu"]> | undefined;
  item: ThreadInfo | undefined;
  t: typeof en;
  rename: ReturnType<typeof useThreads>["rename"];
  option: ThreadOption | undefined;
}) {
  const [draft, setDraft] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const restore = useRef(false);
  function closeEditor() {
    restore.current = true;
    setDraft(undefined);
    setConfirm(false);
  }
  useLayoutEffect(() => {
    if (restore.current && !saving) {
      restore.current = false;
      trigger.current?.focus();
    }
  }, [draft, confirm, saving]);
  if (draft === undefined || !rename || !item)
    return (
      <>
        <strong className={styles.threadTitle} dir="auto" title={item?.title}>
          {item?.title || t.newThread}
        </strong>
        {!!(at || statusMenu || (item && rename) || option) && (
          <Menu.Root>
            <Menu.Trigger
              ref={trigger}
              render={<IconButton />}
              aria-label={t.options}
              title={t.options}
              disabled={saving}
            >
              <MoreHorizIcon />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner align="end" sideOffset={4}>
                <Menu.Popup finalFocus={() => !confirm}>
                  {!!at && (
                    <TranscriptEntryLink session={session} conversation={main} entry={at}>
                      {(href) => (
                        <Menu.LinkItem href={href} icon={<ReplyIcon />}>
                          {t.source}
                        </Menu.LinkItem>
                      )}
                    </TranscriptEntryLink>
                  )}
                  {statusMenu}
                  {item && rename && (
                    <Menu.Item
                      icon={<EditIcon />}
                      onClick={() => {
                        setDraft(item.title);
                        setConfirm(false);
                        setError(false);
                      }}
                    >
                      {t.rename}
                    </Menu.Item>
                  )}
                  {option && (
                    <Menu.Item
                      icon={option.icon}
                      onClick={() => {
                        setConfirm(true);
                        setError(false);
                      }}
                    >
                      {option.label}
                    </Menu.Item>
                  )}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        )}
        {confirm && option && option.editor({ close: closeEditor, saving, setSaving })}
      </>
    );
  return (
    <form
      className={styles.edit}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing && !saving) {
          event.stopPropagation();
          closeEditor();
        }
      }}
      onSubmit={async (event) => {
        event.preventDefault();
        if (saving || !draft.trim()) return;
        setSaving(true);
        try {
          await rename(item.conversation, draft.trim());
          closeEditor();
        } catch {
          setError(true);
        } finally {
          setSaving(false);
        }
      }}
    >
      <Input
        aria-label={t.title}
        autoFocus
        value={draft}
        maxLength={TITLE_LIMIT}
        disabled={saving}
        onValueChange={(value) => {
          setDraft(value);
          setError(false);
        }}
      />
      <IconButton
        type="submit"
        aria-label={saving ? t.saving : t.save}
        title={t.save}
        disabled={saving || !draft.trim()}
      >
        <CheckIcon />
      </IconButton>
      <IconButton aria-label={t.cancel} title={t.cancel} type="button" disabled={saving} onClick={closeEditor}>
        <CloseIcon />
      </IconButton>
      {error && (
        <span className={styles.error} role="alert">
          {t.updateError}
        </span>
      )}
    </form>
  );
}

function Conversation({
  session,
  conversation,
  at,
  t,
  main,
  person,
  item,
  refresh,
  onShown,
}: SessionPartProps & {
  at: ThreadInfo["at"];
  t: typeof en;
  main: ConversationKey;
  person: string;
  refresh: () => void;
  item: ThreadInfo | undefined;
  onShown: ThreadStatus["shown"] | undefined;
}) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (item) onShown?.(item, shown);
  }, [shown, item, onShown]);
  const feed = useHeld(AgentConversation, { session, conversation }, viewFields);
  const threads = useHeld(Threads, { session }, none);
  const mentions = useHeld(Mentions, { session, conversation }, none);
  const check = mentions.kind === "ready" ? mentions.held.can.send?.check : undefined;
  const can = feed.kind === "ready" ? feed.held.can : undefined;
  const sender = can?.send;
  const view =
    feed.kind === "ready"
      ? (feed.held.data.view as { entries?: { id: number }[]; docs?: { "pi.live"?: { run?: unknown } } } | null)
      : null;
  const busy = view?.docs?.["pi.live"]?.run !== undefined;
  const configure = threads.kind === "ready" ? threads.held.can.configure : undefined;
  const afterFirstSend = useAfterFirstSend(person, configure, refresh);
  const sending = threads.kind === "ready" ? threads.held.can.send : undefined;
  const writes = sender !== undefined && !!sending;
  const stop = busy ? can?.stop?.abort : undefined;
  useEffect(() => {
    if (!busy) refresh();
  }, [busy, refresh]);
  const composer = useRef<ComposerHandle>(null);
  const pane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (at || !writes) return;
    const frame = requestAnimationFrame(() =>
      pane.current?.querySelector<HTMLElement>("[contenteditable=true]")?.focus(),
    );
    return () => cancelAnimationFrame(frame);
  }, [at, writes]);
  if (feed.kind === "unavailable" || feed.kind === "failed")
    return (
      <div className={styles.error} role="alert">
        {t.missing}
      </div>
    );
  return (
    <AttachDrop to={composer}>
      <div ref={pane} data-pi-threads-conversation="" className={styles.pane}>
        {!!at && TranscriptPreview && (
          <TranscriptPreview pane={pane} session={session} conversation={conversation} at={at} locale={t.localeCode} />
        )}
        <Transcript
          onShown={setShown}
          session={session}
          conversation={conversation}
          onQuote={writes ? (q) => composer.current?.quote(q) : undefined}
        />
        {writes && (
          <TranscriptDock>
            <Composer
              draft={session + "/" + conversation}
              where={{ workspace: session, session, conversation }}
              ref={composer}
              check={check ? (asked, ctx) => check({ mentions: [...asked] }, ctx) : undefined}
              stop={stop}
              send={async (parts, { whenBusy }, ctx) => {
                const requestId = uuidv7();
                const first = await sending.prepare({ conversation }, ctx);
                if (configure) await beforeSubmit?.(configure, { parent: main, conversation }, ctx);
                ctx.abortSignal?.throwIfAborted();
                const result = await sender.submit({ parts: [...parts], whenBusy, to: "agent", requestId }, ctx);
                refresh();
                if (first) afterFirstSend?.(conversation);
                return result;
              }}
            />
          </TranscriptDock>
        )}
        <ThreadFooter
          session={session}
          conversation={conversation}
          locale={t.localeCode}
          at={at}
          busy={busy}
          tail={view?.entries?.at(-1)?.id ?? 0}
        />
      </div>
    </AttachDrop>
  );
}

export default defineFacet((_host, self) => {
  entryRenderer(self, threadsPlugin.entry<Task>("task"), TaskRow);
  entryRenderer(self, threadsPlugin.entry<{}>("independent"), () => <span hidden data-pi-threads-start="" />);
  self.contribute(Translations, messages.translations);
  self.contribute(PiSettings, [
    { slot: "this-pi", part: threadsPlugin.id("settings"), order: 12, component: PiSettingsRow },
  ]);
  preferenceSection(self, {
    name: "pi-threads",
    title: messages.message("preferences"),
    icon: ChatBubbleIcon,
    component: PersonalSettings,
  });
  self.contribute(CodingRailSections, [{ slot: "header", order: 75, part: "pithreads.core.tree", component: Rail }]);
  composerPart(self, { slot: "controls", part: "pithreads.core.open", component: Control });
  self.contribute(SessionParts, [
    sidePart({ token: pane, title: messages.message("title"), icon: ChatBubbleIcon, component: Panel }),
  ]);
});
