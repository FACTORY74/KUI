import { element } from "./dom.js";

let nextId = 0;

export function createFolderDialog({ browse, initialPath, createIconButton }) {
  const dialog = document.createElement("dialog");
  dialog.className = "kui-dialog kui-folder-dialog";
  const titleId = `kui-folder-dialog-title-${++nextId}`;
  dialog.setAttribute("aria-labelledby", titleId);
  const form = element("form", "kui-dialog__form");
  const header = element("header", "kui-dialog__header");
  const title = element("h2", "kui-dialog__title", "Choose folder");
  title.id = titleId;
  header.append(title);
  const body = element("div", "kui-dialog__body kui-folder-dialog__body");
  const label = element("label", "kui-folder-dialog__label", "Folder path");
  const path = document.createElement("input");
  path.className = "kui-input";
  path.type = "text";
  path.autocomplete = "off";
  label.append(path);
  const navigation = element("div", "kui-folder-dialog__navigation");
  const up = createIconButton({ label: "Parent folder", icon: "folder-arrow-up" });
  navigation.append(up, label);
  const status = element("div", "kui-folder-dialog__status");
  status.setAttribute("role", "status");
  const list = element("div", "kui-folder-dialog__list");
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "Folders");
  body.append(navigation, status, list);
  const actions = element("footer", "kui-dialog__actions");
  const cancel = element("button", "kui-button kui-button--subtle", "Cancel");
  cancel.type = "button";
  const select = element("button", "kui-button kui-button--accent", "Select folder");
  select.type = "button";
  actions.append(cancel, select);
  form.append(header, body, actions);
  dialog.append(form);
  document.body.append(dialog);

  let current;
  let parent;
  let selectable;
  let closed = false;
  async function navigate(requested) {
    path.readOnly = true;
    up.disabled = true;
    select.disabled = true;
    list.replaceChildren();
    status.textContent = "Loading folders...";
    const result = await browse(requested);
    if (closed) return;
    path.readOnly = false;
    if (!result || typeof result.path !== "string" || !result.path ||
        !(result.parent === null || typeof result.parent === "string") ||
        !(result.selectable === undefined || typeof result.selectable === "boolean") ||
        !Array.isArray(result.entries) || result.entries.some((entry) =>
          !entry || typeof entry.name !== "string" || !entry.name ||
          typeof entry.path !== "string" || !entry.path)) {
      status.textContent = result?.message ?? "Could not read the folder.";
      path.value = requested ?? "";
      current = undefined;
      return;
    }
    current = result.path;
    parent = result.parent;
    selectable = result.selectable ?? true;
    path.value = current;
    up.disabled = parent === null;
    select.disabled = !selectable;
    status.textContent = result.entries.length ? "" : "No subfolders.";
    for (const entry of result.entries) {
      const button = element("button", "kui-file-tree__button", entry.name);
      button.type = "button";
      button.addEventListener("click", () => { void navigate(entry.path); });
      list.append(button);
    }
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void navigate(path.value);
  });
  path.addEventListener("input", () => { select.disabled = !selectable || path.value !== current; });
  up.addEventListener("click", () => { if (parent) void navigate(parent); });
  cancel.addEventListener("click", () => dialog.close("cancel"));
  select.addEventListener("click", () => { if (current) dialog.close("select"); });
  const result = new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      closed = true;
      resolve(dialog.returnValue === "select" ? current : null);
      dialog.remove();
    }, { once: true });
  });
  dialog.showModal();
  path.focus();
  void navigate(initialPath);
  return { result, close: () => { if (dialog.open) dialog.close("cancel"); } };
}
