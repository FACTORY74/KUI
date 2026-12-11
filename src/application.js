import { request, jsonValue } from "./application-api.js";
import { applyModelPatch } from "./application-state.js";
import { createKuiWorkspace } from "./kui.js";
import { DASHBOARD_ID, dashboardDefinition, saveSettings } from "./dashboard.js";

const root = document.querySelector("#kui-root");
const appPicker = document.querySelector("#kui-app-picker");
const appSelect = document.querySelector("#kui-app-select");
const status = document.querySelector("#kui-app-status");
const versionLabel = document.querySelector("#kui-version");
const workspaces = new Map();
let workspace;
let currentAppId;
let currentModel;
let definitionKey;
let modelKey;
let revision = 0;
let loading = 0;
let synchronizing = false;
let leaving = false;
let switching = false;
let declinedAutomaticTarget;
let declinedDefinitionKey;
const appRevisions = new Map();

if (versionLabel) {
  request("/api/system/status").then((system) => {
    if (typeof system.version !== "string" || !system.version) throw new Error("KUI version is unavailable.");
    versionLabel.textContent = system.version;
  }).catch((error) => {
    versionLabel.textContent = "Version unavailable";
    versionLabel.title = error.message;
  });
}

async function mayLeave(appId, automatic) {
  if (!workspace || currentAppId === appId) return true;
  if (leaving) return false;
  leaving = true;
  try {
    const accepted = await workspace.confirmLeave({ prompt: !(automatic && declinedAutomaticTarget === appId) });
    declinedAutomaticTarget = !accepted && automatic ? appId : undefined;
    return accepted;
  } finally {
    leaving = false;
  }
}

function updateModel(model, next) {
  for (const key of Object.keys(model)) delete model[key];
  Object.assign(model, next);
}

function definitionOf(app) {
  return JSON.stringify([app.name, app.pages, app.actions, app.callbackUrl, app.uiExtension]);
}

async function loadUiExtension(extension) {
  if (!extension) return { controls: {} };
  const module = await import(extension.module);
  if (!module.controls || typeof module.controls !== "object" || Array.isArray(module.controls)) {
    throw new Error("Application UI extension must export a controls object.");
  }
  for (const [type, definition] of Object.entries(extension.controls)) {
    const properties = module.controls[type]?.properties;
    if (!Array.isArray(properties) || JSON.stringify(properties) !== JSON.stringify(definition.properties)) {
      throw new Error(`Application UI extension contract mismatch for ${type}.`);
    }
  }
  if (module.stylesheet) {
    const id = `kui-extension-style-${encodeURIComponent(module.stylesheet)}`;
    if (!document.getElementById(id)) {
      const link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      link.href = module.stylesheet;
      document.head.append(link);
    }
  }
  return module;
}

async function loadApp(appId, knownRevision) {
  if (appId === DASHBOARD_ID) return dashboardDefinition(await request("/api/system/status"));
  const headers = knownRevision === undefined ? undefined : { "If-None-Match": `"${knownRevision}"` };
  return request(`/api/apps/${encodeURIComponent(appId)}`, headers ? { headers } : undefined);
}

