import { renderLoadingState } from "./loading.js";

let progressId = 0;
let tableId = 0;

export function createDataRenderers({ element, model, resolveValue, getPageId, registerValue, invokeAction, createIconButton }) {
  const tableStates = new Map();
  function renderMetric(node) {
    const metric = element("article", "kui-metric");
    metric.append(
      element("span", "kui-metric__label", node.label),
      element("strong", "kui-metric__value", String(resolveValue(node.value))),
      element("span", "kui-metric__detail", node.detail ?? "")
    );
    return metric;
  }

  function renderProgress(node) {
    const wrapper = element("div", "kui-progress-control");
    const maximum = Number.isFinite(node.max) && node.max > 0 ? node.max : 100;
    const value = Math.min(maximum, Math.max(0, Number(node.value) || 0));
    const percent = value / maximum * 100;
    const labelId = `kui-progress-${++progressId}`;
    const header = element("div", "kui-progress-control__header");
    const label = element("span", "kui-progress-control__label", node.label ?? "Progress");
    label.id = labelId;
    const valueLabel = element("span", "kui-progress-control__value", node.valueLabel ?? `${Math.round(percent)}%`);
    const progress = document.createElement("progress");
    progress.className = `kui-progress kui-progress--${node.tone ?? "accent"}`;
    progress.max = maximum;
    progress.value = value;
    progress.setAttribute("aria-labelledby", labelId);

    header.append(label, valueLabel);
    wrapper.append(header, progress);
    return wrapper;
  }

  function renderNotice(node) {
    const notice = element("aside", `kui-notice kui-notice--${node.tone ?? "info"}`);
    notice.setAttribute("role", "status");
    notice.textContent = node.message;
    return notice;
  }

  function renderTag(node) {
    const tag = element("span", `kui-tag kui-tag--${node.tone ?? "info"}`);
    tag.textContent = String(resolveValue(node.value ?? node.label));
    return tag;
  }

  function renderTable(node) {
    const resource = model.resources?.[node.resource];
    const wrapper  = element("section", "kui-table-wrap");
    const key      = node;
    const pageId   = getPageId();
    if (!tableStates.has(pageId)) tableStates.set(pageId, new WeakMap());
    const states   = tableStates.get(pageId);
    const state    = states.get(key) ?? { search: "", filters: {}, sortKey: null, sortDirection: 1, page: 1 };
    states.set(key, state);
    const selectionName = `kui-table-selection-${++tableId}`;
    if (node.selectionKey) {
      if (resource?.state === "ready" && !resource.items.some((row) => row[node.selectionKey] === state.selected)) {
        state.selected = undefined;
      }
      registerValue(node, wrapper, () => resource?.state === "ready" ? state.selected : undefined);
    }

    if (!resource || resource.state === "loading") {
      wrapper.append(renderLoadingState({ label: "Loading resource" }));
      return wrapper;
    }
    if (resource.state === "failure" || resource.state === "offline") {
      const message = resource.message ?? "The resource could not be loaded.";
      wrapper.append(renderNotice({ message, tone: resource.state === "offline" ? "warning" : "danger" }));
      return wrapper;
    }

    const rows    = Array.isArray(resource.items) ? resource.items : [];
    const columns = node.columns ?? [];
    const toolbar = element("div", "kui-table-toolbar");
    const content = element("div", "kui-table-content");
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

    if (node.searchable) {
      const search = document.createElement("input");
      search.type = "search";
      search.className = "kui-input kui-table-toolbar__search";
      search.placeholder = "Search rows";
      search.value = state.search;
      search.setAttribute("aria-label", `Search ${node.label ?? "table"}`);
      search.addEventListener("input", () => { state.search = search.value; state.page = 1; drawRows(); });
      toolbar.append(search);
    }
    for (const column of columns.filter((column) => column.filterable)) {
      const select = document.createElement("select");
      select.className = "kui-input";
      const values = [...new Set(rows.map((row) => String(row[column.key] ?? "")))].sort(collator.compare);
      select.setAttribute("aria-label", `Filter ${column.header ?? column.key}`);
      select.append(new Option(`All ${column.header ?? column.key}`, ""));
      for (const value of values) select.append(new Option(value, value));
      select.value = state.filters[column.key] ?? "";
      select.addEventListener("change", () => { state.filters[column.key] = select.value; state.page = 1; drawRows(); });
      toolbar.append(select);
    }
    if (toolbar.childElementCount) wrapper.append(toolbar);
    wrapper.append(content);

    function drawRows() {
      const query = state.search.toLocaleLowerCase();
      let visible = rows.filter((row) => {
        const matchesSearch = !query || columns.some((column) => String(row[column.key] ?? "").toLocaleLowerCase().includes(query));
        const matchesFilters = columns.every((column) => !state.filters[column.key] || String(row[column.key] ?? "") === state.filters[column.key]);
        return matchesSearch && matchesFilters;
      });
      if (state.sortKey) {
        visible = [...visible].sort((left, right) => state.sortDirection * collator.compare(
          String(left[state.sortKey] ?? ""), String(right[state.sortKey] ?? "")
        ));
      }
      if (!visible.length) {
        content.replaceChildren(element("div", "kui-empty-state", node.emptyState ?? "No results."));
        return;
      }

      const pageSize  = node.pageSize ?? visible.length;
      const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
      state.page = Math.min(state.page, pageCount);
      const pageRows = visible.slice((state.page - 1) * pageSize, state.page * pageSize);
      const scroll   = element("div", "kui-table-scroll");
      const table    = element("table", "kui-table");
      const caption  = element("caption", "kui-sr-only", node.label ?? "Data table");
      const thead    = document.createElement("thead");
      const headings = document.createElement("tr");
      const tbody    = document.createElement("tbody");

      if (node.selectionKey) {
        const heading = document.createElement("th");
        heading.scope = "col";
        heading.textContent = "Select";
        headings.append(heading);
      }
      for (const column of columns) {
        const cell = document.createElement("th");
        cell.scope = "col";
        if (node.sortable && column.sortable !== false && column.cell !== "button") {
          const button = element("button", "kui-table__sort", column.header ?? column.key);
          button.type = "button";
          if (state.sortKey === column.key) {
            cell.setAttribute("aria-sort", state.sortDirection === 1 ? "ascending" : "descending");
            button.append(element("span", "kui-table__sort-arrow", state.sortDirection === 1 ? "↑" : "↓"));
          }
          button.addEventListener("click", () => {
            state.sortDirection = state.sortKey === column.key ? -state.sortDirection : 1;
            state.sortKey = column.key;
            state.page = 1;
            drawRows();
            [...content.querySelectorAll(".kui-table__sort")].find((item) => item.textContent.startsWith(column.header ?? column.key))?.focus();
          });
          cell.append(button);
        } else {
          cell.textContent = column.header ?? column.key;
        }
        headings.append(cell);
      }
      for (const row of pageRows) {
        const tableRow = document.createElement("tr");
        if (node.selectionKey) {
          tableRow.className = "kui-table__row--selectable";
          const selection = document.createElement("input");
          selection.type = "radio";
          selection.name = selectionName;
          selection.value = row[node.selectionKey];
          selection.checked = selection.value === state.selected;
          const description = [...new Set(columns.map((column) => String(row[column.key] ?? "")).filter(Boolean))].join(", ");
          selection.setAttribute("aria-label", `Select ${description || selection.value}`);
          tableRow.classList.toggle("kui-table__row--selected", selection.checked);
          const select = () => {
            if (state.selected === selection.value) return;
            state.selected = row[node.selectionKey];
            selection.checked = true;
            for (const item of tbody.querySelectorAll("tr")) item.classList.toggle("kui-table__row--selected", item === tableRow);
            if (node.onSelect) invokeAction({ action: node.onSelect, id: node.id, valueRefs: node.valueRefs },
              { value: state.selected, item: row });
          };
          selection.addEventListener("change", select);
          tableRow.addEventListener("click", (event) => {
            if (event.target !== selection && !(event.target instanceof Element && event.target.closest("a, button"))) select();
          });
          const cell = document.createElement("td");
          cell.append(selection);
          tableRow.append(cell);
        }
        for (const column of columns) {
          const cell  = document.createElement("td");
          const value = row[column.key] ?? "—";
          if (column.cell === "tag") cell.append(renderTag({ label: value, tone: toneForValue(value) }));
          else if (column.cell === "link") {
            const link = element("a", column.appearance === "text" ? "kui-table__text-link" : "kui-button kui-button--subtle kui-table__link", column.label ?? String(value));
            link.href = row[column.hrefKey];
            link.target = column.target ?? "_blank";
            if (link.target === "_blank") link.rel = "noopener noreferrer";
            link.setAttribute("aria-label", `${column.label ?? "Open"} ${value}`);
            cell.append(link);
          } else if (column.cell === "button") {
            const button = column.icon
              ? createIconButton({ icon: column.icon, label: column.label })
              : element("button", "kui-button kui-button--subtle", column.label);
            button.type = "button";
            button.setAttribute("aria-label", `${column.label} ${value}`);
            button.addEventListener("click", () => invokeAction({
              action: column.action, id: node.id, label: column.label, confirm: column.confirm, valueRefs: column.valueRefs
            }, { item: row, value: row[column.key], columnKey: column.key }));
            cell.append(button);
          } else cell.textContent = String(value);
          tableRow.append(cell);
        }
        tbody.append(tableRow);
      }
      thead.append(headings);
      table.append(caption, thead, tbody);
      scroll.append(table);
      content.replaceChildren(scroll);

      if (node.pageSize && pageCount > 1) {
        const pager = element("nav", "kui-table-pager");
        const back  = element("button", "kui-button kui-button--subtle", "Previous");
        const next  = element("button", "kui-button kui-button--subtle", "Next");
        back.type = next.type = "button";
        back.disabled = state.page === 1;
        next.disabled = state.page === pageCount;
        back.addEventListener("click", () => { state.page--; drawRows(); });
        next.addEventListener("click", () => { state.page++; drawRows(); });
        pager.setAttribute("aria-label", `${node.label ?? "Table"} pages`);
        pager.append(back, element("span", "", `Page ${state.page} of ${pageCount}`), next);
        content.append(pager);
      }
    }

    drawRows();
    return wrapper;
  }
  function toneForValue(value) {
    const lookup = {
      Active:  "success",
      Draft:   "warning",
      Offline: "danger",
      Review:  "info"
    };
    return lookup[value] ?? "info";
  }

  return {
    renderMetric, renderProgress, renderNotice, renderTag, renderTable,
    resetTableState: (pageId) => tableStates.delete(pageId),
    clearTableStates: () => tableStates.clear()
  };
}
