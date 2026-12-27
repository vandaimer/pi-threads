import {
  githubTags,
  parse,
  repairOpenEnd,
  type BlockNode,
  type InlineNode,
  type PhrasingNode,
  type ListItemNode,
  type TableRowNode,
  type TableCellNode,
} from "@earendil-works/elanor-markdown/core";

type Part = BlockNode | InlineNode | PhrasingNode | ListItemNode | TableRowNode | TableCellNode;

// Read only the words from the host parser. Never mount HTML, media, links or diagrams.
function words(node: Part): string {
  switch (node.type) {
    case "text":
      return node.value;
    case "inlineCode":
    case "codeBlock":
      return node.code;
    case "math":
      return node.tex;
    case "diagram":
      return node.source;
    case "mention":
      return "@" + node.name;
    case "fileReference":
      return "@" + node.place + ":" + node.path;
    case "image":
      return node.alt;
    case "thematicBreak":
    case "break":
      return "\n";
    case "table":
      return [node.head, ...node.body].map(words).join("\n");
    case "tableRow":
      return node.children.map(words).join(" · ");
    case "list":
    case "listItem":
    case "blockquote":
      return node.children.map(words).join("\n");
    default:
      return node.children.map(words).join("");
  }
}

export function originText(text: string, limit: number): string {
  // The worker clips previews by UTF-16 units, occasionally just before a surrogate pair.
  const source = text.length >= limit - 1 ? repairOpenEnd(text, githubTags).text || text : text;
  return parse(source, { allowedTags: githubTags, breaks: true }).map(words).join("\n").replace(/\n+/g, "\n").trim();
}
