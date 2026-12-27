import { getSystemMessageText, type ContextView, type Message } from "@earendil-works/pi-roam/v1/worker";

// Mirror pi-ai's estimator (not exported by the plugin API). The integration
// suite compares the total with Durable, including across head changes.
const tokens = (chars: number) => Math.ceil(chars / 3.5);
function estimate(m: Message) {
  if (m.role === "system") {
    const tools = (list: readonly unknown[] | undefined) => (list?.length ? tokens(JSON.stringify(list).length) : 0);
    return tokens(getSystemMessageText(m).length) + tools(m.toolsAdded) + tools(m.toolsRemoved);
  }
  if (typeof m.content === "string") return tokens(m.content.length);
  let chars = 0;
  for (const part of m.content) {
    switch (part.type) {
      case "text":
        chars += part.text.length;
        break;
      case "thinking":
        chars += part.thinking.length;
        break;
      case "toolCall":
        chars += part.name.length + JSON.stringify(part.arguments).length;
        break;
      default:
        chars += 4800;
    }
  }
  return tokens(chars);
}
function usage(m: Message) {
  if (m.role !== "assistant") return 0;
  const u = m.usage;
  return u.totalTokens || u.input + u.output + u.cacheRead + u.cacheWrite;
}
export function measure(view: ContextView, at: number) {
  const { entries, contributions, messages, head } = view;
  const inherited = new Set<Message>();
  let measured: Message | undefined;
  for (const [i, entry] of entries.entries()) {
    const parts = contributions[i]!;
    if (entry.id <= at) for (const m of parts) inherited.add(m);
    // A summary or handoff invalidates measurements of the old prefix.
    if (entry.id > (head?.id ?? 0)) measured = parts.findLast((m) => usage(m) > 0) ?? measured;
  }
  const from = measured ? messages.lastIndexOf(measured) + 1 : 0;
  const result = { used: measured ? usage(measured) : 0, source: 0, system: 0, chat: 0, tools: 0 };
  for (const [i, m] of messages.entries()) {
    const size = estimate(m);
    if (i >= from) result.used += size;
    const kind = inherited.has(m)
      ? "source"
      : m.role === "system"
        ? "system"
        : m.role === "toolResult"
          ? "tools"
          : "chat";
    result[kind] += size;
  }
  return result;
}
