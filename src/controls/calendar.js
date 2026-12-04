import { element } from "./dom.js";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

export function renderMonthCalendar(node, onSelect) {
  const calendar = element("section", "kui-calendar");
  calendar.setAttribute("aria-label", node.label ?? node.title ?? "Calendar");
  const initial = parseDate(node.selectedDate) ?? parseDate(`${node.month}-01`) ?? new Date();
  const month   = new Date(Date.UTC(initial.getUTCFullYear(), initial.getUTCMonth(), 1));
  let selected  = dateKey(initial);
  const events  = new Set((Array.isArray(node.events) ? node.events : []).map((event) => event.date));

  function draw() {
    const header  = element("header", "kui-calendar__header");
    const title   = element("strong", "kui-calendar__title", node.title ?? "Calendar");
    const nav     = element("div", "kui-calendar__navigation");
    const before  = element("button", "kui-calendar__button", "‹");
    const after   = element("button", "kui-calendar__button", "›");
    const current = element("span", "kui-calendar__month", new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" }).format(month));
    const today   = element("button", "kui-calendar__today", "Today");
    before.type = after.type = "button";
    today.type = "button";
    before.setAttribute("aria-label", "Previous month");
    after.setAttribute("aria-label", "Next month");
    before.addEventListener("click", () => { month.setUTCMonth(month.getUTCMonth() - 1); draw(); });
    after.addEventListener("click", () => { month.setUTCMonth(month.getUTCMonth() + 1); draw(); });
    today.addEventListener("click", () => {
      const now = new Date();
      month.setUTCFullYear(now.getFullYear(), now.getMonth(), 1);
      selected = dateKey(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
      draw();
      onSelect?.(selected);
    });
    nav.append(before, current, after, today);
    header.append(title, nav);

    const grid = element("div", "kui-calendar__grid");
    weekdays.forEach((day) => grid.append(element("span", "kui-calendar__weekday", day)));
    const offset = (month.getUTCDay() + 6) % 7;
    const days   = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
    const cells  = Math.ceil((offset + days) / 7) * 7;
    for (let index = 0; index < cells; index++) {
      const date = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), index - offset + 1));
      const key  = dateKey(date);
      const day  = element("button", "kui-calendar__day", String(date.getUTCDate()));
      day.type = "button";
      day.classList.toggle("is-outside", date.getUTCMonth() !== month.getUTCMonth());
      day.classList.toggle("is-selected", key === selected);
      day.classList.toggle("has-event", events.has(key));
      day.setAttribute("aria-label", new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeZone: "UTC" }).format(date));
      day.setAttribute("aria-pressed", String(key === selected));
      day.addEventListener("click", () => {
        selected = key;
        month.setUTCFullYear(date.getUTCFullYear(), date.getUTCMonth(), 1);
        draw();
        onSelect?.(key);
      });
      grid.append(day);
    }
    calendar.replaceChildren(header, grid);
  }

  draw();
  return calendar;
}
