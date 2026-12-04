import { element } from "./dom.js";

const mathNamespace = "http://www.w3.org/1998/Math/MathML";

export function renderWikiContent(node) {
  const article = element("article", "kui-wiki-content");
  if (node.title) article.append(element("h2", "kui-wiki-content__title", node.title));

  function inline(parts) {
    const fragment = document.createDocumentFragment();
    for (const part of parts) {
      let span;
      if (part.href) {
        span = element("a", "", part.text);
        span.href = part.href;
        if (span.origin !== location.origin) {
          span.target = "_blank";
          span.rel = "noopener noreferrer";
        }
      } else {
        const tag = { strong: "strong", em: "em", code: "code" }[part.style] ?? "span";
        span = element(tag, "", part.text);
      }
      fragment.append(span);
    }
    return fragment;
  }

  function math(expression) {
    const tag = expression.tag ?? "mrow";
    const item = document.createElementNS(mathNamespace, tag);
    if (expression.text !== undefined) item.textContent = expression.text;
    for (const child of expression.children ?? []) item.append(math(child));
    return item;
  }

  for (const block of node.blocks) {
    if (block.kind === "paragraph" || block.kind === "heading") {
      const tag = block.kind === "heading" ? `h${block.level ?? 3}` : "p";
      const item = element(tag, block.kind === "heading" ? "kui-wiki-content__heading" : "");
      item.append(inline(block.content));
      article.append(item);
    } else if (block.kind === "list") {
      const list = element(block.ordered ? "ol" : "ul", "kui-wiki-content__list");
      for (const content of block.items) {
        const item = element("li");
        item.append(inline(content));
        list.append(item);
      }
      article.append(list);
    } else if (block.kind === "table") {
      const scroll = element("div", "kui-wiki-content__table-wrap");
      const table = element("table", "kui-wiki-content__table");
      if (block.caption) table.append(element("caption", "", block.caption));
      const head = document.createElement("thead");
      const row = document.createElement("tr");
      for (const label of block.columns) {
        const cell = element("th", "", label);
        cell.scope = "col";
        row.append(cell);
      }
      head.append(row);
      table.append(head);
      const body = document.createElement("tbody");
      for (const cells of block.rows) {
        const line = document.createElement("tr");
        for (const content of cells) {
          const cell = element("td");
          cell.append(inline(content));
          line.append(cell);
        }
        body.append(line);
      }
      table.append(body);
      scroll.append(table);
      article.append(scroll);
    } else if (block.kind === "formula") {
      const frame = element("div", "kui-wiki-content__formula");
      const root = document.createElementNS(mathNamespace, "math");
      root.setAttribute("display", "block");
      root.setAttribute("aria-label", block.alt);
      root.append(math(block.expression));
      frame.append(root);
      article.append(frame);
    }
  }
  return article;
}
