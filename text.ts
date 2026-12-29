// Use UTF-16 code units to match JavaScript length and HTML maxLength.
export const TITLE_LIMIT = 120;
export const SOURCE_LIMIT = 240;

// Drop a high surrogate left at the cut; callers own whitespace normalization.
export function clip(text: string, limit: number) {
  return text.slice(0, limit).replace(/[\uD800-\uDBFF]$/u, "");
}
