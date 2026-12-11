import { element } from "./controls/dom.js";

/** Render the shared workspace chrome around a declarative page. */
export function renderShell({ currentPageId, navigate, page, pages, renderNode, workspace }) {
  const editorPage = page.children?.length === 1 && page.children[0].type === "documentEditor";
  const compactEditor = editorPage && pages.length === 1;
  const topbar   = element("header", "kui-topbar");
  const nav      = element("nav", "kui-topbar__nav");
  const identity = element("div", "kui-topbar__identity");

  nav.setAttribute("aria-label", "Product navigation");

  for (const destination of pages.filter((item) => !item.navHidden)) {
    const link = element("button", "kui-topnav-item", destination.navLabel ?? destination.title);
    link.type = "button";
    link.classList.toggle("is-active", destination.id === currentPageId);
    link.setAttribute("aria-current", destination.id === currentPageId ? "page" : "false");
    link.addEventListener("click", () => navigate(destination.id));
    nav.append(link);
  }

  identity.append(element("span", "kui-live-dot"), element("span", "", "DEMO / LOCAL"));
  topbar.append(nav, identity);

  const appbar   = element("section", "kui-appbar");
  let title;
  if (compactEditor) {
    appbar.classList.add("kui-appbar--editor");
    title = element("h1", "kui-appbar__product", workspace.product ?? page.title ?? page.id);
  } else {
    const items = [];
    if (workspace.product) items.push({ label: workspace.product, pageId: pages[0].id });
    items.push({ label: page.title ?? page.navLabel ?? page.id });
    title = renderNode({ type: "breadcrumb", label: "Current location", items });
    title.classList.add("kui-appbar__breadcrumb");
  }
  const pageMeta = element("div", "kui-appbar__meta", page.subtitle ?? "Shared interface example");
  appbar.append(title, pageMeta);

  const main = element("main", "kui-page");
  main.id = `kui-page-${page.id}`;
  if (editorPage) {
    main.classList.add("kui-page--editor");
  }
  main.append(renderNode(compactEditor ? { ...page, title: undefined } : page));

  if (editorPage) return compactEditor ? [appbar, main] : [topbar, appbar, main];
  if (page.chrome === "minimal") return [appbar, main];

  const statusbar = element("footer", "kui-statusbar");
  statusbar.append(
    element("span", "", `PAGE: ${page.id.toUpperCase()}`),
    element("span", "", `SCHEMA: ${workspace.schemaVersion ?? "0.1"}`),
    element("span", "kui-statusbar__right", "KUI / BAKED-IN WORKBENCH THEME")
  );

  return [topbar, appbar, main, statusbar];
}
