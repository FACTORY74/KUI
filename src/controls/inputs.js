import { element } from "./dom.js";

export function createInputRenderers({ getValue, setValue, invokeAction, notifyValueChange, resolveValue }) {
  let nextId = 0;

  function field(node, className = "") {
    const id      = `kui-input-${++nextId}`;
    const wrapper = element("div", `kui-field kui-input-control ${className}`.trim());
    const label   = element("label", "kui-field__label", node.label);
    label.htmlFor = id;
    wrapper.append(label);
    return { id, wrapper };
  }

  function initialValue(node, fallback = "") {
    return getValue(node, resolveValue(node.value) ?? fallback);
  }

  function changed(node, value) {
    setValue(node, value);
    notifyValueChange(node, value);
  }

  function renderTextField(node) {
    const { id, wrapper } = field(node);
    const input = document.createElement(node.multiline ? "textarea" : "input");
    input.className = "kui-input";
    if (!node.multiline) input.type = node.inputType ?? (node.type === "textField" ? "text" : node.type) ?? "text";
    input.id = id;
    input.name = node.name ?? "";
    input.value = String(initialValue(node));
    input.placeholder = node.placeholder ?? "";
    input.required = Boolean(node.required);
    input.disabled = Boolean(node.disabled);
    input.addEventListener("input", () => setValue(node, input.value));
    input.addEventListener("change", () => changed(node, input.value));
    wrapper.append(input);
    return wrapper;
  }

  function renderSelect(node) {
    const { id, wrapper } = field(node);
    const select = document.createElement("select");
    select.className = "kui-input";
    select.id = id;
    select.name = node.name ?? "";
    select.required = Boolean(node.required);
    select.disabled = Boolean(node.disabled);
    for (const option of node.options) {
      const item = document.createElement("option");
      item.value = typeof option === "string" ? option : option.value;
      item.textContent = typeof option === "string" ? option : option.label;
      select.append(item);
    }
    select.value = String(initialValue(node, select.options[0]?.value ?? ""));
    select.addEventListener("change", () => changed(node, select.value));
    wrapper.append(select);
    return wrapper;
  }

  function renderCheckbox(node) {
    return renderToggle(node, "checkbox");
  }

  function renderSwitch(node) {
    return renderToggle(node, "switch");
  }

  function renderToggle(node, kind) {
    const wrapper = element("label", `kui-toggle kui-toggle--${kind}`);
    const input   = document.createElement("input");
    input.type = "checkbox";
    input.name = node.name ?? "";
    input.checked = Boolean(initialValue(node, false));
    input.disabled = Boolean(node.disabled);
    input.required = Boolean(node.required);
    if (kind === "switch") input.setAttribute("role", "switch");
    input.addEventListener("change", () => changed(node, input.checked));
    wrapper.append(input, element("span", "kui-toggle__indicator"), element("span", "kui-toggle__label", node.label));
    return wrapper;
  }

  function renderRadioGroup(node) {
    const group  = element("fieldset", "kui-radio-group");
    const legend = element("legend", "kui-field__label", node.label);
    const name   = node.name ?? `kui-radio-${++nextId}`;
    const value  = String(initialValue(node));
    group.append(legend);
    for (const option of node.options) {
      const item = typeof option === "string" ? { label: option, value: option } : option;
      const label = element("label", "kui-radio-group__option");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = name;
      input.value = item.value;
      input.checked = item.value === value;
      input.disabled = Boolean(node.disabled);
      input.required = Boolean(node.required);
      input.addEventListener("change", () => { if (input.checked) changed(node, input.value); });
      label.append(input, element("span", "", item.label));
      group.append(label);
    }
    return group;
  }

  function renderSearchField(node) {
    const { id, wrapper } = field(node, "kui-search-field");
    const input = document.createElement("input");
    input.className = "kui-input";
    input.type = "search";
    input.id = id;
    input.name = node.name ?? "";
    input.value = String(initialValue(node));
    input.placeholder = node.placeholder ?? "Search";
    input.disabled = Boolean(node.disabled);
    input.required = Boolean(node.required);
    input.addEventListener("input", () => setValue(node, input.value));
    input.addEventListener("change", () => changed(node, input.value));
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && node.onSearch) invokeAction({ action: node.onSearch }, { value: input.value });
    });
    wrapper.append(input);
    return wrapper;
  }

  function renderSearchableSelect(node) {
    const { id, wrapper } = field(node, "kui-combobox");
    const input = document.createElement("input");
    const valueInput = document.createElement("input");
    const list  = element("ul", "kui-combobox__list");
    const listId = `${id}-list`;
    const options = node.options.map((option) => typeof option === "string" ? { label: option, value: option } : option);
    const saved = initialValue(node);
    let selected = options.find((option) => option.value === (typeof saved === "object" && saved !== null ? saved.value : saved));
    let visible  = [];
    let active   = -1;
    input.className = "kui-input";
    input.id = id;
    input.type = "text";
    input.autocomplete = "off";
    input.value = (typeof saved === "object" && saved !== null ? saved.query : undefined) ?? selected?.label ?? "";
    input.placeholder = node.placeholder ?? "Choose an option";
    input.disabled = Boolean(node.disabled);
    input.required = Boolean(node.required);
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-controls", listId);
    valueInput.type = "hidden";
    valueInput.name = node.name ?? "";
    valueInput.value = selected?.value ?? "";
    valueInput.disabled = Boolean(node.disabled);
    list.id = listId;
    list.setAttribute("role", "listbox");
    list.hidden = true;

    function validateSelection() {
      input.setCustomValidity(node.required && (!selected || input.value !== selected.label) ? "Choose an option." : "");
    }

    function close() {
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      active = -1;
    }

    function highlight(index) {
      if (!visible.length) return;
      active = (index + visible.length) % visible.length;
      input.setAttribute("aria-activedescendant", `${listId}-${active}`);
      [...list.children].forEach((child, position) => child.classList.toggle("is-active", position === active));
      list.children[active]?.scrollIntoView({ block: "nearest" });
    }

    function choose(option) {
      selected = option;
      input.value = option.label;
      valueInput.value = option.value;
      validateSelection();
      changed(node, option.value);
      close();
    }

    function show(all = false) {
      visible = options.filter((option) => all || option.label.toLocaleLowerCase().includes(input.value.toLocaleLowerCase()));
      list.replaceChildren();
      visible.forEach((option, index) => {
        const item = element("li", "kui-combobox__option", option.label);
        item.id = `${listId}-${index}`;
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", String(option.value === selected?.value));
        item.addEventListener("pointerdown", (event) => event.preventDefault());
        item.addEventListener("click", () => choose(option));
        list.append(item);
      });
      list.hidden = visible.length === 0;
      input.setAttribute("aria-expanded", String(!list.hidden));
      active = -1;
      input.removeAttribute("aria-activedescendant");
    }

    input.addEventListener("focus", () => show(true));
    input.addEventListener("input", () => {
      setValue(node, { value: selected?.value ?? "", query: input.value });
      validateSelection();
      show();
    });
    input.addEventListener("blur", () => {
      close();
      input.value = selected?.label ?? "";
      setValue(node, selected?.value ?? "");
      validateSelection();
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { close(); input.value = selected?.label ?? ""; setValue(node, selected?.value ?? ""); validateSelection(); return; }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (list.hidden) show(true);
        highlight(active + (event.key === "ArrowDown" ? 1 : -1));
      }
      if (event.key === "Enter" && !list.hidden && active >= 0) {
        event.preventDefault();
        choose(visible[active]);
      }
    });
    validateSelection();
    wrapper.append(input, valueInput, list);
    return wrapper;
  }

  function renderDatePicker(node) {
    const { id, wrapper } = field(node);
    const input = document.createElement("input");
    input.className = "kui-input";
    input.type = "date";
    input.id = id;
    input.name = node.name ?? "";
    input.value = String(initialValue(node));
    input.min = node.min ?? "";
    input.max = node.max ?? "";
    input.required = Boolean(node.required);
    input.disabled = Boolean(node.disabled);
    input.addEventListener("input", () => setValue(node, input.value));
    input.addEventListener("change", () => changed(node, input.value));
    wrapper.append(input);
    return wrapper;
  }

  function renderFilePicker(node) {
    const { id, wrapper } = field(node, "kui-file-picker");
    const input  = document.createElement("input");
    const status = element("span", "kui-file-picker__status", "No files selected");
    input.className = "kui-input";
    input.type = "file";
    input.id = id;
    input.name = node.name ?? "";
    input.accept = node.accept ?? "";
    input.multiple = Boolean(node.multiple);
    input.disabled = Boolean(node.disabled);
    input.required = Boolean(node.required);
    const savedFiles = getValue(node, null);
    if (savedFiles) input.files = savedFiles;
    let upload;
    input.addEventListener("change", () => {
      setValue(node, input.files);
      status.textContent = input.files.length ? [...input.files].map((file) => file.name).join(", ") : "No files selected";
      if (upload) upload.disabled = Boolean(node.disabled) || !input.files.length;
      notifyValueChange(node, [...input.files]);
    });
    wrapper.append(input, status);
    if (node.onUpload) {
      upload = element("button", "kui-button kui-button--accent", node.uploadLabel ?? "Upload");
      upload.type = "button";
      upload.disabled = Boolean(node.disabled) || !input.files.length;
      upload.addEventListener("click", () => {
        if (input.files.length) invokeAction({ action: node.onUpload }, { files: [...input.files] });
      });
      wrapper.append(upload);
    }
    if (input.files.length) status.textContent = [...input.files].map((file) => file.name).join(", ");
    return wrapper;
  }

  return { renderTextField, renderSelect, renderCheckbox, renderRadioGroup, renderSwitch,
    renderSearchField, renderSearchableSelect, renderDatePicker, renderFilePicker };
}
