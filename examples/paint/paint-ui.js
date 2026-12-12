import { createSplitViewRenderer } from "../../src/controls/split-view.js";

const states = new WeakMap();

const tools = [
  ["pencil",    "Pencil",      "pencil"],
  ["eraser",    "Eraser",      "eraser"],
  ["fill",      "Fill",        "paint-bucket-fill"],
  ["picker",    "Pick colour", "color-picker"],
  ["line",      "Line",        "line-tool"],
  ["rectangle", "Rectangle",   "rectangle-wide"],
  ["ellipse",   "Ellipse",     "circle"],
  ["text",      "Text",        "text"],
  ["select",    "Select region", "draw-square"],
];

export const stylesheet    = "/examples/paint/paint-ui.css";
export const workspaceClass = "kui-paint-extension";

export const controls = Object.freeze({
  imageEditor: {
    properties: ["label", "onBrowse", "onBrowseFolders", "onOpen", "onSave"],
    render:     renderImageEditor,
    validate:   validateImageEditor,
  },
});

function validateImageEditor(node, path, { actionNames, errors }) {
  if (typeof node.label !== "string" || !node.label.trim()) errors.push(`${path}.label must be text.`);
  for (const property of ["onBrowse", "onBrowseFolders", "onOpen", "onSave"]) {
    if (typeof node[property] !== "string" || !actionNames.has(node[property])) {
      errors.push(`${path}.${property} must name an action.`);
    }
  }
}

