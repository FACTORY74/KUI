import { element } from "./dom.js";

export function createDatePickerRenderer({ field, initialValue, changed, setValue }) {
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

  return renderDatePicker;
}