async function openApp(appId, suppliedApp, serverRevision = appRevisions.get(appId)) {
  const load = ++loading;
  status.textContent = "Loading application…";
  const app = suppliedApp ?? await loadApp(appId);
  if (load !== loading) return;
  const nextDefinition = definitionOf(app);
  const entry = workspaces.get(appId);
  if (entry && entry.definitionKey !== nextDefinition && entry.workspace !== workspace) {
    if (!await entry.workspace.confirmLeave()) {
      declinedDefinitionKey = nextDefinition;
      activateApp(appId, entry);
      status.textContent = "The application changed; unsaved changes remain open.";
      return true;
    }
    if (load !== loading) return false;
  }
  if (entry && entry.definitionKey === nextDefinition) {
    entry.serverRevision = serverRevision;
    activateApp(appId, entry);
    return true;
  }

  const model = app.model;
  const extension = await loadUiExtension(app.uiExtension);
  let nextWorkspace;
  const appRoot = document.createElement("div");
  appRoot.className = "kui-app-workspace";
  if (typeof extension.workspaceClass === "string") appRoot.classList.add(extension.workspaceClass);
  const initialPage = app.pages.some((page) => page.id === new URL(location.href).searchParams.get("page"))
    ? new URL(location.href).searchParams.get("page") : app.pages[0].id;
  const nextEntry = {
    root: appRoot, model, definitionKey: nextDefinition, modelKey: JSON.stringify(model),
    pageId: initialPage, serverRevision
  };
  const actions = appId === DASHBOARD_ID ? { "kui.saveSettings": saveSettings } :
    Object.fromEntries(app.actions.map((action) => [action, async (context) => {
    const { model: unusedModel, ...details } = context;
    if (!details.controlId) throw new Error(`Action ${action} has no control ID.`);
    const event = await jsonValue(details);
    const result = await request(`/api/apps/${encodeURIComponent(appId)}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event)
    });
    if (result.model !== undefined || result.modelPatch !== undefined) {
      if (result.model !== undefined && result.modelPatch !== undefined) {
        throw new Error("Application returned both model and modelPatch.");
      }
      const nextModel = result.model ?? applyModelPatch(model, result.modelPatch);
      if (!nextModel || typeof nextModel !== "object" || Array.isArray(nextModel)) {
        throw new Error("Application returned an invalid model.");
      }
      if (workspaces.get(appId) === nextEntry) {
        const resultKey = JSON.stringify(nextModel);
        if (nextEntry.modelKey !== resultKey) {
          revision++;
          updateModel(model, nextModel);
          nextEntry.modelKey = resultKey;
          if (Number.isInteger(result.revision)) nextEntry.serverRevision = result.revision;
          if (workspace === nextWorkspace) {
            modelKey = resultKey;
            nextWorkspace.refresh();
          } else {
            nextEntry.needsRefresh = true;
          }
        }
      }
    }
    const { model: unusedResultModel, modelPatch: unusedModelPatch, revision: unusedRevision, ...feedback } = result;
    return feedback;
    }]));
  nextWorkspace = createKuiWorkspace({
    root: appRoot, pages: app.pages, model, actions, customControls: extension.controls,
    workspace: {
      product: app.name,
      schemaVersion: app.schemaVersion,
      iconBaseUrl: "/assets/icons",
      initialPage,
      onNavigate: (pageId) => {
        nextEntry.pageId = pageId;
        if (workspace === nextWorkspace) {
          const url = new URL(location.href);
          url.searchParams.set("page", pageId);
          history.replaceState(null, "", url);
        }
      }
    }
  });
  nextEntry.workspace = nextWorkspace;
  if (entry) {
    entry.workspace.destroy();
    entry.root.remove();
  }
  workspaces.set(appId, nextEntry);
  activateApp(appId, nextEntry);
  return true;
}

function activateApp(appId, entry) {
  const previous = workspaces.get(currentAppId);
  if (previous && previous !== entry && previous.root.isConnected) {
    previous.scrollPositions = [previous.root, ...previous.root.querySelectorAll("*")]
      .filter((element) => element.scrollTop || element.scrollLeft)
      .map((element) => [element, element.scrollLeft, element.scrollTop]);
    previous.windowScroll = [window.scrollX, window.scrollY];
    // Page IDs are shared across applications; only the visible page owns its ID.
    const page = previous.root.querySelector(".kui-page");
    if (page) {
      previous.pageElementId = page.id;
      page.removeAttribute("id");
    }
    previous.root.hidden = true;
  }
  if (!entry.root.isConnected) root.append(entry.root);
  entry.root.hidden = false;
  const page = entry.root.querySelector(".kui-page");
  if (page && entry.pageElementId) page.id = entry.pageElementId;
  root.classList.toggle("kui-dashboard", appId === DASHBOARD_ID);
  workspace = entry.workspace;
  currentAppId = appId;
  currentModel = entry.model;
  definitionKey = entry.definitionKey;
  modelKey = entry.modelKey;
  if (entry.needsRefresh) {
    entry.needsRefresh = false;
    workspace.refresh();
  }
  const restoreScroll = () => {
    if (workspace !== entry.workspace) return;
    for (const [element, left, top] of entry.scrollPositions ?? []) {
      element.scrollLeft = left;
      element.scrollTop = top;
    }
    if (entry.windowScroll) window.scrollTo(...entry.windowScroll);
  };
  restoreScroll();
  requestAnimationFrame(restoreScroll);
  revision++;
  status.textContent = "";
  const url = new URL(location.href);
  url.searchParams.set("app", appId);
  url.searchParams.set("page", entry.pageId);
  history.replaceState(null, "", url);
}

async function synchronize() {
  if (synchronizing || leaving || switching) return;
  synchronizing = true;
  try {
    const { apps: registered } = await request("/api/apps");
    for (const app of registered) appRevisions.set(app.appId, app.revision);
    if (leaving || switching) return;
    const apps = [{ appId: DASHBOARD_ID, name: "KUI" }, ...registered];
    const requested = appSelect.value || new URL(location.href).searchParams.get("app");
    const selected = apps.some((app) => app.appId === requested) ? requested : (registered[0]?.appId ?? DASHBOARD_ID);
    if (JSON.stringify(apps.map((app) => [app.appId, app.name])) !==
        JSON.stringify([...appSelect.options].map((option) => [option.value, option.textContent]))) {
      appSelect.replaceChildren(...apps.map((app) => {
        const option = document.createElement("option");
        option.value = app.appId;
        option.textContent = app.name;
        return option;
      }));
    }
    appSelect.value = selected;
    appPicker.hidden = false;
    if (!await mayLeave(selected, true)) {
      appSelect.value = currentAppId;
      if (!apps.some((app) => app.appId === currentAppId)) {
        status.textContent = "The application is unavailable; unsaved changes remain open.";
      }
      return;
    }
    if (switching) return;
    const version = revision;
    const selectedRevision = selected === DASHBOARD_ID ? undefined : appRevisions.get(selected);
    const currentEntry = workspaces.get(selected);
    if (selected !== DASHBOARD_ID && currentAppId === selected && currentEntry && currentEntry.serverRevision === selectedRevision) {
      status.textContent = "";
      return;
    }
    const app = await loadApp(selected, currentEntry?.serverRevision);
    if (version !== revision || appSelect.value !== selected) return;
    if (app === undefined) {
      if (currentEntry) {
        currentEntry.serverRevision = selectedRevision;
        if (currentAppId !== selected) activateApp(selected, currentEntry);
      }
      status.textContent = "";
      return;
    }
    const nextDefinition = definitionOf(app);
    if (workspace && currentAppId === selected && definitionKey !== nextDefinition) {
      if (!await workspace.confirmLeave({ prompt: declinedDefinitionKey !== nextDefinition })) {
        declinedDefinitionKey = nextDefinition;
        status.textContent = "The application changed; unsaved changes remain open.";
        return;
      }
      if (version !== revision || appSelect.value !== selected || switching) return;
    }
    if (!workspace || currentAppId !== selected || definitionKey !== nextDefinition) {
      declinedDefinitionKey = undefined;
      const retiredId = currentAppId !== selected && !apps.some((item) => item.appId === currentAppId)
        ? currentAppId : undefined;
      const retired = workspaces.get(retiredId);
      if (!await openApp(selected, app, selectedRevision)) return;
      if (retired) {
        retired.workspace.destroy();
        retired.root.remove();
        workspaces.delete(retiredId);
      }
    } else if (modelKey !== JSON.stringify(app.model)) {
      updateModel(currentModel, app.model);
      if (selected === DASHBOARD_ID && document.activeElement?.closest("#kui-root form")) return;
      const activeRoot = workspaces.get(selected).root;
      const scrollPositions = selected === DASHBOARD_ID
        ? new Map([...activeRoot.querySelectorAll(".kui-table-scroll")].map((element) =>
          [element.querySelector("caption").textContent, element.scrollLeft]))
        : new Map();
      workspace.refresh();
      activeRoot.querySelectorAll(".kui-table-scroll").forEach((element) => {
        const scrollLeft = scrollPositions.get(element.querySelector("caption").textContent);
        if (scrollLeft !== undefined) element.scrollLeft = scrollLeft;
      });
      modelKey = JSON.stringify(app.model);
      workspaces.get(selected).modelKey = modelKey;
      workspaces.get(selected).serverRevision = selectedRevision;
      revision++;
      status.textContent = "";
    } else {
      workspaces.get(selected).serverRevision = selectedRevision;
      status.textContent = "";
    }
  } finally {
    synchronizing = false;
  }
}

appSelect.addEventListener("change", async () => {
  if (switching) return;
  const selected = appSelect.value;
  switching = true;
  appSelect.disabled = true;
  revision++;
  try {
    if (!await openApp(selected)) appSelect.value = currentAppId;
  } catch (error) {
    status.textContent = error.message;
    appSelect.value = currentAppId;
  } finally {
    switching = false;
    appSelect.disabled = false;
  }
});
function refreshApplications() {
  synchronize().catch((error) => { status.textContent = error.message; });
}
refreshApplications();
setInterval(refreshApplications, 1000);