function renderImageEditor(node, { invokeAction, registerCleanup }) {
  const state = states.get(node) ?? newState();
  states.set(node, state);
  const splitObservers = new Set();
  const renderSplitView = createSplitViewRenderer({
    renderNode:      (content) => content,
    splitObservers,
    element:          (tag, className, text) => create(tag, className, ...(text === undefined ? [] : [text])),
    clamp:            (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value)),
  });
  const editor = create("section", "kui-paint", { "aria-label": node.label });
  const canvas = document.createElement("canvas");
  canvas.width  = state.width;
  canvas.height = state.height;
  canvas.className = "kui-paint__canvas";
  canvas.tabIndex  = 0;
  canvas.setAttribute("aria-label", "Drawing canvas");
  const display = canvas.getContext("2d", { willReadFrequently: true });
  if (!state.layers) state.layers = [makeLayer("Background", canvas.width, canvas.height)];
  let context = state.layers[state.activeLayer].canvas.getContext("2d", { willReadFrequently: true });
  const viewport = create("div", "kui-paint__viewport");
  viewport.append(canvas);
  const status = create("output", "kui-paint__status", "New image · 1024 × 720");
  status.setAttribute("aria-live", "polite");
  const title = create("div", "kui-paint__document", "Untitled");
  const undo = iconButton("Undo", "arrow-left", () => restoreHistory(-1));
  const redo = iconButton("Redo", "arrow-right", () => restoreHistory(1));
  const save = iconButton("Save", "save", () => { void saveImage(); });
  save.classList.add("kui-paint__save");
  const size = numberStepper(state.size, "Stroke size", 64);
  const foreground = colourInput(state.foreground, "Foreground colour");
  const background = colourInput(state.background, "Canvas colour");
  const width = numberStepper(state.width, "Canvas width");
  const height = numberStepper(state.height, "Canvas height");
  const tree = create("ul", "kui-file-tree", { role: "tree", "aria-label": "Image files" });
  const folderLabel = create("div", "kui-paint__folder", "Loading folder…");
  const chooseFolderButton = iconButton("Choose folder", "folder-search", () => { void chooseFolder(); });
  chooseFolderButton.classList.add("kui-paint__choose-folder");
  const toolButtons = new Map();
  const layerList = create("div", "kui-paint__layers-list", { "aria-label": "Layers" });
  const textInput = document.createElement("input");
  textInput.className = "kui-input";
  textInput.placeholder = "Text to draw";
  textInput.setAttribute("aria-label", "Text to draw");
  const textSize = numberStepper(24, "Text size", 256);

  const composite = (selection = true) => {
    display.clearRect(0, 0, canvas.width, canvas.height);
    for (const layer of state.layers) if (layer.visible) display.drawImage(layer.canvas, 0, 0);
    if (selection && state.selection) {
      display.save();
      display.strokeStyle = "#000000";
      display.lineWidth = 1;
      display.setLineDash([5, 3]);
      display.strokeRect(state.selection.x + 0.5, state.selection.y + 0.5, state.selection.w, state.selection.h);
      display.restore();
    }
  };

  const renderLayers = () => {
    layerList.replaceChildren();
    state.layers.forEach((layer, index) => {
      const row = create("div", "kui-paint__layer");
      const select = button(layer.name, "kui-button kui-button--subtle", () => {
        state.activeLayer = index;
        state.selection = null;
        context = layer.canvas.getContext("2d", { willReadFrequently: true });
        composite();
        renderLayers();
      });
      select.setAttribute("aria-pressed", String(index === state.activeLayer));
      const visible = document.createElement("input");
      visible.type = "checkbox";
      visible.checked = layer.visible;
      visible.setAttribute("aria-label", `Show ${layer.name}`);
      visible.addEventListener("change", () => { layer.visible = visible.checked; commit(); });
      row.append(visible, select);
      layerList.prepend(row);
    });
  };

  const paint = () => {
    context.fillStyle = state.background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    commit();
  };

  const updateChrome = () => {
    undo.disabled = state.historyIndex <= 0;
    redo.disabled = state.historyIndex < 0 || state.historyIndex >= state.history.length - 1;
    save.disabled = !state.path || !state.dirty;
    title.textContent = state.name ? `${state.name}${state.dirty ? " *" : ""}` : "Untitled";
    status.textContent = `${state.name ?? "New image"} · ${canvas.width} × ${canvas.height}${state.dirty ? " · unsaved" : ""}`;
    for (const [name, item] of toolButtons) item.setAttribute("aria-pressed", String(name === state.tool));
  };

  const commit = () => {
    composite();
    const snapshot = { width: canvas.width, height: canvas.height, active: state.activeLayer,
      layers: state.layers.map((layer) => ({ name: layer.name, visible: layer.visible, data: layer.canvas.toDataURL("image/png") })) };
    if (state.savedHistoryIndex > state.historyIndex) state.savedHistoryIndex = -1;
    state.history.splice(state.historyIndex + 1);
    state.history.push(snapshot);
    if (state.history.length > 30) { state.history.shift(); state.savedHistoryIndex--; }
    state.historyIndex = state.history.length - 1;
    state.dirty = state.historyIndex !== state.savedHistoryIndex;
    updateChrome();
    renderLayers();
  };

  const restoreHistory = async (offset) => {
    const index = state.historyIndex + offset;
    if (index < 0 || index >= state.history.length) return;
    const snapshot = state.history[index];
    const layers = await Promise.all(snapshot.layers.map(async (saved) => {
      const image = new Image();
      image.src = saved.data;
      await image.decode();
      const layer = makeLayer(saved.name, snapshot.width, snapshot.height);
      layer.visible = saved.visible;
      layer.canvas.getContext("2d").drawImage(image, 0, 0);
      return layer;
    }));
      canvas.width = state.width = snapshot.width;
      canvas.height = state.height = snapshot.height;
      width.value = String(canvas.width);
      height.value = String(canvas.height);
      state.layers = layers;
      state.activeLayer = snapshot.active;
      state.selection = null;
      context = layers[state.activeLayer].canvas.getContext("2d", { willReadFrequently: true });
      composite();
      state.historyIndex = index;
      state.dirty = state.historyIndex !== state.savedHistoryIndex;
      updateChrome();
      renderLayers();
  };

  const point = (event) => {
    const box = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(canvas.width - 1,  Math.floor((event.clientX - box.left) * canvas.width / box.width))),
      y: Math.max(0, Math.min(canvas.height - 1, Math.floor((event.clientY - box.top)  * canvas.height / box.height))),
    };
  };

  const stroke = (from, to) => {
    context.save();
    context.strokeStyle = state.foreground;
    if (state.tool === "eraser") context.globalCompositeOperation = "destination-out";
    context.lineWidth   = state.size;
    context.lineCap     = "round";
    context.lineJoin    = "round";
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
    context.restore();
  };

  const drawShape = (from, to, constrain = false) => {
    if (constrain && (state.tool === "rectangle" || state.tool === "ellipse")) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const directionX = dx < 0 ? -1 : 1;
      const directionY = dy < 0 ? -1 : 1;
      const limitX = directionX < 0 ? from.x : canvas.width - 1 - from.x;
      const limitY = directionY < 0 ? from.y : canvas.height - 1 - from.y;
      const side = Math.min(Math.max(Math.abs(dx), Math.abs(dy)), limitX, limitY);
      to = { x: from.x + directionX * side, y: from.y + directionY * side };
    }
    context.save();
    context.strokeStyle = state.foreground;
    context.lineWidth   = state.size;
    context.lineCap     = "round";
    context.beginPath();
    if (state.tool === "line") {
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
    } else if (state.tool === "rectangle") {
      context.rect(from.x, from.y, to.x - from.x, to.y - from.y);
    } else {
      const centerX = (from.x + to.x) / 2;
      const centerY = (from.y + to.y) / 2;
      context.ellipse(centerX, centerY, Math.abs(to.x - from.x) / 2, Math.abs(to.y - from.y) / 2, 0, 0, Math.PI * 2);
    }
    context.stroke();
    context.restore();
  };

  const floodFill = (start) => {
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = image.data;
    const target = colourAt(pixels, canvas.width, Math.floor(start.x), Math.floor(start.y));
    const fill   = colourBytes(state.foreground);
    if (target.every((value, index) => value === fill[index])) return;
    const stack = [[Math.floor(start.x), Math.floor(start.y)]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) continue;
      const index = (y * canvas.width + x) * 4;
      if (!target.every((value, offset) => pixels[index + offset] === value)) continue;
      pixels.set(fill, index);
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    context.putImageData(image, 0, 0);
  };

  const pickColour = (position) => {
    const data = display.getImageData(Math.floor(position.x), Math.floor(position.y), 1, 1).data;
    state.foreground = `#${[data[0], data[1], data[2]].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
    foreground.value = state.foreground;
    status.textContent = `Picked ${state.foreground.toUpperCase()}`;
  };

  const restorePreview = () => {
    if (!state.preview) return;
    context.putImageData(state.preview, 0, 0);
  };

  const pointerDown = (event) => {
    if (event.button !== 0) return;
    canvas.focus();
    const position = point(event);
    if (!state.layers[state.activeLayer].visible && state.tool !== "picker") {
      status.textContent = "Show the active layer before editing.";
      return;
    }
    if (state.tool === "text") {
      if (!textInput.value) { textInput.focus(); status.textContent = "Enter text before placing it."; return; }
      context.fillStyle = state.foreground;
      context.font = `${Number(textSize.value) || 24}px sans-serif`;
      context.textBaseline = "top";
      context.fillText(textInput.value, position.x, position.y);
      commit();
      return;
    }
    if (state.tool === "select") {
      const selected = state.selection;
      const inside = selected && position.x >= selected.x && position.x < selected.x + selected.w && position.y >= selected.y && position.y < selected.y + selected.h;
      state.drawing = { start: position, last: position, selection: true, original: inside ? { ...selected } : null,
        pixels: inside ? context.getImageData(selected.x, selected.y, selected.w, selected.h) : null,
        preview: inside ? context.getImageData(0, 0, canvas.width, canvas.height) : null };
      if (!inside) state.selection = null;
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (state.tool === "fill") {
      floodFill(position);
      commit();
      return;
    }
    if (state.tool === "picker") {
      pickColour(position);
      return;
    }
    state.drawing = { start: position, last: position };
    state.preview = ["line", "rectangle", "ellipse"].includes(state.tool) ? context.getImageData(0, 0, canvas.width, canvas.height) : null;
    canvas.setPointerCapture(event.pointerId);
    if (!state.preview) stroke(position, { x: position.x + 0.01, y: position.y + 0.01 });
  };

  const pointerMove = (event) => {
    if (!state.drawing) return;
    const position = point(event);
    if (state.drawing.selection) {
      const draw = state.drawing;
      if (draw.original) {
        context.putImageData(draw.preview, 0, 0);
        context.clearRect(draw.original.x, draw.original.y, draw.original.w, draw.original.h);
        const x = Math.max(0, Math.min(canvas.width - draw.original.w, draw.original.x + position.x - draw.start.x));
        const y = Math.max(0, Math.min(canvas.height - draw.original.h, draw.original.y + position.y - draw.start.y));
        context.putImageData(draw.pixels, x, y);
        state.selection = { x, y, w: draw.original.w, h: draw.original.h };
      } else {
        state.selection = selectionRect(draw.start, position);
      }
      draw.last = position;
      composite();
      return;
    }
    if (state.preview) {
      restorePreview();
      drawShape(state.drawing.start, position, event.shiftKey);
    } else stroke(state.drawing.last, position);
    state.drawing.last = position;
    composite();
  };

  const pointerUp = (event) => {
    if (!state.drawing) return;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    pointerMove(event);
    const movingSelection = state.drawing.selection && state.drawing.original;
    const selecting = state.drawing.selection;
    state.drawing = null;
    state.preview = null;
    if (!selecting || movingSelection) commit();
    else composite();
  };

  const resetCanvas = (canvasWidth = 1024, canvasHeight = 720) => {
    canvas.width  = canvasWidth;
    canvas.height = canvasHeight;
    state.layers = [makeLayer("Background", canvasWidth, canvasHeight)];
    state.activeLayer = 0;
    state.selection = null;
    context = state.layers[0].canvas.getContext("2d", { willReadFrequently: true });
    state.width   = canvasWidth;
    state.height  = canvasHeight;
    width.value   = String(canvasWidth);
    height.value  = String(canvasHeight);
    state.path    = null;
    state.name    = null;
    state.version = null;
    state.history = [];
    state.historyIndex = -1;
    state.savedHistoryIndex = 0;
    paint();
    state.savedHistoryIndex = state.historyIndex;
    state.dirty = false;
    updateChrome();
  };

  const resizeCanvas = () => {
    const canvasWidth  = Number(width.value);
    const canvasHeight = Number(height.value);
    if (!Number.isInteger(canvasWidth) || !Number.isInteger(canvasHeight) || canvasWidth < 1 || canvasHeight < 1 || canvasWidth > 4096 || canvasHeight > 4096) {
      status.textContent = "Canvas size must be between 1 and 4096 pixels.";
      return;
    }
    const copies = state.layers.map((layer) => layer.canvas);
    canvas.width  = canvasWidth;
    canvas.height = canvasHeight;
    state.layers = state.layers.map((layer, index) => {
      const resized = makeLayer(layer.name, canvasWidth, canvasHeight);
      resized.visible = layer.visible;
      resized.canvas.getContext("2d").drawImage(copies[index], 0, 0);
      return resized;
    });
    context = state.layers[state.activeLayer].canvas.getContext("2d", { willReadFrequently: true });
    state.selection = null;
    state.width = canvasWidth;
    state.height = canvasHeight;
    commit();
  };

  const loadImage = (documentImage) => {
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth > 4096 || image.naturalHeight > 4096) {
        status.textContent = "Images larger than 4096 pixels in either direction are not supported.";
        return;
      }
      canvas.width  = image.naturalWidth;
      canvas.height = image.naturalHeight;
      state.layers = [makeLayer("Background", canvas.width, canvas.height)];
      state.activeLayer = 0;
      state.selection = null;
      context = state.layers[0].canvas.getContext("2d", { willReadFrequently: true });
      context.drawImage(image, 0, 0);
      state.width   = canvas.width;
      state.height  = canvas.height;
      width.value   = String(canvas.width);
      height.value  = String(canvas.height);
      state.path    = documentImage.path;
      state.name    = documentImage.name;
      state.version = documentImage.version;
      state.history = [];
      state.historyIndex = -1;
      state.savedHistoryIndex = 0;
      commit();
      state.savedHistoryIndex = state.historyIndex;
      state.dirty = false;
      updateChrome();
    };
    image.onerror = () => { status.textContent = "The selected file could not be decoded as an image."; };
    image.src = `data:${documentImage.type};base64,${documentImage.contentBase64}`;
  };

  const openImage = async (path, selected) => {
    const result = await invokeAction({ action: node.onOpen, id: node.id }, { path, folder: state.folder });
    if (!result || result.state === "danger" || !result.image) return;
    tree.querySelectorAll("[aria-selected]").forEach((item) => item.setAttribute("aria-selected", "false"));
    selected?.setAttribute("aria-selected", "true");
    loadImage(result.image);
  };

  const browse = async (path, target) => {
    const result = await invokeAction({ action: node.onBrowse, id: node.id }, {
      path,
      ...(state.folder ? { folder: state.folder } : {}),
    });
    if (!result || result.state === "danger" || !Array.isArray(result.entries)) return;
    if (!state.folder && typeof result.folder === "string") state.folder = result.folder;
    folderLabel.textContent = state.folder ?? "Image files";
    folderLabel.title = state.folder ?? "";
    target.replaceChildren();
    for (const entry of result.entries) target.append(treeEntry(entry, target));
  };

  const treeEntry = (entry, target) => {
    const item = create("li", "kui-file-tree__item", { role: "none" });
    const itemButton = button("", "kui-file-tree__button");
    const marker = create("span", "kui-file-tree__marker", entry.directory ? "▸" : "");
    const label = create("span", "kui-file-tree__label", entry.name);
    itemButton.append(marker, label);
    itemButton.setAttribute("role", "treeitem");
    if (entry.directory) {
      const children = create("ul", "kui-file-tree__children", { role: "group", hidden: "" });
      itemButton.setAttribute("aria-expanded", "false");
      itemButton.addEventListener("click", async () => {
        const open = itemButton.getAttribute("aria-expanded") === "true";
        if (!open && !children.childElementCount) await browse(entry.path, children);
        itemButton.setAttribute("aria-expanded", String(!open));
        marker.textContent = open ? "▸" : "▾";
        children.hidden = open;
      });
      item.append(itemButton, children);
    } else {
      itemButton.setAttribute("aria-selected", "false");
      itemButton.addEventListener("click", () => {
        tree.querySelectorAll(".is-active").forEach((item) => item.classList.remove("is-active"));
        itemButton.classList.add("is-active");
        void openImage(entry.path, itemButton);
      });
      item.append(itemButton);
    }
    return item;
  };

  const chooseFolder = async () => {
    const result = await invokeAction({ action: node.onBrowseFolders, id: node.id }, { path: state.folder });
    if (!result || result.state === "danger" || !Array.isArray(result.entries)) return;
    const dialog = document.createElement("dialog");
    dialog.className = "kui-paint__folder-dialog";
    const heading = create("h2", "", "Choose image folder");
    const pathLabel = create("div", "kui-paint__folder-path", result.path);
    const list = create("ul", "kui-paint__folder-list");
    const close = button("Cancel", "kui-button kui-button--subtle", () => dialog.close());
    const loadFolder = async (listing) => {
      pathLabel.textContent = listing.path;
      list.replaceChildren();
      if (listing.parent) {
        const up = button("↑ Up", "kui-button kui-button--subtle kui-paint__folder-button", async () => {
          const parent = await invokeAction({ action: node.onBrowseFolders, id: node.id }, { path: listing.parent });
          if (parent?.entries) void loadFolder(parent);
        });
        list.append(create("li", "", up));
      }
      for (const entry of listing.entries) {
        const itemButton = button(entry.name, "kui-button kui-button--subtle kui-paint__folder-button", async () => {
          const next = await invokeAction({ action: node.onBrowseFolders, id: node.id }, { path: entry.path });
          if (next?.entries) void loadFolder(next);
        });
        list.append(create("li", "", itemButton));
      }
      const select = button("Use this folder", "kui-button kui-button--accent", () => {
        state.folder = listing.path;
        dialog.close();
        void browse("", tree);
      });
      select.disabled = listing.selectable === false;
      dialog.querySelector(".kui-paint__folder-actions").replaceChildren(close, select);
    };
    const actions = create("div", "kui-paint__folder-actions");
    dialog.append(heading, pathLabel, list, actions);
    document.body.append(dialog);
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    await loadFolder(result);
    dialog.showModal();
  };

  const saveImage = async () => {
    if (!state.path || !state.version) return;
    save.disabled = true;
    composite(false);
    const blob = await canvasBlob(canvas, saveType(state.name));
    composite();
    const result = await invokeAction({ action: node.onSave, id: node.id }, {
      path:          state.path,
      folder:        state.folder,
      version:       state.version,
      contentBase64: await base64(blob),
    });
    if (result?.version) {
      state.version = result.version;
      state.savedHistoryIndex = state.historyIndex;
      state.dirty = false;
      status.textContent = `${state.name} saved`;
    }
    updateChrome();
  };

  const exportImage = async () => {
    composite(false);
    const selected = state.selection;
    const output = document.createElement("canvas");
    output.width = selected?.w ?? canvas.width;
    output.height = selected?.h ?? canvas.height;
    output.getContext("2d").drawImage(canvas, selected?.x ?? 0, selected?.y ?? 0, output.width, output.height, 0, 0, output.width, output.height);
    composite();
    const blob = await canvasBlob(output, "image/png");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${(state.name ?? "image").replace(/\.[^.]+$/, "")}.png`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const toolbar = create("header", "kui-paint__toolbar");
  const files = create("div", "kui-paint__toolbar-group");
  files.append(chooseFolderButton, iconButton("New image", "file-plus", () => resetCanvas()), save, iconButton("Export PNG", "download", () => { void exportImage(); }), title);
  const history = create("div", "kui-paint__toolbar-group");
  history.append(
    undo,
    redo,
    iconButton("Clear canvas", "trash", () => { context.fillStyle = state.background; context.fillRect(0, 0, canvas.width, canvas.height); commit(); }),
    iconButton("Flip horizontally", "arrow-narrow-left", () => flipCanvas(true)),
    iconButton("Flip vertically", "arrow-up", () => flipCanvas(false)),
  );
  const dimensions = create("div", "kui-paint__toolbar-group kui-paint__dimensions");
  dimensions.append(create("label", "", "W", width.stepper), create("label", "", "H", height.stepper), iconButton("Resize canvas", "arrow-up-right", resizeCanvas));
  toolbar.append(files, history, dimensions);

  const toolRail = create("aside", "kui-paint__tools", { "aria-label": "Drawing tools" });
  const toolGrid = create("div", "kui-paint__tool-grid");
  for (const [name, label, icon] of tools) {
    const item = iconButton(label, icon, () => { state.tool = name; updateChrome(); });
    item.classList.add("kui-paint__tool");
    toolButtons.set(name, item);
    toolGrid.append(item);
  }
  const options = create("div", "kui-paint__options");
  options.append(create("label", "", "Size", size.stepper), create("label", "", "Ink", foreground), create("label", "", "Canvas", background), create("label", "", "Text", textInput), create("label", "", "Text size", textSize.stepper));
  const selectionActions = create("div", "kui-paint__layer-actions");
  const cutSelection = () => {
    if (!state.layers[state.activeLayer].visible) return;
    const selected = state.selection;
    if (!selected) return;
    state.clipboard = context.getImageData(selected.x, selected.y, selected.w, selected.h);
    context.clearRect(selected.x, selected.y, selected.w, selected.h);
    state.selection = null;
    commit();
  };
  const pasteSelection = () => {
    if (!state.clipboard || !state.layers[state.activeLayer].visible) return;
    context.putImageData(state.clipboard, 0, 0);
    state.selection = { x: 0, y: 0, w: Math.min(canvas.width, state.clipboard.width), h: Math.min(canvas.height, state.clipboard.height) };
    commit();
  };
  selectionActions.append(iconButton("Cut selection", "trash", cutSelection), iconButton("Paste selection", "clone", pasteSelection));
  const layerActions = create("div", "kui-paint__layer-actions");
  layerActions.append(iconButton("Add layer", "plus", () => {
    state.layers.push(makeLayer(`Layer ${state.nextLayer++}`, canvas.width, canvas.height));
    state.activeLayer = state.layers.length - 1;
    context = state.layers[state.activeLayer].canvas.getContext("2d", { willReadFrequently: true });
    state.selection = null;
    commit();
  }), iconButton("Move layer up", "arrow-up", () => moveLayer(1)), iconButton("Move layer down", "arrow-down", () => moveLayer(-1)), iconButton("Delete active layer", "trash", () => {
    if (state.layers.length <= 1) return;
    state.layers.splice(state.activeLayer, 1);
    state.activeLayer = Math.min(state.activeLayer, state.layers.length - 1);
    context = state.layers[state.activeLayer].canvas.getContext("2d", { willReadFrequently: true });
    state.selection = null;
    commit();
  }));
  const layers = create("section", "kui-paint__layers", create("h2", "", "Layers"), layerActions, layerList);
  toolRail.append(toolGrid, options, selectionActions, layers);

  const explorer = create("aside", "kui-file-explorer kui-paint__explorer");
  const explorerHead = create("header", "kui-file-explorer__header");
  explorerHead.append(create("h2", "kui-file-explorer__title", "Files"), folderLabel);
  explorer.append(explorerHead, tree);
  const canvasPane = create("main", "kui-paint__canvas-pane");
  canvasPane.append(viewport, status);
  const paintMain = create("div", "kui-paint__main");
  paintMain.append(toolRail, canvasPane);
  const workspace = renderSplitView({
    direction: "horizontal",
    panes: [
      { label: "Image files", size: state.splitSizes?.[0] ?? 28, content: explorer },
      { label: "Paint editor", size: state.splitSizes?.[1] ?? 72, content: paintMain },
    ],
  }, {
    renderPane: (content) => content,
    stackAt:    580,
    onResize:   (sizes) => { state.splitSizes = sizes; },
  });
  workspace.classList.add("kui-paint__workspace");
  editor.append(toolbar, workspace);

  size.addEventListener("input", () => {
    const value = Number(size.value);
    if (Number.isInteger(value) && value >= 1 && value <= 64) state.size = value;
  });
  size.addEventListener("change", () => { size.value = String(state.size); });
  foreground.addEventListener("input", () => { state.foreground = foreground.value; });
  background.addEventListener("input", () => { state.background = background.value; });
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);
  const keydown = (event) => {
    if (event.key === "Shift" && state.drawing && state.preview) {
      restorePreview();
      drawShape(state.drawing.start, state.drawing.last, true);
      composite();
    }
    if (!event.ctrlKey && !event.metaKey) return;
    if (event.target.matches("input, textarea")) return;
    if (event.key.toLowerCase() === "z") { event.preventDefault(); restoreHistory(event.shiftKey ? 1 : -1); }
    if (event.key.toLowerCase() === "y") { event.preventDefault(); restoreHistory(1); }
    if (event.key.toLowerCase() === "s") { event.preventDefault(); void saveImage(); }
    if (event.key.toLowerCase() === "x" && state.selection) { event.preventDefault(); cutSelection(); }
    if (event.key.toLowerCase() === "v" && state.clipboard) { event.preventDefault(); pasteSelection(); }
  };
  editor.addEventListener("keydown", keydown);
  editor.addEventListener("keyup", (event) => {
    if (event.key === "Shift" && state.drawing && state.preview) {
      restorePreview();
      drawShape(state.drawing.start, state.drawing.last, false);
      composite();
    }
  });
  if (!state.history.length) paint();
  else restoreHistory(0);
  updateChrome();
  void browse("", tree);
  registerCleanup(() => {
    state.drawing = null;
    splitObservers.forEach((observer) => observer.disconnect());
    editor.replaceChildren();
  });
  return editor;

  function moveLayer(offset) {
    const target = state.activeLayer + offset;
    if (target < 0 || target >= state.layers.length) return;
    [state.layers[state.activeLayer], state.layers[target]] = [state.layers[target], state.layers[state.activeLayer]];
    state.activeLayer = target;
    commit();
  }

  function flipCanvas(horizontal) {
    const copy = document.createElement("canvas");
    copy.width  = canvas.width;
    copy.height = canvas.height;
    copy.getContext("2d").drawImage(state.layers[state.activeLayer].canvas, 0, 0);
    context.save();
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.translate(horizontal ? canvas.width : 0, horizontal ? 0 : canvas.height);
    context.scale(horizontal ? -1 : 1, horizontal ? 1 : -1);
    context.drawImage(copy, 0, 0);
    context.restore();
    commit();
  }
}

