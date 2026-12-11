import { element } from "./dom.js";
import { createFolderDialog } from "./folder-dialog.js";

export function createDocumentEditorRenderer({ createIconButton, renderSplitView, invokeAction, confirmAction, showToast, registerCleanup, registerLeaveGuard }) {
  const states = new WeakMap();

  return function renderDocumentEditor(node) {
    const state = states.get(node) ?? { path: null, folder: null, text: "", saved: "", version: "", interval: "0", wrap: false };
    states.set(node, state);
    let timer;
    let disposed = false;
    let busy = false;
    let pendingSave;
    let folderDialog;
    let folderRevision = 0;
    const editor = element("section", "kui-document-editor");
    const toolbar = element("div", "kui-document-editor__toolbar");
    toolbar.setAttribute("role", "toolbar");
    toolbar.setAttribute("aria-label", `${node.label} tools`);
    const save = element("button", "kui-button kui-button--accent", "Save");
    const close = createIconButton({ label: "Close file", icon: "xmark" });
    close.classList.add("kui-document-editor__file-action");
    const chooseFolder = node.onBrowseFolders ? createIconButton({ label: "Choose folder", icon: "folder-search" }) : null;
    if (chooseFolder) chooseFolder.classList.add("kui-document-editor__file-action", "kui-document-editor__choose-folder");
    const bullet = createIconButton({ label: "Bullets", icon: "list" });
    const indent = createIconButton({ label: "Indent", icon: "indent" });
    const outdent = createIconButton({ label: "Outdent", icon: "move-left" });
    const date = createIconButton({ label: "Insert date", icon: "calendar-plus-alt" });
    const time = createIconButton({ label: "Insert time", icon: "clock-two" });
    const wrap = createIconButton({ label: "Wrap text", icon: "wrap-text" });
    wrap.setAttribute("aria-pressed", String(state.wrap));
    for (const button of [bullet, indent, outdent]) button.classList.add("kui-document-editor__format");
    const buttons = [save, close, bullet, indent, outdent, date, time, wrap];
    for (const button of buttons) button.type = "button";
    const formatting = element("div", "kui-document-editor__formatting");
    const closeSeparator = element("span", "kui-document-editor__separator");
    closeSeparator.setAttribute("aria-hidden", "true");
    formatting.append(closeSeparator, bullet, indent, outdent);
    const timestamps = element("div", "kui-document-editor__timestamps");
    const separator = element("span", "kui-document-editor__separator");
    separator.setAttribute("aria-hidden", "true");
    timestamps.append(separator, date, time);
    const wrapControls = element("div", "kui-document-editor__wrap-controls");
    const wrapSeparator = element("span", "kui-document-editor__separator");
    wrapSeparator.setAttribute("aria-hidden", "true");
    wrapControls.append(wrapSeparator, wrap);
    const autoLabel = element("label", "kui-document-editor__autosave", "Autosave");
    const auto = document.createElement("select");
    auto.className = "kui-input";
    for (const [value, label] of [["0", "Off"], ["5", "5 seconds"], ["60", "1 minute"], ["600", "10 minutes"]]) {
      auto.append(new Option(label, value));
    }
    auto.value = state.interval;
    autoLabel.append(auto);
    const saveControls = element("div", "kui-document-editor__save-controls");
    saveControls.append(autoLabel, save);
    toolbar.append(close, ...(chooseFolder ? [chooseFolder] : []), formatting, timestamps, wrapControls, saveControls);

    const explorer = element("section", "kui-file-explorer");
    const header = element("header", "kui-file-explorer__header");
    const folderLabel = element("span", "kui-document-editor__folder");
    header.append(element("h2", "kui-file-explorer__title", "Files"), folderLabel);
    const tree = element("ul", "kui-file-tree");
    tree.setAttribute("role", "tree");
    tree.setAttribute("aria-label", "Files");
    explorer.append(header, tree);
    const main = element("div", "kui-document-editor__main");
    const title = element("div", "kui-document-editor__title");
    const input = document.createElement("textarea");
    input.className = "kui-input kui-document-editor__input";
    input.setAttribute("aria-label", node.label);
    input.spellcheck = false;
    input.wrap = state.wrap ? "soft" : "off";
    input.value = state.text;
    main.append(title, input);
    const body = renderSplitView({
      direction: "horizontal",
      panes: [
        { label: "Files", size: state.splitSizes?.[0] ?? 28, content: explorer },
        { label: "Text editor", size: state.splitSizes?.[1] ?? 72, content: main }
      ]
    }, {
      renderPane: (content) => content,
      stackAt: 480,
      onResize: (sizes) => { state.splitSizes = sizes; }
    });
    body.classList.add("kui-document-editor__body");
    editor.append(toolbar, body);

    const dirty = () => state.path !== null && state.text !== state.saved;
    registerLeaveGuard(async () => {
      if (pendingSave) await pendingSave;
      return dirty();
    });
    function update() {
      title.textContent = state.path === null ? "Select a text file" : `${state.path}${dirty() ? " *" : ""}`;
      input.disabled = state.path === null || busy;
      for (const button of buttons) button.disabled = state.path === null || busy;
      if (chooseFolder) chooseFolder.disabled = busy;
      save.disabled = busy || !dirty();
    }

    function schedule() {
      clearTimeout(timer);
      if (!disposed && !busy && dirty() && Number(state.interval) > 0) {
        timer = setTimeout(() => { void saveDocument(); }, Number(state.interval) * 1000);
      }
    }

    async function saveDocument() {
      if (busy || !dirty()) return;
      clearTimeout(timer);
      busy = true;
      const text = state.text;
      const path = state.path;
      update();
      pendingSave = invokeAction({ action: node.onSave, id: node.id }, {
        path, text, version: state.version, ...(node.onBrowseFolders && state.folder !== null ? { folder: state.folder } : {})
      });
      const result = await pendingSave;
      pendingSave = undefined;
      busy = false;
      if (result?.state === "danger" || !result) {
        if (!disposed) {
          update();
          if (!result) showToast("Save failed; changes are still unsaved.", "danger");
        }
        return;
      }
      if (typeof result.version !== "string" || !result.version) {
        if (!disposed) {
          update();
          showToast("Save response did not contain a file version; changes remain unsaved.", "danger");
        }
        return;
      }
      state.saved = text;
      state.version = result.version;
      if (!disposed) {
        update();
        schedule();
      }
    }

    function changed() {
      state.text = input.value;
      update();
      schedule();
    }
    input.addEventListener("input", changed);
    auto.addEventListener("change", () => { state.interval = auto.value; schedule(); });
    save.addEventListener("click", () => { void saveDocument(); });
    chooseFolder?.addEventListener("click", async () => {
      if (busy) return;
      busy = true;
      clearTimeout(timer);
      update();
      folderDialog = createFolderDialog({
        initialPath: state.folder,
        createIconButton,
        browse: (path) => invokeAction({ action: node.onBrowseFolders, id: node.id }, { path })
      });
      const folder = await folderDialog.result;
      folderDialog = undefined;
      if (disposed) return;
      const accepted = folder !== null && folder !== state.folder && (!dirty() || await confirmAction({ confirm: {
        title: "Discard unsaved changes?",
        message: "The current file has unsaved changes.",
        confirmLabel: "Discard", tone: "warning"
      } }));
      if (disposed) return;
      if (accepted && await browse("", tree, folder)) {
        state.path = null;
        state.text = "";
        state.saved = "";
        state.version = "";
        input.value = "";
        tree.querySelectorAll('[aria-selected="true"]').forEach((item) => item.setAttribute("aria-selected", "false"));
      }
      busy = false;
      if (!disposed) { update(); schedule(); }
    });
    wrap.addEventListener("click", () => {
      state.wrap = !state.wrap;
      input.wrap = state.wrap ? "soft" : "off";
      wrap.setAttribute("aria-pressed", String(state.wrap));
      input.focus();
    });
    close.addEventListener("click", async () => {
      if (busy || state.path === null) return;
      busy = true;
      clearTimeout(timer);
      update();
      const accepted = !dirty() || await confirmAction({ confirm: {
        title: "Discard unsaved changes?",
        message: "The current file has unsaved changes.",
        confirmLabel: "Discard", tone: "warning"
      } });
      busy = false;
      if (disposed) return;
      if (!accepted) {
        update();
        schedule();
        return;
      }
      const selected = tree.querySelector('[aria-selected="true"]');
      if (selected) {
        selected.setAttribute("aria-selected", "false");
        selected.focus();
      }
      state.path = null;
      state.text = "";
      state.saved = "";
      state.version = "";
      input.value = "";
      update();
    });

    function replaceText(value, start, end, select) {
      input.focus();
      input.setSelectionRange(start, end);
      if (input.value.slice(start, end) === value) {
        if (!select) input.setSelectionRange(end, end);
        return;
      }
      // Unlike setRangeText, insertText participates in the browser's native undo history.
      if (!document.execCommand("insertText", false, value)) {
        showToast("Could not edit the selected text.", "danger");
        return;
      }
      const cursor = start + value.length;
      input.setSelectionRange(select ? start : cursor, cursor);
    }

    function transformLines(kind) {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const lineStart = start === 0 ? 0 : input.value.lastIndexOf("\n", start - 1) + 1;
      const lineEnd = input.value.indexOf("\n", end > start && input.value[end - 1] === "\n" ? end - 1 : end);
      const stop = lineEnd < 0 ? input.value.length : lineEnd;
      const lines = input.value.slice(lineStart, stop).split("\n");
      const removeBullets = kind === "bullet" && lines.every((line) => /^\s*[-*] /.test(line));
      const replacement = lines.map((line) => {
        if (kind === "indent") return `    ${line}`;
        if (kind === "outdent") return line.replace(/^(?:\t| {1,4})/, "");
        if (removeBullets) return line.replace(/^(\s*)[-*] /, "$1");
        return /^\s*[-*] /.test(line) ? line : line.replace(/^(\s*)/, "$1- ");
      }).join("\n");
      replaceText(replacement, lineStart, stop, true);
    }
    bullet.addEventListener("click", () => transformLines("bullet"));
    indent.addEventListener("click", () => transformLines("indent"));
    outdent.addEventListener("click", () => transformLines("outdent"));
    input.addEventListener("keydown", (event) => {
      if (event.altKey || event.metaKey) return;
      const indentSelection = !event.shiftKey &&
        ((event.key === "Tab" && !event.ctrlKey) || (event.ctrlKey && event.key === "]"));
      const outdentSelection = (event.key === "Tab" && event.shiftKey && !event.ctrlKey) ||
        (event.ctrlKey && !event.shiftKey && event.key === "[");
      if (!indentSelection && !outdentSelection) return;
      event.preventDefault();
      transformLines(indentSelection ? "indent" : "outdent");
    });
    function insertText(value) {
      replaceText(value, input.selectionStart, input.selectionEnd, false);
    }
    date.addEventListener("click", () => {
      const now = new Date();
      const value = `${String(now.getFullYear()).padStart(4, "0")}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      insertText(value);
    });
    time.addEventListener("click", () => {
      const now = new Date();
      const value = [now.getHours(), now.getMinutes(), now.getSeconds()]
        .map((part) => String(part).padStart(2, "0")).join(":");
      insertText(value);
    });

    async function open(path, button) {
      if (busy) return;
      busy = true;
      update();
      const result = await invokeAction({
        action: node.onOpen, id: node.id,
        ...(dirty() ? { confirm: {
          title: "Discard unsaved changes?",
          message: "The current file has unsaved changes.",
          confirmLabel: "Discard", tone: "warning"
        } } : {})
      }, { path, ...(node.onBrowseFolders && state.folder !== null ? { folder: state.folder } : {}) });
      busy = false;
      if (disposed) return;
      if (!result || result.state === "danger") { update(); schedule(); return; }
      const document = result.document;
      if (!document || document.path !== path || typeof document.text !== "string" ||
          typeof document.version !== "string" || !document.version) {
        update();
        showToast("Open response did not contain a valid document.", "danger");
        schedule();
        return;
      }
      clearTimeout(timer);
      state.path = document.path;
      state.text = document.text;
      state.saved = document.text;
      state.version = document.version;
      input.value = state.text;
      input.setSelectionRange(0, 0);
      tree.querySelectorAll('[aria-selected="true"]').forEach((item) => item.setAttribute("aria-selected", "false"));
      button.setAttribute("aria-selected", "true");
      update();
      input.focus();
      input.scrollTop = 0;
      input.scrollLeft = 0;
    }

    async function browse(path, list, folder = state.folder) {
      const revision = folderRevision;
      const result = await invokeAction({ action: node.onBrowse, id: node.id }, {
        path, ...(node.onBrowseFolders && folder !== null ? { folder } : {})
      });
      if (disposed || revision !== folderRevision) return false;
      if (!result || result.state === "danger") {
        if (!result) showToast("Could not read the folder.", "danger");
        return false;
      }
      if (!Array.isArray(result.entries) || result.entries.some((item) =>
        !item || typeof item.name !== "string" || typeof item.path !== "string" || typeof item.directory !== "boolean")) {
        showToast("Folder response was invalid.", "danger");
        return false;
      }
      if (path === "" && node.onBrowseFolders) {
        if (typeof result.folder !== "string" || !result.folder || (folder !== null && result.folder !== folder)) {
          showToast("Folder response did not contain the selected folder.", "danger");
          return false;
        }
        state.folder = result.folder;
        folderRevision++;
        folderLabel.textContent = `> ${state.folder}`;
        folderLabel.title = state.folder;
      }
      list.replaceChildren();
      for (const item of result.entries) {
        const entry = element("li", "kui-file-tree__item");
        entry.setAttribute("role", "none");
        const button = element("button", "kui-file-tree__button");
        button.type = "button";
        button.tabIndex = -1;
        button.setAttribute("role", "treeitem");
        const marker = element("span", "kui-file-tree__marker", item.directory ? "▸" : "");
        button.append(marker, element("span", "kui-file-tree__label", item.name));
        if (item.directory) {
          button.setAttribute("aria-expanded", "false");
          const children = element("ul", "kui-file-tree__children");
          children.setAttribute("role", "group");
          children.hidden = true;
          let loaded = false;
          button.addEventListener("click", async () => {
            if (button.getAttribute("aria-expanded") === "true") {
              button.setAttribute("aria-expanded", "false");
              marker.textContent = "▸";
              children.hidden = true;
              return;
            }
            if (!loaded) {
              button.disabled = true;
              const succeeded = await browse(item.path, children);
              button.disabled = false;
              if (disposed) return;
              if (!succeeded) return;
              loaded = true;
            }
            button.setAttribute("aria-expanded", "true");
            marker.textContent = "▾";
            children.hidden = false;
          });
          entry.append(button, children);
        } else {
          button.setAttribute("aria-selected", String(item.path === state.path));
          button.addEventListener("click", () => { void open(item.path, button); });
          entry.append(button);
        }
        list.append(entry);
      }
      if (!tree.querySelector('[role="treeitem"][tabindex="0"]')) {
        const first = tree.querySelector('[role="treeitem"]');
        if (first) first.tabIndex = 0;
      }
      return true;
    }

    tree.addEventListener("keydown", (event) => {
      const current = event.target.closest('[role="treeitem"]');
      if (!current) return;
      const visible = [...tree.querySelectorAll('[role="treeitem"]')].filter((item) => !item.closest("[hidden]"));
      const index = visible.indexOf(current);
      let next;
      if (event.key === "ArrowDown") next = visible[index + 1];
      else if (event.key === "ArrowUp") next = visible[index - 1];
      else if (event.key === "Home") next = visible[0];
      else if (event.key === "End") next = visible[visible.length - 1];
      else if (event.key === "ArrowRight" && current.hasAttribute("aria-expanded")) {
        if (current.getAttribute("aria-expanded") === "false") current.click();
        else next = current.parentElement.querySelector(':scope > ul [role="treeitem"]');
      } else if (event.key === "ArrowLeft") {
        if (current.getAttribute("aria-expanded") === "true") current.click();
        else next = current.parentElement.parentElement.closest("li")?.querySelector(':scope > [role="treeitem"]');
      } else return;
      event.preventDefault();
      if (next) {
        tree.querySelectorAll('[role="treeitem"]').forEach((item) => { item.tabIndex = item === next ? 0 : -1; });
        next.focus();
      }
    });

    const beforeUnload = (event) => {
      if (dirty()) { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener("beforeunload", beforeUnload);
    registerCleanup(() => {
      disposed = true;
      folderDialog?.close();
      clearTimeout(timer);
      window.removeEventListener("beforeunload", beforeUnload);
    });
    update();
    schedule();
    void browse("", tree);
    return editor;
  };
}
