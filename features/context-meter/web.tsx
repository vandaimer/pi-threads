import { useEffect, useState } from "react";
import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { Threads } from "../../contract.ts";
import type { FooterProps } from "../../features-web.tsx";
import type { Meter } from "./contract.ts";
import { en, ptBR } from "./strings.ts";
import styles from "./meter.module.css";

const none = [] as const;
export function ThreadMeter({ session, conversation, at, locale, tail, busy }: FooterProps) {
  const t = locale === "pt-BR" ? ptBR : en;
  const held = useHeld(Threads, { session }, none);
  const read = held.kind === "ready" ? held.held.can.read : undefined;
  const { overlap } = useAction(read);
  const models = useSessionModels(session, "own");
  const [data, setData] = useState<Meter | null>();
  const [expanded, setExpanded] = useState(false);
  // Read only the open thread. Coalesce committed tool steps; no polling or
  // per-token work. Conversation is the parent's React key.
  useEffect(() => {
    if (!read) return;
    let active = true;
    const timer = setTimeout(
      () => {
        void overlap((ctx) => read.meter({ conversation }, ctx)).then((result) => {
          if (active) setData(result.kind === "done" ? result.value : null);
        });
      },
      busy ? 450 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [read, conversation, tail, busy, expanded, overlap]);
  if (!read) return null;
  const size =
    data && models.kind === "ready"
      ? models.rows.find((row) => row.provider === data.provider)?.models.find((m) => m.model === data.model)
          ?.contextWindow
      : undefined;
  const fmt = (n: number) => n.toLocaleString(locale);
  const ratio = size && data ? data.used / size : undefined;
  const summary = !data
    ? data === null
      ? "—"
      : "…"
    : ratio === undefined
      ? fmt(data.used) + " tokens"
      : (ratio > 0 && ratio < 0.01 ? "<1" : Math.floor(ratio * 100)) + "%";
  return (
    <div className={styles.meter} data-thread-meter="">
      {expanded && (
        <div className={styles.breakdown}>
          {!data ? (
            data === null ? (
              t.meterUnavailable
            ) : (
              "…"
            )
          ) : (
            <>
              <strong>
                ≈ {fmt(data.used)}
                {size ? " / " + fmt(size) : ""} tokens
              </strong>
              <div>{size ? t.remaining + ": " + fmt(Math.max(0, size - data.used)) : t.noWindow}</div>
              <hr />
              {(
                [
                  ["source", t.inherited],
                  ["chat", t.threadChat],
                  ["tools", t.toolResults],
                  ["system", t.systemContext],
                ] as const
              ).map(([key, label]) => (
                <div className={styles.metric} key={key}>
                  <span>{label}</span>
                  <span>{fmt(data[key])}</span>
                </div>
              ))}
              <p>{t.estimateNote}</p>
            </>
          )}
          {t.isolation}
        </div>
      )}
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
        <span>{at ? t.oneOrigin : t.emptyOrigin}</span>
        <strong>
          {t.contextLabel} · {summary} {expanded ? "▾" : "▴"}
        </strong>
      </button>
    </div>
  );
}
