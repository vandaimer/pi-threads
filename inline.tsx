import { checkValue, SessionId } from "@earendil-works/pi-roam/v1";
import {
  ChevronRightIcon,
  KeyboardArrowDownIcon,
  SubdirectoryArrowRightIcon,
  createPortal,
  useAction,
  useHeld,
  useMe,
} from "@earendil-works/pi-roam/v1/web";
import { WorkingMark, useSessionSide, type SessionPartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Threads, type ThreadInfo } from "./contract.ts";
import { useThreads } from "./catalog.tsx";
import { observe, sessions, messages, type Slot } from "./anchors.ts";
import { useLanguage } from "./preferences.ts";
import styles from "./inline.module.css";

type Address = Pick<ThreadInfo, "conversation" | "at">;
type Open = (address: Address) => void;
const empty = [] as const;
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
const changed = () => {
  for (const cb of listeners) cb();
};
const mounted = new Map<HTMLElement, { session: SessionId; person: string; key: string; open: Open }>();
const selections = new Map<string, Address>();
let intent: { session: SessionId; person: string; address: Address; until: number } | undefined;
function selectionKey(session: string, area: string, person: string) {
  return JSON.stringify([session, area, person]);
}

// A request can outlive the pane. Highlight only what its Browser actually displays.
const visible = new Map<string, string>();
export function useActiveThread(session: string, person: string, conversation: string | undefined) {
  const key = selectionKey(session, useSessionSide()?.area ?? "", person);
  useEffect(() => {
    if (!conversation) return;
    visible.set(key, conversation);
    changed();
    return () => {
      visible.delete(key);
      changed();
    };
  }, [key, conversation]);
}

function Working({ label }: { label: string }) {
  const name = label.replace(/^ · /, "");
  return (
    <span role="img" title={name} aria-label={name} className={styles.working}>
      <WorkingMark working />
    </span>
  );
}

export function useSelection(session: SessionId, person: string) {
  const area = useSessionSide()?.area ?? "";
  const key = selectionKey(session, area, person);
  return useSyncExternalStore(subscribe, () => selections.get(key));
}
export function Inline({ session, conversation, show }: { show: () => void } & SessionPartProps) {
  const host = useRef<HTMLSpanElement>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const me = useMe(),
    person = me?.kind === "person" ? me.person : undefined;
  const area = useSessionSide()?.area;
  const catalog = useThreads(session);
  const hold = useHeld(Threads, { session }, empty);
  const send = hold.kind === "ready" ? hold.held.can.send : undefined;
  const action = useAction(send);
  const showRef = useRef(show);
  showRef.current = show;
  useEffect(() => {
    const frame = host.current?.closest<HTMLElement>("[data-coding-session]");
    if (!frame || frame.dataset.codingSession !== session || !person || !area) return;
    const key = selectionKey(session, area, person);
    const open = (address: Address) => {
      selections.set(key, { at: address.at, conversation: address.conversation });
      changed();
      showRef.current();
    };
    mounted.set(frame, { session, person, key, open });
    changed();
    if (intent?.session === session && intent.person === person && intent.until > Date.now()) {
      const pending = intent;
      intent = undefined;
      open(pending.address);
    }
    setSlots([]);
    const stop = observe(frame, () => messages(frame, session, conversation), setSlots);
    return () => {
      stop();
      mounted.delete(frame);
      selections.delete(key);
      changed();
    };
  }, [session, conversation, area, person]);
  const [t] = useLanguage(person ?? "");
  const byEntry = new Map(
    catalog.items.filter((row) => row.parent === conversation).map((row) => [row.at, row] as const),
  );
  return (
    <>
      <span hidden ref={host} />
      {slots.map(({ node, parent, key, kind, existingOnly }, i) => {
        const at = Number(key) as Exclude<Address["at"], 0>;
        const row = byEntry.get(at);
        if (!row && (!send || existingOnly)) return null;
        return createPortal(
          <button
            type="button"
            className={styles.inline}
            data-origin={kind}
            data-populated={!!row}
            disabled={action.pending}
            title={row?.title ?? action.error}
            onClick={async () => {
              const frame = host.current?.closest<HTMLElement>("[data-coding-session]");
              const target = frame && mounted.get(frame);
              if (
                !frame ||
                !target ||
                !messages(frame, session, conversation).some(
                  (a) => a.parent === parent && a.key === key && a.kind === kind && a.existingOnly === existingOnly,
                )
              )
                return;
              if (row) return target.open(row);
              if (!send) return;
              const result = await action.run((ctx) => send.branch({ parent: conversation, at }, ctx));
              if (result.kind === "done" && mounted.get(frame) === target)
                target.open({ at, conversation: result.value });
            }}
          >
            <SubdirectoryArrowRightIcon aria-hidden />
            <span>
              {row ? (
                <>
                  {row.count} {row.count === 1 ? t.reply : t.replies}
                  {catalog.status?.label(row, t.localeCode)}
                </>
              ) : (
                t.respond
              )}
            </span>
            {row?.busy && <Working label={t.busy} />}
          </button>,
          node,
          key + ":" + i,
        );
      })}
    </>
  );
}

