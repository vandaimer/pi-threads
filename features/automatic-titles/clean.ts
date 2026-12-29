import { clip, TITLE_LIMIT } from "../../text.ts";

export function clean(text: string) {
  const title = text
    .replace(/[\s\p{Cc}\p{Bidi_Control}]+/gu, " ")
    .trim()
    .replace(/^["“«]+|["”»]+$/gu, "")
    .trim();
  return clip(title, TITLE_LIMIT).trimEnd();
}
