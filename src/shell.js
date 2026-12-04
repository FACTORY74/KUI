import { element } from "./controls/dom.js";

/** Render the shared workspace chrome around a declarative page. */
export function renderShell({ currentPageId, navigate, page, pages, renderNode, workspace }) {
  const topbar   = element("header", "kui-topbar");
  const brand    = element("button", "kui-brand");
  const mark     = element("span", "kui-brand__mark", "K");
  const nav      = element("nav", "kui-topbar__nav");
  const identity = element("div", "kui-topbar__identity");

  brand.type = "button";
  brand.setAttribute("aria-label", "Open KUI home");
  brand.append(mark, element("span", "", "KUI"));
  brand.addEventListener("click", () => navigate(pages[0].id));
  nav.setAttribute("aria-label", "Product navigation");

  for (const destination of pages) {
    const link = element("button", "kui-topnav-item", destination.navLabel ?? destination.title);
    link.type = "button";
    link.classList.toggle("is-active", destination.id === currentPageId);
    link.setAttribute("aria-current", destination.id === currentPageId ? "page" : "false");
    link.addEventListener("click", () => navigate(destination.id));
    nav.append(link);
  }

  identity.append(element("span", "kui-live-dot"), element("span", "", "DEMO / LOCAL"));
  topbar.append(brand, nav, identity);

  const appbar   = element("section", "kui-appbar");
  const title    = element("div", "kui-appbar__title");
  const pageMeta = element("div", "kui-appbar__meta", page.subtitle ?? "Shared interface example");
  title.append(element("span", "kui-overline", workspace.product ?? ""), element("strong", "", page.title));
  appbar.append(title, pageMeta);

  const main = element("main", "kui-page");
  main.id = `kui-page-${page.id}`;
  main.append(renderNode(page));

  const statusbar = element("footer", "kui-statusbar");
  statusbar.append(
    element("span", "", `PAGE: ${page.id.toUpperCase()}`),
    element("span", "", "SCHEMA: 0.1"),
    element("span", "kui-statusbar__right", "KUI / BAKED-IN WORKBENCH THEME")
  );

  return [topbar, appbar, main, statusbar];
}
