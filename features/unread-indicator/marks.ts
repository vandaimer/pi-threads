import type { ThreadInfo } from "../../contract.ts";

type Row = Pick<ThreadInfo, "conversation" | "lastAnswer" | "answeredAt">;

// One store per cached person/session catalog. Keep the original browser keys.
export function readMarks(key: string, notify: () => void) {
  const prefix = `pithreads.core.read:${key}:`;
  let marks = new Map<string, number>();
  function stored(id: string) {
    try {
      const value = Number(localStorage.getItem(prefix + id));
      if (Number.isSafeInteger(value)) return value;
    } catch {
      /* Storage blocked: keep the mark in memory. */
    }
    return 0;
  }
  function poll(items: readonly Row[]) {
    const next = new Map<string, number>();
    for (const { conversation: id } of items) next.set(id, Math.max(marks.get(id) ?? 0, stored(id)));
    if (next.size === marks.size && items.every(({ conversation: id }) => marks.get(id) === next.get(id))) return false;
    marks = next;
    return true;
  }
  function mark({ conversation: id, lastAnswer }: Row) {
    if ((marks.get(id) ?? 0) >= lastAnswer) return;
    const saved = stored(id);
    if (saved < lastAnswer) {
      try {
        localStorage.setItem(prefix + id, String(lastAnswer));
      } catch {
        /* Private browsing or quota. */
      }
    }
    marks = new Map(marks).set(id, Math.max(lastAnswer, saved));
    notify();
  }
  function shown(row: Row, at: number) {
    if (row.answeredAt > 0 && row.answeredAt === at) mark(row);
  }
  function snapshot() {
    const current = marks;
    return {
      unread: ({ conversation, lastAnswer }: Row) => (current.get(conversation) ?? 0) < lastAnswer,
      mark,
      shown,
    };
  }
  return { poll, snapshot };
}
