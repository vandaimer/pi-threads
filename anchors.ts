// Pi Roam 1.11 DOM adapter. No text matching or dependence on CSS class names.
// Unrecognized host markup gets no control. The worker must revalidate every ID.
export type Anchor = {
  existingOnly?: boolean;
  parent: HTMLElement;
  key: string;
  kind: "user" | "answer" | "rail" | "origin";
};
export type Slot = Anchor & { node: HTMLElement };

export function messages(frame: HTMLElement, session: string, conversation: string): Anchor[] {
  if (frame.dataset.codingSession !== session) return [];
  const anchors: Anchor[] = [];
  for (const parent of frame.querySelectorAll<HTMLElement>('[data-row-key][data-scroll-anchor^="entry:"]')) {
    if (
      parent.closest("[data-coding-session]") !== frame ||
      parent.closest<HTMLElement>("[data-transcript]")?.dataset.transcript !== conversation
    )
      continue;
    const match = /^entry:([1-9]\d*)$/.exec(parent.dataset.scrollAnchor ?? "");
    if (!match || !Number.isSafeInteger(Number(match[1]))) continue;
    const user = parent.querySelector('[data-transcript-user="own"],[data-transcript-user="person"]');
    const answer = parent.querySelector('[data-transcript-answer="final"]');
    if (parent.querySelector('[data-thread-anchor="existing"]'))
      anchors.push({ parent, key: match[1], kind: "user", existingOnly: true });
    else if (user && parent.dataset.rowKey === "e:" + match[1]) anchors.push({ parent, key: match[1], kind: "user" });
    else if (answer && !user) anchors.push({ parent, key: match[1], kind: "answer" });
  }
  return anchors;
}

export function sessions(rail: HTMLElement): Anchor[] {
  const out: Anchor[] = [];
  for (const parent of rail.querySelectorAll<HTMLElement>('[data-coding-item-of="session"][data-coding-item]')) {
    const key = parent.dataset.codingItem;
    if (!key || parent.closest("[data-coding-rail]") !== rail) continue;
    const row = parent.querySelector<HTMLElement>("[data-coding-row]");
    if (row?.dataset.codingRow === key && row.closest("[data-coding-item]") === parent)
      out.push({ parent, key, kind: "rail" });
  }
  return out;
}

export function observe(root: HTMLElement, scan: () => Anchor[], publish: (slots: Slot[]) => void) {
  const slots = new Map<HTMLElement, Slot>();
  let frame = 0;
  function refresh() {
    frame = 0;
    const wanted = new Map(scan().map((a) => [a.parent, a]));
    let changed = false;
    for (const [parent, slot] of slots) {
      const target = wanted.get(parent);
      if (
        target?.key === slot.key &&
        target.kind === slot.kind &&
        target.existingOnly === slot.existingOnly &&
        slot.node.parentElement === parent
      )
        continue;
      slot.node.remove();
      slots.delete(parent);
      changed = true;
    }
    for (const [parent, anchor] of wanted) {
      if (slots.has(parent)) continue;
      const node = parent.ownerDocument.createElement("div");
      node.dataset.piThreadsSlot = anchor.kind;
      parent.append(node);
      slots.set(parent, { ...anchor, node });
      changed = true;
    }
    if (changed) publish([...slots.values()]);
  }
  const observer = new MutationObserver((records) => {
    if (frame || records.every((r) => r.target instanceof Element && r.target.closest("[data-pi-threads-slot]")))
      return;
    frame = requestAnimationFrame(refresh);
  });
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      "data-thread-anchor",
      "data-transcript",
      "data-scroll-anchor",
      "data-row-key",
      "data-transcript-user",
      "data-transcript-answer",
      "data-coding-session",
      "data-coding-item",
      "data-coding-item-of",
      "data-coding-row",
    ],
  });
  refresh();
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    for (const { node } of slots.values()) node.remove();
    slots.clear();
  };
}
