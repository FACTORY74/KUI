import { validateDefinition as validateSchema } from "./schema.js";
import { renderBarChart, renderDonutChart, renderPieChart, renderStackedBarChart } from "./controls/charts.js";
import { renderLineChart } from "./controls/line-chart.js";
import { renderMonthCalendar } from "./controls/calendar.js";
import { createSplitViewRenderer } from "./controls/split-view.js";
import { createFileExplorerRenderer } from "./controls/file-explorer.js";
import { createDialog } from "./controls/dialog.js";
import { controlRegistry } from "./control-registry.js";
import { toneKinds } from "./control-constants.js";
import { element } from "./controls/dom.js";
import { renderShell } from "./shell.js";
import { createActionRenderers } from "./controls/actions.js";
import { createDataRenderers } from "./controls/data.js";
import { createFormRenderers } from "./controls/form.js";
import { createLayoutRenderers } from "./controls/layout.js";
import { createInputRenderers } from "./controls/inputs.js";
import { createNavigationRenderers } from "./controls/navigation.js";
import { renderLoadingState } from "./controls/loading.js";
import { renderWikiContent } from "./controls/wiki-content.js";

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
  if (!customControls || typeof customControls !== "object" || Array.isArray(customControls)) {
    throw new TypeError("KUI customControls must be a map of control definitions.");
  }
  for (const [name, definition] of Object.entries(customControls)) {
    if (!name || !definition || typeof definition.validate !== "function" || typeof definition.mount !== "function") {
      throw new TypeError(`Custom control ${name} requires validate and mount functions.`);
    }
  }
  const pageById = new Map();
  for (const page of pages) {
    if (!page || page.type !== "page" || typeof page.id !== "string" || !page.id.trim()) {
      throw new TypeError("Every KUI page requires type page and a non-empty id.");
    }
    if (pageById.has(page.id)) throw new Error(`Duplicate KUI page id: ${page.id}`);
    pageById.set(page.id, page);
  }
  const controlValues = new Map();
  const cleanups = new Set();
  const timers = new Set();
  let pendingMounts = [];
  let destroyed = false;
  let replacing = false;
  let rendering = false;
  const splitObservers = new Set();
  const renderSplitView = createSplitViewRenderer({ renderNode, splitObservers, element, clamp });
  const renderFileExplorer = createFileExplorerRenderer({ element, invokeAction });
  const dialogs = createDialog({ element, statusKinds: toneKinds });
  const iconBaseUrl = workspace.iconBaseUrl ?? "assets/icons";
  const actionNames = new Set(Object.keys(actions));
  const resourceNames = new Set(Object.keys(model.resources ?? {}));
  const invalidPages = pages.flatMap((page) =>
    validateSchema(page, actionNames, resourceNames, customControls, model.resources ?? {}).map((message) => `${page.id}: ${message}`)
  );

  if (invalidPages.length > 0) {
    throw new Error(`Invalid KUI definition:\n${invalidPages.join("\n")}`);
  }

  let currentPageId = workspace.initialPage ?? pages[0].id;

  if (!pageById.has(currentPageId)) {
    throw new Error(`Unknown initial KUI page: ${currentPageId}`);
  }

  const { renderButton, renderIconButton, renderNumberStepper } = createActionRenderers({
    getValue, setValue, element, iconBaseUrl, iconUrl, invokeAction, notifyValueChange, resolveValue
  });
  const inputRenderers = createInputRenderers({ getValue, setValue, invokeAction, notifyValueChange, resolveValue });
  const { renderForm, renderField } = createFormRenderers({
    element, inputRenderers, invokeAction, notifyValueChange, renderNumberStepper, resolveValue
  });
  const { renderMetric, renderProgress, renderNotice, renderTag, renderTable, resetTableState, clearTableStates } = createDataRenderers({
    element, model, resolveValue, getPageId: () => currentPageId
  });
  const { renderContainer, renderPanel, renderSignaturePanel, renderCommandBar, renderControlRow, renderFieldRow } = createLayoutRenderers({
    element, iconBaseUrl, iconUrl, renderButton, renderField, renderIconButton, renderNode
  });
  const navigationRenderers = createNavigationRenderers({ invokeAction, navigate, renderNode, registerCleanup });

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
      pendingMounts = [];
      shell.replaceChildren(...renderShell({ currentPageId, navigate, page, pages, renderNode, workspace }));
      replacing = false;
      for (const mount of pendingMounts) mount();
      pendingMounts = [];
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
    const errors = validateSchema(page, actionNames, new Set(Object.keys(model.resources ?? {})), customControls, model.resources ?? {});
    if (errors.length) throw new Error(`Invalid KUI definition:\n${errors.join("\n")}`);
  }

  const ui = {
    ...inputRenderers,
    ...navigationRenderers,
    renderBarChart,
    renderButton,
    renderCommandBar,
    renderContainer,
    renderControlRow,
    renderCustom,
    renderDonutChart,
    renderFieldRow,
    renderFileExplorer,
    renderForm,
    renderIconButton,
    renderLineChart,
    renderLoadingState,
    renderMetric,
    renderMonthCalendar: (node) => renderMonthCalendar(node, (date) => {
      if (node.onSelect) invokeAction({ action: node.onSelect }, { date });
    }),
    renderNotice,
    renderNumberStepper,
    renderPanel,
    renderPieChart,
    renderProgress,
    renderSignaturePanel,
    renderSplitView,
    renderStackedBarChart,
    renderTable,
    renderTag,
    renderWikiContent
  };

  function renderNode(node) {
    const descriptor = controlRegistry[node.type];
    return descriptor ? descriptor.render(node, ui) : element("div", "kui-error", `Unsupported KUI node: ${node.type}`);
  }

  function renderCustom(node) {
    const host = element("div", "kui-custom-control");
    const shadow = host.attachShadow({ mode: "open" });
    const definition = customControls[node.control];
    const pageId = currentPageId;
    pendingMounts.push(() => {
      let active = true;
      const cleanup = definition.mount({
        root: shadow, props: node.props, model, pageId,
        invokeAction: (action, payload = {}) => {
          if (!active || destroyed) throw new Error(`Custom control ${node.control} is no longer mounted.`);
          if (typeof action !== "string" || !action || !payload || typeof payload !== "object" || Array.isArray(payload) ||
              ["action", "model", "pageId"].some((key) => Object.prototype.hasOwnProperty.call(payload, key))) {
            throw new TypeError("Custom control actions require a name and a payload without reserved properties.");
          }
          return invokeAction({ action }, payload);
        }
      });
      if (cleanup !== undefined && typeof cleanup !== "function") {
        throw new TypeError(`Custom control ${node.control} mount() must return a cleanup function or undefined.`);
      }
      registerCleanup(() => { active = false; if (cleanup) cleanup(); });
    });
    return host;
  }

  async function invokeAction(node, extra = {}) {
    const pageId = currentPageId;
    const handler = Object.prototype.hasOwnProperty.call(actions, node.action) ? actions[node.action] : undefined;

    if (!handler) {
      return actionFailure(`No host action is registered for “${node.action}”.`);
    }

    if (node.confirm && !await dialogs.confirmAction(node)) {
      return;
    }
    if (destroyed) return;

    try {
      const result = await handler({ ...extra, action: node.action, model, pageId });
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
    if (node.onChange) return invokeAction({ action: node.onChange }, { value });
  }

  function navigate(pageId) {
    assertActive();
    if (rendering) throw new Error("KUI workspace cannot navigate while rendering.");
    if (!pageById.has(pageId)) throw new Error(`Unknown KUI page: ${pageId}`);
    validatePage(pageById.get(pageId));
    currentPageId = pageId;
    renderWorkspace();
  }

  function showToast(message, tone) {
    assertActive();
    if (typeof message !== "string" || !message) throw new TypeError("KUI toast requires a message.");
    if (tone !== undefined && !toneKinds.has(tone)) throw new TypeError("KUI toast tone is not supported.");
    const toast = element("div", `kui-toast kui-toast--${tone ?? "info"}`, message);
    toastRegion.append(toast);
    const timer = window.setTimeout(() => { timers.delete(timer); toast.remove(); }, 4200);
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
  }

  function registerCleanup(cleanup) {
    cleanups.add(cleanup);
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
    pendingMounts = [];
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
  return { navigate, refresh: renderWorkspace, resetState, showToast, destroy };
}

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum);
}

function iconUrl(iconName, baseUrl) {
  const suffix = "-svgrepo-com.svg";
  const name = String(iconName ?? "").replace(suffix, "");

  if (!/^[a-z0-9-]+$/.test(name)) {
    throw new Error(`Invalid KUI icon name: ${iconName}`);
  }

  return `${baseUrl.replace(/\/$/, "")}/${name}${suffix}`;
}

