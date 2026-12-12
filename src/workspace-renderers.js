import { renderBarChart, renderDonutChart, renderPieChart, renderStackedBarChart } from "./controls/charts.js";
import { renderLineChart } from "./controls/line-chart.js";
import { renderMonthCalendar } from "./controls/calendar.js";
import { createSplitViewRenderer } from "./controls/split-view.js";
import { createFileExplorerRenderer } from "./controls/file-explorer.js";
import { createActionRenderers } from "./controls/actions.js";
import { createDataRenderers } from "./controls/data.js";
import { createFormRenderers } from "./controls/form.js";
import { createLayoutRenderers } from "./controls/layout.js";
import { createInputRenderers } from "./controls/inputs.js";
import { createNavigationRenderers } from "./controls/navigation.js";
import { renderLoadingState } from "./controls/loading.js";
import { renderWikiContent } from "./controls/wiki-content.js";
import { createFirstPartyRenderers } from "./controls/first-party.js";
import { element } from "./controls/dom.js";

export function createWorkspaceRenderers({ model, iconBaseUrl, getValue, setValue, invokeAction, notifyValueChange, resolveValue, navigate, renderNode, registerCleanup, registerLeaveGuard, registerValue, confirmAction, showToast, getPageId }) {
  const splitObservers = new Set();
  const renderSplitView = createSplitViewRenderer({ renderNode, splitObservers, element, clamp });
  const renderFileExplorer = createFileExplorerRenderer({ element, invokeAction });
  const { createIconButton, renderButton, renderIconButton, renderNumberStepper: renderStepper } = createActionRenderers({
    getValue, setValue, element, iconBaseUrl, iconUrl, invokeAction, notifyValueChange, resolveValue
  });
  const renderNumberStepper = (node) => {
    const control = renderStepper(node);
    registerValue(node, control);
    return control;
  };
  const inputRenderers = createInputRenderers({ getValue, setValue, invokeAction, notifyValueChange, resolveValue });
  for (const name of Object.keys(inputRenderers)) {
    const render = inputRenderers[name];
    inputRenderers[name] = (node) => {
      const control = render(node);
      registerValue(node, control);
      return control;
    };
  }
  const { renderForm, renderField } = createFormRenderers({
    element, inputRenderers, invokeAction, notifyValueChange, renderNumberStepper, resolveValue
  });
  const { renderMetric, renderProgress, renderNotice, renderTag, renderTable, resetTableState, clearTableStates } = createDataRenderers({
    element, model, resolveValue, getPageId, registerValue, invokeAction, createIconButton
  });
  const { renderContainer, renderPanel, renderSignaturePanel, renderCommandBar, renderControlRow, renderFieldRow } = createLayoutRenderers({
    element, iconBaseUrl, iconUrl, renderButton, renderField, renderIconButton, renderNode
  });
  const navigationRenderers = createNavigationRenderers({ invokeAction, navigate, renderNode, registerCleanup });
  const firstPartyRenderers = createFirstPartyRenderers({
    createIconButton, renderSplitView, invokeAction, confirmAction, showToast, registerCleanup, registerLeaveGuard, resolveValue
  });

  const ui = {
    ...inputRenderers,
    ...navigationRenderers,
    renderBarChart,
    renderButton,
    renderCommandBar,
    renderContainer,
    renderControlRow,
    renderDonutChart,
    ...firstPartyRenderers,
    renderFieldRow,
    renderFileExplorer,
    renderForm,
    renderIconButton,
    renderLineChart: (node) => renderLineChart({ ...node, series: resolveValue(node.series) }),
    renderLoadingState,
    renderMetric,
    renderMonthCalendar: (node) => renderMonthCalendar(node, (date) => {
      if (node.onSelect) invokeAction({ action: node.onSelect, id: node.id, valueRefs: node.valueRefs }, { date });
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

  Object.assign(ui, { invokeAction, registerCleanup, resolveValue });

  return { ui, splitObservers, resetTableState, clearTableStates };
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

