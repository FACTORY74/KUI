import { element } from "./dom.js";

export function renderLoadingState(node) {
  const wrapper = element("div", `kui-loading kui-loading--${node.variant ?? "spinner"}`);
  wrapper.setAttribute("role", "status");
  wrapper.setAttribute("aria-label", node.label ?? "Loading");
  if (node.variant === "skeleton") {
    const lines = Math.min(6, Math.max(1, node.lines ?? 3));
    for (let index = 0; index < lines; index++) wrapper.append(element("span", "kui-loading__line"));
  } else {
    wrapper.append(element("span", "kui-loading__spinner"));
  }
  wrapper.append(element("span", "kui-loading__label", node.label ?? "Loading…"));
  return wrapper;
}
