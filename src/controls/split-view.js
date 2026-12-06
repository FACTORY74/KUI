export function createSplitViewRenderer({ renderNode, splitObservers, element, clamp }) {
  function renderSplitView(node, { renderPane = renderNode, stackAt = 680, onResize } = {}) {
    const direction = node.direction ?? "horizontal";
    const split = element("div", `kui-split-view kui-split-view--${direction}`);
    const initialSizes = node.panes.map((pane) => Number(pane.size) || 1);
    const total = initialSizes.reduce((sum, size) => sum + size, 0);
    let sizes = initialSizes.map((size) => size / total * 100);
    const separators = [];

    function verticalLayout() {
      return direction === "vertical" || (direction === "horizontal" && window.matchMedia(`(max-width: ${stackAt}px)`).matches);
    }

    function applySizes() {
      const vertical = verticalLayout();
      const tracks = [];
      sizes.forEach((size, index) => {
        tracks.push(`minmax(0, ${size}fr)`);
        if (index < sizes.length - 1) tracks.push("5px");
      });
      split.style.gridTemplateColumns = vertical ? "minmax(0, 1fr)" : tracks.join(" ");
      split.style.gridTemplateRows = vertical ? tracks.join(" ") : "minmax(0, 1fr)";
      split.classList.toggle("is-stacked", vertical && direction === "horizontal");
      separators.forEach((separator) => {
        separator.setAttribute("aria-orientation", vertical ? "horizontal" : "vertical");
      });
    }

    node.panes.forEach((pane, index) => {
      const paneElement = element("section", "kui-split-view__pane");
      if (pane.label) paneElement.setAttribute("aria-label", pane.label);
      paneElement.append(renderPane(pane.content));
      split.append(paneElement);

      if (index < node.panes.length - 1) {
        const separator = element("div", "kui-split-view__separator");
        separator.setAttribute("role", "separator");
        separator.setAttribute("tabindex", "0");
        separator.setAttribute("aria-label", `Resize ${pane.label ?? `panel ${index + 1}`}`);
        separator.setAttribute("aria-orientation", verticalLayout() ? "horizontal" : "vertical");
        const minPaneSize = Math.max(5, Number(pane.minSize) || 15);
        const nextPaneMinSize = Math.max(5, Number(node.panes[index + 1].minSize) || 15);
        separator.setAttribute("aria-valuemin", String(minPaneSize));
        separator.setAttribute("aria-valuemax", String(Math.max(minPaneSize, 100 - nextPaneMinSize)));
        separator.setAttribute("aria-valuenow", String(Math.round(sizes[index])));
        separators.push(separator);

        let dragStart = null;
        separator.addEventListener("pointerdown", (event) => {
          dragStart = {
            pointer: verticalLayout() ? event.clientY : event.clientX,
            size: sizes[index],
            total: verticalLayout() ? split.clientHeight : split.clientWidth
          };
          separator.setPointerCapture(event.pointerId);
        });
        separator.addEventListener("pointermove", (event) => {
          if (!dragStart || dragStart.total <= 0) return;
          const pointer = verticalLayout() ? event.clientY : event.clientX;
          const delta = (pointer - dragStart.pointer) / dragStart.total * 100;
          const pairTotal = sizes[index] + sizes[index + 1];
          const next = clamp(dragStart.size + delta, minPaneSize, pairTotal - nextPaneMinSize);
          sizes[index] = next;
          sizes[index + 1] = pairTotal - next;
          applySizes();
          separator.setAttribute("aria-valuenow", String(Math.round(next)));
          onResize?.([...sizes]);
        });
        separator.addEventListener("pointerup", () => { dragStart = null; });
        separator.addEventListener("pointercancel", () => { dragStart = null; });
        separator.addEventListener("keydown", (event) => {
          const decreaseKey = verticalLayout() ? "ArrowUp" : "ArrowLeft";
          const increaseKey = verticalLayout() ? "ArrowDown" : "ArrowRight";
          if (![decreaseKey, increaseKey].includes(event.key)) return;
          event.preventDefault();
          const pairTotal = sizes[index] + sizes[index + 1];
          const delta = event.key === increaseKey ? 2 : -2;
          sizes[index] = clamp(sizes[index] + delta, minPaneSize, pairTotal - nextPaneMinSize);
          sizes[index + 1] = pairTotal - sizes[index];
          applySizes();
          separator.setAttribute("aria-valuenow", String(Math.round(sizes[index])));
          onResize?.([...sizes]);
        });
        split.append(separator);
      }
    });

    applySizes();
    const observer = new ResizeObserver(applySizes);
    observer.observe(split);
    splitObservers.add(observer);
    return split;
  }

  return renderSplitView;
}
