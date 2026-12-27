export function clean(text: string) {
  return text
    .replace(/[\s\p{Cc}\p{Bidi_Control}]+/gu, " ")
    .trim()
    .replace(/^["“«]+|["”»]+$/gu, "")
    .trim()
    .slice(0, 120)
    .replace(/[\uD800-\uDBFF]$/, "")
    .trimEnd();
}