function newState() {
  return {
    background:         "#ffffff",
    activeLayer:        0,
    clipboard:          null,
    dirty:              false,
    drawing:            null,
    folder:             null,
    foreground:         "#00e5a8",
    height:             720,
    history:            [],
    historyIndex:       -1,
    name:               null,
    layers:             null,
    nextLayer:          1,
    path:               null,
    preview:            null,
    savedHistoryIndex:  0,
    selection:          null,
    size:               4,
    splitSizes:         null,
    tool:               "pencil",
    version:            null,
    width:              1024,
  };
}

function makeLayer(name, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { name, canvas, visible: true };
}

function selectionRect(start, end) {
  return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
    w: Math.abs(end.x - start.x) + 1, h: Math.abs(end.y - start.y) + 1 };
}

function create(tag, className, ...children) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (children.length && typeof children[0] === "object" && !(children[0] instanceof Node)) {
    for (const [name, value] of Object.entries(children.shift())) item.setAttribute(name, value);
  }
  for (const child of children.flat()) item.append(child instanceof Node ? child : document.createTextNode(child));
  return item;
}

function button(label, className, listener) {
  const item = create("button", className, label);
  item.type = "button";
  if (listener) item.addEventListener("click", listener);
  return item;
}

function iconButton(label, icon, listener) {
  const item = button("", "kui-icon-button", listener);
  const image = document.createElement("img");
  image.className = "kui-icon";
  image.src = `/assets/icons/${icon}-svgrepo-com.svg`;
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  item.setAttribute("aria-label", label);
  item.title = label;
  item.append(image);
  return item;
}

