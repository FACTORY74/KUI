import { element } from "./dom.js";

export const colors = [
  "var(--kui-accent)",
  "var(--kui-info)",
  "var(--kui-warning)",
  "var(--kui-chart-4)",
  "var(--kui-chart-5)",
  "var(--kui-chart-6)",
  "var(--kui-chart-7)"
];

export function legend(items) {
  const list = element("ul", "kui-chart-legend");
  items.forEach((item, index) => {
    const entry  = element("li", "kui-chart-legend__item");
    const swatch = element("span", "kui-chart-legend__swatch");
    swatch.style.backgroundColor = colors[index % colors.length];
    swatch.setAttribute("aria-hidden", "true");
    entry.append(swatch, element("span", "", item.label), element("strong", "", String(item.value)));
    list.append(entry);
  });
  return list;
}

export function chart(node, className, fallback) {
  const figure = element("figure", `kui-chart ${className}`);
  figure.append(element("figcaption", "kui-chart__title", node.title ?? fallback));
  return figure;
}
