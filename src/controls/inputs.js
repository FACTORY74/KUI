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
    const control = element("div", "kui-date-picker__control");
    const trigger = element("button", "kui-date-picker__trigger", "▦");
    const popover = element("div", "kui-date-picker__popover");
    const pickerId = `${id}-calendar`;
    const min = parseDate(node.min);
    const max = parseDate(node.max);
    const today = dateKey(new Date());
    const savedDate = String(initialValue(node));
    let month = startOfMonth(parseDate(savedDate) ?? parseDate(today));
    let focusedDate = savedDate || today;

    wrapper.classList.add("kui-date-picker");
    input.className = "kui-input";
    input.type = "text";
    input.id = id;
    input.name = node.name ?? "";
    input.value = String(initialValue(node));
    input.placeholder = "YYYY-MM-DD";
    input.autocomplete = "off";
    input.inputMode = "numeric";
    input.required = Boolean(node.required);
    input.disabled = Boolean(node.disabled);
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-haspopup", "dialog");
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-controls", pickerId);
    trigger.type = "button";
    trigger.disabled = Boolean(node.disabled);
    trigger.setAttribute("aria-label", "Open calendar");
    trigger.setAttribute("aria-controls", pickerId);
    trigger.setAttribute("aria-expanded", "false");
    popover.id = pickerId;
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-label", `${node.label ?? "Date"} calendar`);
    popover.hidden = true;

    function validDate(value) {
      const date = parseDate(value);
      return date && (!min || date >= min) && (!max || date <= max);
    }

    function defaultFocusDate() {
      let date = parseDate(input.value) ?? parseDate(today);
      if (min && date < min) date = min;
      if (max && date > max) date = max;
      return dateKey(date);
    }

    function validate() {
      if (!input.value && node.required) input.setCustomValidity("Choose a date.");
      else if (input.value && !validDate(input.value)) input.setCustomValidity("Enter a valid date within the allowed range.");
      else input.setCustomValidity("");
    }

    function close(restoreFocus = false) {
      popover.hidden = true;
      input.setAttribute("aria-expanded", "false");
      trigger.setAttribute("aria-expanded", "false");
      if (restoreFocus) input.focus();
    }

    function selectDate(value) {
      input.value = value;
      focusedDate = value;
      validate();
      changed(node, value);
      close(true);
    }

    function draw(focusSelector = null) {
      const header = element("div", "kui-date-picker__header");
      const previous = element("button", "kui-date-picker__nav", "‹");
      const title = element("strong", "kui-date-picker__month",
        new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(month));
      const next = element("button", "kui-date-picker__nav", "›");
      previous.type = next.type = "button";
      previous.classList.add("kui-date-picker__previous");
      previous.setAttribute("aria-label", "Previous month");
      next.setAttribute("aria-label", "Next month");
      previous.addEventListener("click", () => {
        month.setUTCMonth(month.getUTCMonth() - 1);
        focusedDate = dateKey(month);
        draw(".kui-date-picker__previous");
      });
      next.addEventListener("click", () => {
        month.setUTCMonth(month.getUTCMonth() + 1);
        focusedDate = dateKey(month);
        draw(".kui-date-picker__next");
      });
      next.classList.add("kui-date-picker__next");
      header.append(previous, title, next);

      const grid = element("div", "kui-date-picker__grid");
      for (const weekday of ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]) {
        const label = element("span", "kui-date-picker__weekday", weekday);
        grid.append(label);
      }

      const offset = (month.getUTCDay() + 6) % 7;
      for (let index = 0; index < 42; index++) {
        const date = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), index - offset + 1));
        const value = dateKey(date);
        const day = element("button", "kui-date-picker__day", String(date.getUTCDate()));
        day.type = "button";
        day.dataset.date = value;
        day.disabled = Boolean(node.disabled) || (min && date < min) || (max && date > max);
        day.classList.toggle("is-outside", date.getUTCMonth() !== month.getUTCMonth());
        day.classList.toggle("is-selected", value === input.value);
        day.tabIndex = value === focusedDate ? 0 : -1;
        day.setAttribute("aria-label", new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "UTC" }).format(date));
        day.setAttribute("aria-pressed", String(value === input.value));
        if (value === today) day.setAttribute("aria-current", "date");
        day.addEventListener("click", () => selectDate(value));
        day.addEventListener("keydown", (event) => {
          let delta = 0;
          if (event.key === "ArrowLeft") delta = -1;
          else if (event.key === "ArrowRight") delta = 1;
          else if (event.key === "ArrowUp") delta = -7;
          else if (event.key === "ArrowDown") delta = 7;
          else if (event.key === "PageUp" || event.key === "PageDown") {
            event.preventDefault();
            const target = addMonths(date, (event.key === "PageUp" ? -1 : 1) * (event.shiftKey ? 12 : 1));
            const targetValue = dateKey(target);
            if (!validDate(targetValue)) return;
            focusedDate = targetValue;
            month = startOfMonth(target);
            draw(`[data-date="${targetValue}"]`);
            return;
          }
          else if (event.key === "Home") delta = -((date.getUTCDay() + 6) % 7);
          else if (event.key === "End") delta = 6 - ((date.getUTCDay() + 6) % 7);
          else return;
          event.preventDefault();
          const target = new Date(date);
          target.setUTCDate(target.getUTCDate() + delta);
          const targetValue = dateKey(target);
          if (!validDate(targetValue)) return;
          focusedDate = targetValue;
          month = startOfMonth(target);
          draw(`[data-date="${targetValue}"]`);
        });
        grid.append(day);
      }

      const footer = element("div", "kui-date-picker__footer");
      const clear = element("button", "kui-date-picker__action", "Clear");
      const setToday = element("button", "kui-date-picker__action", "Today");
      clear.type = setToday.type = "button";
      clear.disabled = Boolean(node.disabled);
      setToday.disabled = Boolean(node.disabled) || !validDate(today);
      clear.addEventListener("click", () => selectDate(""));
      setToday.addEventListener("click", () => selectDate(today));
      footer.append(clear, setToday);
      popover.replaceChildren(header, grid, footer);
      if (focusSelector) popover.querySelector(focusSelector)?.focus();
    }

    function open() {
      const current = defaultFocusDate();
      focusedDate = current;
      month = startOfMonth(parseDate(current));
      draw(`[data-date="${focusedDate}"]`);
      popover.hidden = false;
      input.setAttribute("aria-expanded", "true");
      trigger.setAttribute("aria-expanded", "true");
      popover.querySelector(`[data-date="${focusedDate}"]`)?.focus();
    }

    input.addEventListener("input", () => {
      validate();
      setValue(node, input.value);
    });
    input.addEventListener("change", () => {
      validate();
      if (!input.value || validDate(input.value)) changed(node, input.value);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open();
      } else if (event.key === "Escape" && !popover.hidden) {
        close(true);
      }
    });
    trigger.addEventListener("click", open);
    popover.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    });
    document.addEventListener("pointerdown", (event) => {
      if (!wrapper.contains(event.target)) close();
    });
    validate();
    control.append(input, trigger);
    wrapper.append(control, popover);
    draw();
    return wrapper;
  }

  function parseDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(0);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCFullYear(year, month - 1, day);
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
  }

  function dateKey(date) {
    return `${String(date.getUTCFullYear()).padStart(4, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
  }

  function startOfMonth(date) {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  }

  function addMonths(date, count) {
    const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + count, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(date.getUTCDate(), lastDay));
    return target;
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
