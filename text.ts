export const TITLE_LIMIT = 120;
export const SOURCE_LIMIT = 240;

// Limits count UTF-16 code units. Drop a high surrogate left at the cut.
export function clip(text: string, limit: number) {
  return text.slice(0, limit).replace(/[\uD800-\uDBFF]$/u, "");
}
