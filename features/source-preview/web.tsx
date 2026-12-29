import { PREVIEW_LIMIT } from "./limits.ts";
import { useEffect, useState } from "react";
import { createPortal, useHeld, useAction } from "@earendil-works/pi-roam/v1/web";
import type { TranscriptProps } from "../../features-web.tsx";
import { Threads } from "../../contract.ts";
import { observe, type Slot, type Anchor } from "../../anchors.ts";
import { en, ptBR } from "./strings.ts";
import { Button } from "@earendil-works/elanor-react";
import { originText } from "../../origin-text.ts";
import styles from "./origin.module.css";

const none = [] as const;

// The native row stays mounted. If the host recycles it, the CSS no longer
// applies once its portal is removed. Never target the main transcript.
export function SourcePreview({ pane, session, conversation, at, locale }: TranscriptProps) {
  const t = locale === "pt-BR" ? ptBR : en;
  const held = useHeld(Threads, { session }, none);
  const read = held.kind === "ready" ? held.held.can.read : undefined;
  const { overlap } = useAction(read);
  const [text, setText] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!read) return;
    let active = true;
    void overlap((ctx) => read.excerpt({ conversation }, ctx)).then((result) => {
      if (active && result.kind === "done") setText(originText(result.value, PREVIEW_LIMIT));
    });
    return () => {
      active = false;
    };
  }, [read, conversation, overlap]);
  useEffect(() => {
    const root = pane.current;
    if (!root || !read) return;
    function scan(): Anchor[] {
      const parent = root!.querySelector<HTMLElement>('[data-row-key][data-scroll-anchor="entry:' + at + '"]');
      if (!parent || parent.closest<HTMLElement>("[data-transcript]")?.dataset.transcript !== conversation) return [];
      if (
        !parent.querySelector(
          '[data-transcript-answer="final"],[data-transcript-user="own"],[data-transcript-user="person"]',
        )
      )
        return [];
      return [{ parent, key: String(at), kind: "origin" }];
    }
    return observe(root, scan, setSlots);
  }, [pane, conversation, at, read]);
  const slot = slots[0];
  if (!read || !text || !slot) return null;
  return createPortal(
    <div className={styles.origin} data-compact={!expanded}>
      {!expanded && (
        <div className={styles.excerpt} dir="auto">
          {text}
        </div>
      )}
      <Button
        type="button"
        density="compact"
        hierarchy="tertiary"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? t.collapse : t.expand}
      </Button>
    </div>,
    slot.node,
  );
}
