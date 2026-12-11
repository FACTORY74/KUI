import { createWorkspaceRenderers } from "./workspace-renderers.js";
import { validateDefinition as validateSchema } from "./schema.js";
import { createDialog } from "./controls/dialog.js";
import { controlRegistry } from "./control-registry.js";
import { createControlRegistry } from "./controls/descriptor.js";
import { toneKinds } from "./control-constants.js";
import { element } from "./controls/dom.js";
import { renderShell } from "./shell.js";
import { createControlValues } from "./control-values.js";

export const validateDefinition = validateSchema;

const activeRoots = new WeakMap();

export function createKuiWorkspace({ actions = {}, model = {}, pages, root, workspace = {}, customControls = {} }) {
  if (!(root instanceof HTMLElement)) {
    throw new TypeError("KUI requires an HTMLElement root.");
  }
  if (activeRoots.has(root)) throw new Error("KUI root already has an active workspace.");

  if (!Array.isArray(pages) || pages.length === 0) {
    throw new TypeError("KUI requires at least one page definition.");
  }

  if (!actions || typeof actions !== "object" || Array.isArray(actions) ||
      Object.values(actions).some((handler) => typeof handler !== "function")) {
    throw new TypeError("KUI actions must be a map of functions.");
  }
  if (!model || typeof model !== "object" || Array.isArray(model) ||
      (model.resources !== undefined && (!model.resources || typeof model.resources !== "object" || Array.isArray(model.resources)))) {
    throw new TypeError("KUI model and resources must be objects.");
  }
  for (const name of ["onNavigate", "onValueChange", "onRender"]) {
    if (workspace[name] !== undefined && typeof workspace[name] !== "function") {
      throw new TypeError(`KUI workspace.${name} must be a function.`);
    }
  }
  if (!customControls || typeof customControls !== "object" || Array.isArray(customControls)) {
    throw new TypeError("KUI custom controls must be an object.");
  }
  for (const [type, descriptor] of Object.entries(customControls)) {
    if (!/^[a-z][A-Za-z0-9]*$/.test(type) || controlRegistry[type] || !descriptor ||
        typeof descriptor.render !== "function" || !Array.isArray(descriptor.properties) ||
        descriptor.properties.some((property) => typeof property !== "string" || !property)) {
      throw new TypeError(`Invalid custom KUI control: ${type}`);
    }
  }
  const registry = createControlRegistry({ ...controlRegistry, ...customControls });
  const pageById = new Map();
  for (const page of pages) {
    if (!page || page.type !== "page" || typeof page.id !== "string" || !page.id.trim()) {
      throw new TypeError("Every KUI page requires type page and a non-empty id.");
    }
    if (pageById.has(page.id)) throw new Error(`Duplicate KUI page id: ${page.id}`);
    pageById.set(page.id, page);
  }
  const controlValues = new Map();
  const liveControls = createControlValues();
  const cleanups = new Set();
  const leaveGuards = new Set();
  const timers = new Set();
  let destroyed = false;
  let replacing = false;
  let rendering = false;
  const dialogs = createDialog({ element, statusKinds: toneKinds });
  const iconBaseUrl = workspace.iconBaseUrl ?? "assets/icons";
  const actionNames = new Set(Object.keys(actions));
  const resourceNames = new Set(Object.keys(model.resources ?? {}));
  const invalidPages = pages.flatMap((page) =>
    validateSchema(page, actionNames, resourceNames, model.resources ?? {}, resolveValue, registry).map((message) => `${page.id}: ${message}`)
  );

  if (invalidPages.length > 0) {
    throw new Error(`Invalid KUI definition:\n${invalidPages.join("\n")}`);
  }

  let currentPageId = workspace.initialPage ?? pages[0].id;

  if (!pageById.has(currentPageId)) {
    throw new Error(`Unknown initial KUI page: ${currentPageId}`);
  }

  const { ui, splitObservers, resetTableState, clearTableStates } = createWorkspaceRenderers({
    model, iconBaseUrl, getValue, setValue, invokeAction, notifyValueChange, resolveValue,
    navigate, renderNode, registerCleanup, registerLeaveGuard, registerValue: liveControls.register,
    confirmAction: dialogs.confirmAction, showToast, getPageId: () => currentPageId
  });

  const shell = element("div", "kui-shell");
  const toastRegion = element("div", "kui-toast-region");
  toastRegion.setAttribute("aria-live", "polite");
  toastRegion.setAttribute("aria-atomic", "true");

  const rootOwner = {};
  activeRoots.set(root, rootOwner);
  root.replaceChildren(shell, toastRegion);

  function renderWorkspace() {
    assertActive();
    if (rendering) throw new Error("KUI workspace cannot render recursively.");
    const page = pageById.get(currentPageId);
    validatePage(page);
    rendering = true;
    replacing = true;
    try {
      cleanupRender();
      liveControls.clear();
      shell.replaceChildren(...renderShell({ currentPageId, navigate, page, pages, renderNode, workspace }));
      replacing = false;
      workspace.onRender?.({ pageId: currentPageId });
    } catch (error) {
      replacing = true;
      cleanupRender();
      shell.replaceChildren();
      throw error;
    } finally {
      replacing = false;
      rendering = false;
    }
  }

  function validatePage(page) {
    const errors = validateSchema(page, actionNames, new Set(Object.keys(model.resources ?? {})), model.resources ?? {}, resolveValue, registry);
    if (errors.length) throw new Error(`Invalid KUI definition:\n${errors.join("\n")}`);
  }

  function renderNode(node) {
    const descriptor = registry[node.type];
    return descriptor ? descriptor.render(node, ui) : element("div", "kui-error", `Unsupported KUI node: ${node.type}`);
  }

  async function invokeAction(node, extra = {}) {
    const pageId = currentPageId;
    const handler = Object.prototype.hasOwnProperty.call(actions, node.action) ? actions[node.action] : undefined;

    if (!handler) {
      return actionFailure(`No host action is registered for “${node.action}”.`);
    }

    if (node.valueRefs) {
      try {
        const snapshot = liveControls.capture(node.valueRefs);
        if (snapshot.invalid !== undefined) return actionFailure(`Check ${snapshot.invalid} before continuing.`);
        extra = { ...extra, controlValues: snapshot.values };
      } catch (error) {
        return actionFailure(error instanceof Error ? error.message : "Could not read control values.");
      }
    }
    if (node.confirm && !await dialogs.confirmAction(node)) {
      return;
    }
    if (destroyed) return;

    try {
      const result = await handler({ ...node.payload, ...extra, action: node.action, model, pageId, controlId: node.id });
      if (result !== undefined && result !== null) {
        if (typeof result !== "object" || Array.isArray(result) ||
            (result.message !== undefined && typeof result.message !== "string") ||
            (result.state !== undefined && !toneKinds.has(result.state)) ||
            (["danger", "warning"].includes(result.state) && !result.message)) {
          throw new TypeError(`Action ${node.action} returned an invalid result.`);
        }
        if (!destroyed && result.message) showToast(result.message, result.state ?? "success");
      }
      return result;
    } catch (error) {
      return actionFailure(error instanceof Error ? error.message : "Action failed.");
    }
  }

  function actionFailure(message) {
    if (!message) message = "Action failed.";
    if (!destroyed) showToast(message, "danger");
    return { state: "danger", message };
  }

  async function notifyValueChange(node, value) {
    if (node.onChange) return invokeAction({ action: node.onChange, id: node.id ?? node.name, valueRefs: node.valueRefs }, { value });
  }

  function navigate(pageId) {
    assertActive();
    if (rendering) throw new Error("KUI workspace cannot navigate while rendering.");
    if (!pageById.has(pageId)) throw new Error(`Unknown KUI page: ${pageId}`);
    validatePage(pageById.get(pageId));
    currentPageId = pageId;
    workspace.onNavigate?.(pageId);
    renderWorkspace();
  }

  function showToast(message, tone) {
    assertActive();
    if (typeof message !== "string" || !message) throw new TypeError("KUI toast requires a message.");
    if (tone !== undefined && !toneKinds.has(tone)) throw new TypeError("KUI toast tone is not supported.");
    const toast = element("div", `kui-toast kui-toast--${tone ?? "info"}`, message);
    toastRegion.append(toast);
    let timer;
    const expire = () => {
      timers.delete(timer);
      if (root.closest("[hidden]")) {
        timer = window.setTimeout(expire, 4200);
        timers.add(timer);
      } else {
        toast.remove();
      }
    };
    timer = window.setTimeout(expire, 4200);
    timers.add(timer);
  }

  function assertActive() {
    if (destroyed) throw new Error("KUI workspace has been destroyed.");
  }

  function getValue(node, fallback) {
    const values = controlValues.get(currentPageId);
    return values?.has(node) ? values.get(node) : fallback;
  }

  function setValue(node, value) {
    if (destroyed || replacing) return;
    let values = controlValues.get(currentPageId);
    if (!values) { values = new WeakMap(); controlValues.set(currentPageId, values); }
    values.set(node, value);
    workspace.onValueChange?.({ node, value, pageId: currentPageId });
  }

  function registerCleanup(cleanup) {
    cleanups.add(cleanup);
  }

  function registerLeaveGuard(guard) {
    leaveGuards.add(guard);
    registerCleanup(() => leaveGuards.delete(guard));
  }

  async function confirmLeave({ prompt = true } = {}) {
    assertActive();
    let unsaved = false;
    for (const guard of leaveGuards) {
      if (await guard()) unsaved = true;
    }
    if (!unsaved) return true;
    if (!prompt) return false;
    return dialogs.confirmAction({ confirm: {
      title: "Discard unsaved changes?",
      message: "The current application has unsaved changes.",
      confirmLabel: "Discard", tone: "warning"
    } });
  }

  function cleanupRender() {
    dialogs.closeAll();
    for (const observer of splitObservers) observer.disconnect();
    splitObservers.clear();
    const errors = [];
    for (const cleanup of cleanups) {
      try { cleanup(); } catch (error) { errors.push(error); }
    }
    cleanups.clear();
    if (errors.length) throw new AggregateError(errors, "KUI control cleanup failed.");
  }

  function resetState(pageId = currentPageId) {
    assertActive();
    if (rendering) throw new Error("KUI workspace cannot reset state while rendering.");
    if (!pageById.has(pageId)) throw new Error(`Unknown KUI page: ${pageId}`);
    if (pageId === currentPageId) validatePage(pageById.get(pageId));
    controlValues.delete(pageId);
    resetTableState(pageId);
    if (pageId === currentPageId) renderWorkspace();
  }

  function destroy() {
    if (destroyed) return;
    if (rendering) throw new Error("KUI workspace cannot be destroyed while rendering.");
    destroyed = true;
    try { cleanupRender(); }
    finally {
      for (const timer of timers) window.clearTimeout(timer);
      timers.clear();
      controlValues.clear();
      clearTableStates();
      if (activeRoots.get(root) === rootOwner) activeRoots.delete(root);
      shell.remove();
      toastRegion.remove();
    }
  }

  function resolveValue(value) {
    if (typeof value !== "string" || !value.startsWith("$")) {
      return value;
    }

    return value
      .slice(1)
      .split(".")
      .reduce((current, key) => current?.[key], model);
  }

  try { renderWorkspace(); }
  catch (error) { destroy(); throw error; }
  return { navigate, refresh: renderWorkspace, resetState, showToast, confirmLeave, destroy };
}