function colourInput(value, label) {
  const item = document.createElement("input");
  item.type  = "color";
  item.value = value;
  item.setAttribute("aria-label", label);
  return item;
}

function numberStepper(value, label, max = 4096) {
  const stepper = create("div", "kui-number-stepper");
  const item = document.createElement("input");
  item.type  = "number";
  item.min   = "1";
  item.max   = String(max);
  item.value = String(value);
  item.setAttribute("aria-label", label);
  const decrease = iconButton(`Decrease ${label}`, "minus", () => adjust(-1));
  const increase = iconButton(`Increase ${label}`, "plus", () => adjust(1));
  decrease.className = "kui-number-stepper__button";
  increase.className = "kui-number-stepper__button";
  stepper.append(decrease, item, increase);
  item.stepper = stepper;
  return item;

  function adjust(amount) {
    const next = Math.min(Number(item.max), Math.max(Number(item.min), Number(item.value || 0) + amount));
    item.value = String(next);
    item.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

function colourAt(pixels, width, x, y) {
  const index = (y * width + x) * 4;
  return [pixels[index], pixels[index + 1], pixels[index + 2], pixels[index + 3]];
}

function colourBytes(value) {
  return [Number.parseInt(value.slice(1, 3), 16), Number.parseInt(value.slice(3, 5), 16), Number.parseInt(value.slice(5, 7), 16), 255];
}

function canvasBlob(canvas, type) {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not encode image.")), type));
}

function saveType(name) {
  const extension = name?.split(".").pop()?.toLowerCase();
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "webp") return "image/webp";
  return "image/png";
}

function base64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