export function Rail() {
  const ref = useRef<HTMLSpanElement>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  useEffect(() => {
    const rail = ref.current?.closest<HTMLElement>("[data-coding-rail]");
    if (rail) return observe(rail, () => sessions(rail), setSlots);
  }, []);
  return (
    <>
      <span hidden ref={ref} />
      {slots.map(({ node, parent, key }, i) =>
        checkValue(SessionId, key) === undefined
          ? createPortal(<Tree session={key as SessionId} parent={parent} />, node, key + ":" + i)
          : null,
      )}
    </>
  );
}

function Tree({ session, parent }: { session: SessionId; parent: HTMLElement }) {
  const me = useMe(),
    person = me?.kind === "person" ? me.person : undefined;
  const current = useSyncExternalStore(subscribe, () =>
    [...mounted.values()].find((m) => m.session === session && m.person === person),
  );
  const selected = useSyncExternalStore(subscribe, () => current && visible.get(current.key));
  const [fold, setFold] = useState<boolean>();
  const expanded = fold ?? !!current;
  const catalog = useThreads(session, !!current || expanded);
  const [t] = useLanguage(person ?? "");
  // Keep only a presence hint across reloads. Fetch titles on expansion, not
  // by starting a worker for every inactive session in the rail.
  const hint = "pithreads.core.populated:" + JSON.stringify([person, session]);
  const active = !!current || expanded;
  const [remembered, remember] = useState<string>();
  useEffect(() => {
    try {
      if (active && !catalog.loading && !catalog.error) {
        if (catalog.items.length) localStorage.setItem(hint, "1");
        else localStorage.removeItem(hint);
      }
      remember(localStorage.getItem(hint) === "1" ? hint : undefined);
    } catch {
      /* No persistent hints without browser storage. */
    }
  }, [active, hint, catalog.items.length, catalog.loading, catalog.error]);
  if (!person || (!catalog.items.length && remembered !== hint)) return null;
  return (
    <div className={styles.tree}>
      <button type="button" aria-expanded={expanded} onClick={() => setFold(!expanded)}>
        {expanded ? <KeyboardArrowDownIcon aria-hidden /> : <ChevronRightIcon aria-hidden />}
        <span className={styles.name}>Threads{catalog.items.length ? " · " + catalog.items.length : ""}</span>
        {!expanded && catalog.status?.badge(catalog.items, t.localeCode)}
      </button>
      {expanded && catalog.loading && (
        <small role="status">
          <WorkingMark working /> {t.loading}
        </small>
      )}
      {expanded && catalog.error && (
        <button type="button" onClick={catalog.refresh}>
          {t.refresh}
        </button>
      )}
      {expanded &&
        catalog.items.map((item) => (
          <button
            type="button"
            key={item.conversation}
            title={item.title}
            aria-current={selected === item.conversation ? "page" : undefined}
            onClick={() => {
              if (current) return current.open(item);
              const link = parent.querySelector<HTMLAnchorElement>("a[data-coding-row]");
              if (link?.dataset.codingRow !== session || parent.dataset.codingItem !== session) return;
              intent = {
                session,
                person,
                address: { at: item.at, conversation: item.conversation },
                until: Date.now() + 5000,
              };
              link.click();
            }}
          >
            <span className={styles.name}>{item.title}</span>
            {item.busy && <Working label={t.busy} />}
            {catalog.status?.badge([item], t.localeCode)}
          </button>
        ))}
    </div>
  );
}
