import { element } from "./dom.js";

let nextId = 0;

export function createNavigationRenderers({ invokeAction, navigate, renderNode, registerCleanup }) {
  function renderTabs(node) {
    const wrapper = element("section", "kui-tabs");
    const list    = element("div", "kui-tabs__list");
    const panels  = element("div", "kui-tabs__panels");
    const tabs    = [];
    const views   = [];
    const groupId = `kui-tabs-${++nextId}`;
    let selected  = Math.max(0, node.tabs.findIndex((tab) => tab.id === node.selected));
    list.setAttribute("role", "tablist");
    list.setAttribute("aria-label", node.label ?? "Sections");

    function activate(index, focus = false) {
      selected = index;
      tabs.forEach((tab, position) => {
        tab.setAttribute("aria-selected", String(position === index));
        tab.tabIndex = position === index ? 0 : -1;
        views[position].hidden = position !== index;
      });
      if (focus) tabs[index].focus();
    }

    node.tabs.forEach((item, index) => {
      const tab = element("button", "kui-tabs__tab", item.label);
      const panel = element("section", "kui-tabs__panel");
      tab.type = "button";
      tab.id = `${groupId}-tab-${index}`;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", `${groupId}-panel-${index}`);
      tab.addEventListener("click", () => activate(index));
      tab.addEventListener("keydown", (event) => {
        let next = index;
        if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        else return;
        event.preventDefault();
        activate(next, true);
      });
      panel.id = `${groupId}-panel-${index}`;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      panel.tabIndex = 0;
      panel.append(renderNode(item.content));
      tabs.push(tab);
      views.push(panel);
      list.append(tab);
      panels.append(panel);
    });
    wrapper.append(list, panels);
    activate(selected);
    return wrapper;
  }

  function renderDisclosure(node) {
    const section = element("section", "kui-disclosure");
    const heading = element("h2", "kui-disclosure__heading");
    const button  = element("button", "kui-disclosure__button", node.label);
    const content = element("div", "kui-disclosure__content");
    const id = `kui-disclosure-${++nextId}`;
    button.type = "button";
    button.setAttribute("aria-controls", id);
    button.setAttribute("aria-expanded", String(Boolean(node.expanded)));
    content.id = id;
    content.hidden = !node.expanded;
    content.append(renderNode(node.content));
    button.addEventListener("click", () => {
      content.hidden = !content.hidden;
      button.setAttribute("aria-expanded", String(!content.hidden));
    });
    heading.append(button);
    section.append(heading, content);
    return section;
  }

  function renderMenuButton(node) {
    const wrapper = element("div", "kui-menu-button");
    const trigger = element("button", "kui-button kui-button--subtle", node.label);
    const menu    = element("div", "kui-menu-button__menu");
    const items   = [];
    trigger.type = "button";
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-expanded", "false");
    menu.setAttribute("role", "menu");
    menu.hidden = true;

    function onOutside(event) {
      if (!wrapper.contains(event.target)) close();
    }

    function close(focus = false) {
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      document.removeEventListener("pointerdown", onOutside);
      if (focus) trigger.focus();
    }

    function open(index = 0) {
      menu.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      document.addEventListener("pointerdown", onOutside);
      items[index]?.focus();
    }
    registerCleanup(() => document.removeEventListener("pointerdown", onOutside));

    trigger.addEventListener("click", () => menu.hidden ? open() : close());
    trigger.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        open(event.key === "ArrowDown" ? 0 : items.length - 1);
      }
    });
    node.items.forEach((item, index) => {
      const button = element("button", "kui-menu-button__item", item.label);
      button.type = "button";
      button.setAttribute("role", "menuitem");
      button.addEventListener("click", () => { close(); invokeAction({ ...item, id: node.id, valueRefs: item.valueRefs ?? node.valueRefs }); });
      button.addEventListener("keydown", (event) => {
        if (event.key === "Escape") { event.preventDefault(); close(true); }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          items[(index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
        }
      });
      menu.append(button);
      items.push(button);
    });
    wrapper.addEventListener("focusout", (event) => {
      if (!wrapper.contains(event.relatedTarget)) close();
    });
    wrapper.append(trigger, menu);
    return wrapper;
  }

  function renderBreadcrumb(node) {
    const nav  = element("nav", "kui-breadcrumb");
    const list = element("ol", "kui-breadcrumb__list");
    nav.setAttribute("aria-label", node.label ?? "Breadcrumb");
    node.items.forEach((item, index) => {
      const entry = element("li", "kui-breadcrumb__item");
      const last = index === node.items.length - 1;
      if (last || !item.pageId) {
        const label = element("span", "", item.label);
        if (last) label.setAttribute("aria-current", "page");
        entry.append(label);
      } else {
        const link = element("button", "kui-breadcrumb__link", item.label);
        link.type = "button";
        link.addEventListener("click", () => navigate(item.pageId));
        entry.append(link);
      }
      list.append(entry);
    });
    nav.append(list);
    return nav;
  }

  return { renderTabs, renderDisclosure, renderMenuButton, renderBreadcrumb };
}
