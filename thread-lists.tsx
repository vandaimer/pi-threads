import { SOURCE_LIMIT } from "./text.ts";
import { Button, EmptyState } from "@earendil-works/elanor-react";
import { useAction, type Hold } from "@earendil-works/pi-roam/v1/web";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useState } from "react";
import type { Source, ThreadInfo, Threads } from "./contract.ts";
import type { useThreads } from "./catalog.tsx";
import type { en } from "./strings.ts";
import { originText } from "./origin-text.ts";
import styles from "./threads.module.css";

type Read = Extract<Hold<typeof Threads>, { kind: "ready" }>["held"]["can"]["read"];
type ListProps = {
  t: typeof en;
  catalog: ReturnType<typeof useThreads>;
  canSend: boolean;
  hasError: boolean;
  open: (row: ThreadInfo) => void;
};

export function Loading({ label }: { label: string }) {
  return (
    <div className={styles.status} role="status">
      <WorkingMark working />
      {label}
    </div>
  );
}

export function ThreadList({ catalog, t, canSend, hasError, open }: ListProps) {
  return (
    <div className={styles.list}>
      {!catalog.items.length &&
        !hasError &&
        (catalog.loading ? (
          <Loading label={t.loading} />
        ) : (
          <EmptyState.Root role="status">
            <EmptyState.Body>
              <EmptyState.Copy>
                <EmptyState.Title level={3}>{t.noReplies}</EmptyState.Title>
                {canSend && <EmptyState.Description>{t.empty}</EmptyState.Description>}
              </EmptyState.Copy>
            </EmptyState.Body>
          </EmptyState.Root>
        ))}
      {catalog.items.map((row) => (
        <Button hierarchy="tertiary" key={row.conversation} className={styles.row} onClick={() => open(row)}>
          <span dir="auto">{row.title}</span>
          <small>
            {row.count} {row.count === 1 ? t.reply : t.replies}
            {row.busy && (
              <span role="img" aria-label={t.busy.replace(/^ · /, "")}>
                <WorkingMark working />
              </span>
            )}
            {catalog.status?.label(row, t.localeCode, true)}
          </small>
        </Button>
      ))}
    </div>
  );
}

// Keep pagination and request lifetime together. A late response from an
// earlier page or a closed picker must not replace the current results.
export function useSourcePicker(read: Read, picking: boolean) {
  const [before, setBefore] = useState(0);
  const [page, setPage] = useState<{ items: readonly Source[]; next: number }>();
  const [tick, reload] = useState(0);
  const load = useAction(read);
  useEffect(() => {
    if (!read || !picking) return;
    let active = true;
    setPage(undefined);
    void load
      .overlap((ctx) => read.sources({ before }, ctx))
      .then((result) => {
        if (active && result.kind === "done")
          setPage({
            ...result.value,
            items: result.value.items.map((source) => ({ ...source, text: originText(source.text, SOURCE_LIMIT) })),
          });
      });
    return () => {
      active = false;
    };
  }, [picking, read, before, tick, load.overlap]);
  function reset() {
    setBefore(0);
  }
  function refresh() {
    reset();
    reload((n) => n + 1);
  }
  return { page, error: load.error, reset, refresh, older: setBefore };
}

type PickerProps = ListProps & {
  picker: ReturnType<typeof useSourcePicker>;
  pending: boolean;
  choose: (at: Source["at"]) => void;
};

export function SourcePicker({ catalog, t, canSend, hasError, open, picker, pending, choose }: PickerProps) {
  const { page } = picker;
  return (
    <div className={styles.list}>
      <div className={styles.prompt}>{t.pick}</div>
      {!page && !hasError && <Loading label={t.loading} />}
      {page && !page.items.length && (
        <div className={styles.status} role="status">
          {t.noMessages}
        </div>
      )}
      {page?.items.map((source) => {
        const existing = catalog.items.find((row) => row.at === source.at);
        return (
          <Button
            hierarchy="tertiary"
            className={styles.row}
            key={source.at}
            disabled={pending || !canSend}
            onClick={() => (existing ? open(existing) : void choose(source.at))}
          >
            <small>
              {source.assistant ? t.agent : t.user} · #{source.at}
              {existing ? " · " + existing.title : ""}
            </small>
            <span className={styles.preview} dir="auto">
              {source.text || t.attachment}
            </span>
          </Button>
        );
      })}
      {!!page?.next && (
        <Button hierarchy="secondary" density="compact" disabled={pending} onClick={() => picker.older(page.next)}>
          {t.older}
        </Button>
      )}
    </div>
  );
}
