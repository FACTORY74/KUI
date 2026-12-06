export function createFileExplorerRenderer({ element, invokeAction }) {
  function renderFileExplorer(node) {
    const explorer = element("section", "kui-file-explorer");
    const header = element("header", "kui-file-explorer__header");
    header.append(element("h2", "kui-file-explorer__title", node.title ?? "Explorer"));
    if (node.subtitle) header.append(element("span", "kui-file-explorer__subtitle", node.subtitle));
    const tree = element("ul", "kui-file-tree");
    tree.setAttribute("role", "tree");
    tree.setAttribute("aria-label", node.label ?? node.title ?? "File explorer");
    for (const item of node.items ?? []) tree.append(renderFileTreeItem(item, node, explorer, 0));
    const firstItem = tree.querySelector('[role="treeitem"]');
    if (firstItem && !tree.querySelector('[role="treeitem"][tabindex="0"]')) firstItem.tabIndex = 0;
    explorer.append(header, tree);
    return explorer;
  }

  function renderFileTreeItem(item, explorerNode, explorer, depth) {
    const entry = element("li", "kui-file-tree__item");
    entry.setAttribute("role", "none");
    const hasChildren = Array.isArray(item.children) && item.children.length > 0;
    const button = element("button", `kui-file-tree__button${item.active ? " is-active" : ""}`);
    button.type = "button";
    button.setAttribute("role", "treeitem");
    button.tabIndex = item.active ? 0 : -1;
    button.setAttribute("aria-level", String(depth + 1));
    button.setAttribute("aria-selected", item.active ? "true" : "false");
    if (hasChildren) button.setAttribute("aria-expanded", item.expanded === false ? "false" : "true");

    const marker = element("span", "kui-file-tree__marker", hasChildren ? (item.expanded === false ? "▸" : "▾") : "");
    const label = element("span", "kui-file-tree__label", item.label ?? "Untitled");
    button.append(marker, label);
    button.addEventListener("keydown", (event) => {
      const visibleItems = [...explorer.querySelectorAll('[role="treeitem"]')]
        .filter((candidate) => !candidate.closest("[hidden]"));
      const currentIndex = visibleItems.indexOf(button);
      const focusItem = (target) => {
        if (!target) return;
        visibleItems.forEach((candidate) => { candidate.tabIndex = candidate === target ? 0 : -1; });
        target.focus();
      };

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        focusItem(visibleItems[currentIndex + (event.key === "ArrowDown" ? 1 : -1)]);
      } else if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        focusItem(visibleItems[event.key === "Home" ? 0 : visibleItems.length - 1]);
      } else if (event.key === "ArrowRight" && hasChildren) {
        event.preventDefault();
        if (button.getAttribute("aria-expanded") === "false") button.click();
        else focusItem(entry.querySelector(':scope > ul [role="treeitem"]'));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (hasChildren && button.getAttribute("aria-expanded") === "true") button.click();
        else focusItem(entry.parentElement.closest("li")?.querySelector(':scope > button[role="treeitem"]'));
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        button.click();
      }
    });
    button.addEventListener("click", () => {
      if (hasChildren) {
        const expanded = button.getAttribute("aria-expanded") !== "true";
        button.setAttribute("aria-expanded", String(expanded));
        marker.textContent = expanded ? "▾" : "▸";
        entry.querySelector(":scope > ul").hidden = !expanded;
        return;
      }

      explorer.querySelectorAll(".kui-file-tree__button.is-active").forEach((active) => {
        active.classList.remove("is-active");
        active.tabIndex = -1;
        active.setAttribute("aria-selected", "false");
      });
      button.classList.add("is-active");
      button.tabIndex = 0;
      button.setAttribute("aria-selected", "true");
      if (explorerNode.onSelect) invokeAction({ action: explorerNode.onSelect, id: explorerNode.id, valueRefs: explorerNode.valueRefs }, { item });
    });

    entry.append(button);
    if (hasChildren) {
      const children = element("ul", "kui-file-tree__children");
      children.setAttribute("role", "group");
      for (const child of item.children) children.append(renderFileTreeItem(child, explorerNode, explorer, depth + 1));
      if (item.expanded === false) children.hidden = true;
      entry.append(children);
    }
    return entry;
  }

  return renderFileExplorer;
}
