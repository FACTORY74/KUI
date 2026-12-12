import { validateLineChart, validateStackedBarChart, validateSimpleChart } from "./validators/charts.js";
import { validateInput, validateTextField, validateOptionsInput, validateSearchField, validateDatePicker, validateFilePicker, validateNumberStepper } from "./validators/inputs.js";
import { controlManifest } from "./control-contract.js";
import { rejectUnknown, validateAction, validateConfirm, validIsoDate, validateTreeItem, validServiceUrl } from "./validation-helpers.js";
import { toneKinds } from "./control-constants.js";
import { createControlRegistry } from "./controls/descriptor.js";

/** The public properties, renderer, and specialised validation for every node. */
const descriptors = {
  barChart: {
    properties: controlManifest.controls.barChart,
    render:     (node, ui) => ui.renderBarChart(node),
    validate:   validateSimpleChart
  },
  button: {
    properties: controlManifest.controls.button,
    render:     (node, ui) => ui.renderButton(node),
    validate:   validateButton
  },
  breadcrumb: {
    properties: controlManifest.controls.breadcrumb,
    render:     (node, ui) => ui.renderBreadcrumb(node),
    validate:   validateBreadcrumb
  },
  checkbox: {
    properties: controlManifest.controls.checkbox,
    render:     (node, ui) => ui.renderCheckbox(node),
    validate:   validateInput
  },
  commandBar: {
    properties: controlManifest.controls.commandBar,
    render:     (node, ui) => ui.renderCommandBar(node)
  },
  controlRow: {
    properties: controlManifest.controls.controlRow,
    render:     (node, ui) => ui.renderControlRow(node)
  },
  datePicker: {
    properties: controlManifest.controls.datePicker,
    render:     (node, ui) => ui.renderDatePicker(node),
    validate:   validateDatePicker
  },
  disclosure: {
    properties: controlManifest.controls.disclosure,
    render:     (node, ui) => ui.renderDisclosure(node),
    validate:   validateDisclosure
  },
  documentEditor: {
    properties: controlManifest.controls.documentEditor,
    render:     (node, ui) => ui.renderDocumentEditor(node),
    validate:   validateDocumentEditor
  },
  donutChart: {
    properties: controlManifest.controls.donutChart,
    render:     (node, ui) => ui.renderDonutChart(node),
    validate:   validateSimpleChart
  },
  fieldRow: {
    properties: controlManifest.controls.fieldRow,
    render:     (node, ui) => ui.renderFieldRow(node),
    validate:   validateFieldRow
  },
  filePicker: {
    properties: controlManifest.controls.filePicker,
    render:     (node, ui) => ui.renderFilePicker(node),
    validate:   validateFilePicker
  },
  fileExplorer: {
    properties: controlManifest.controls.fileExplorer,
    render:     (node, ui) => ui.renderFileExplorer(node),
    validate:   validateFileExplorer
  },
  form: {
    properties: controlManifest.controls.form,
    render:     (node, ui) => ui.renderForm(node),
    validate:   validateForm
  },
  iconButton: {
    properties: controlManifest.controls.iconButton,
    render:     (node, ui) => ui.renderIconButton(node),
    validate:   validateIconButton
  },
  lineChart: {
    properties: controlManifest.controls.lineChart,
    render:     (node, ui) => ui.renderLineChart(node),
    validate:   validateLineChart
  },
  loadingState: {
    properties: controlManifest.controls.loadingState,
    render:     (node, ui) => ui.renderLoadingState(node),
    validate:   validateLoadingState
  },
  menuButton: {
    properties: controlManifest.controls.menuButton,
    render:     (node, ui) => ui.renderMenuButton(node),
    validate:   validateMenuButton
  },
  metric: {
    properties: controlManifest.controls.metric,
    render:     (node, ui) => ui.renderMetric(node)
  },
  monthCalendar: {
    properties: controlManifest.controls.monthCalendar,
    render:     (node, ui) => ui.renderMonthCalendar(node),
    validate:   validateMonthCalendar
  },
  notice: {
    properties: controlManifest.controls.notice,
    render:     (node, ui) => ui.renderNotice(node)
  },
  numberStepper: {
    properties: controlManifest.controls.numberStepper,
    render:     (node, ui) => ui.renderNumberStepper(node),
    validate:   validateNumberStepper
  },
  page: {
    properties: controlManifest.controls.page,
    render:     (node, ui) => ui.renderContainer(node, "kui-page__content"),
    validate:   validatePage
  },
  panel: {
    properties: controlManifest.controls.panel,
    render:     (node, ui) => ui.renderPanel(node),
    validate:   validatePanel
  },
  pieChart: {
    properties: controlManifest.controls.pieChart,
    render:     (node, ui) => ui.renderPieChart(node),
    validate:   validateSimpleChart
  },
  progress: {
    properties: controlManifest.controls.progress,
    render:     (node, ui) => ui.renderProgress(node)
  },
  radioGroup: {
    properties: controlManifest.controls.radioGroup,
    render:     (node, ui) => ui.renderRadioGroup(node),
    validate:   validateOptionsInput
  },
  row: {
    properties: controlManifest.controls.row,
    render:     (node, ui) => ui.renderContainer(node, `kui-row kui-row--${node.columns ?? 2}`),
    validate:   validateRow
  },
  searchField: {
    properties: controlManifest.controls.searchField,
    render:     (node, ui) => ui.renderSearchField(node),
    validate:   validateSearchField
  },
  searchableSelect: {
    properties: controlManifest.controls.searchableSelect,
    render:     (node, ui) => ui.renderSearchableSelect(node),
    validate:   validateOptionsInput
  },
  select: {
    properties: controlManifest.controls.select,
    render:     (node, ui) => ui.renderSelect(node),
    validate:   validateOptionsInput
  },
  signaturePanel: {
    properties: controlManifest.controls.signaturePanel,
    render:     (node, ui) => ui.renderSignaturePanel(node),
    validate:   validateSignaturePanel
  },
  splitView: {
    properties: controlManifest.controls.splitView,
    render:     (node, ui) => ui.renderSplitView(node),
    validate:   validateSplitView
  },
  stack: {
    properties: controlManifest.controls.stack,
    render:     (node, ui) => ui.renderContainer(node, "kui-stack")
  },
  switch: {
    properties: controlManifest.controls.switch,
    render:     (node, ui) => ui.renderSwitch(node),
    validate:   validateInput
  },
  stackedBarChart: {
    properties: controlManifest.controls.stackedBarChart,
    render:     (node, ui) => ui.renderStackedBarChart(node),
    validate:   validateStackedBarChart
  },
  table: {
    properties: controlManifest.controls.table,
    render:     (node, ui) => ui.renderTable(node),
    validate:   validateTable
  },
  tabs: {
    properties: controlManifest.controls.tabs,
    render:     (node, ui) => ui.renderTabs(node),
    validate:   validateTabs
  },
  tag: {
    properties: controlManifest.controls.tag,
    render:     (node, ui) => ui.renderTag(node)
  },
  textField: {
    properties: controlManifest.controls.textField,
    render:     (node, ui) => ui.renderTextField(node),
    validate:   validateTextField
  },
  wikiContent: {
    properties: controlManifest.controls.wikiContent,
    render:     (node, ui) => ui.renderWikiContent(node),
    validate:   validateWikiContent
  }
};

export const controlRegistry = createControlRegistry(descriptors);

export const controlTypes = Object.freeze(Object.keys(controlRegistry));

function isJsonValue(value, ancestors) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "object" || ancestors.has(value)) return false;
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) return false;
  ancestors.add(value);
  const valid = Object.values(value).every((item) => isJsonValue(item, ancestors));
  ancestors.delete(value);
  return valid;
}

function validatePage(node, path, { errors }) {
  if (node.navHidden !== undefined && typeof node.navHidden !== "boolean") {
    errors.push(`${path}.navHidden must be true or false.`);
  }
  if (node.chrome !== undefined && !["standard", "minimal"].includes(node.chrome)) {
    errors.push(`${path}.chrome must be standard or minimal.`);
  }
}

function validateDocumentEditor(node, path, { errors, actionNames }) {
  if (typeof node.label !== "string" || !node.label.trim()) errors.push(`${path}.label must be text.`);
  for (const name of ["onBrowse", "onOpen", "onSave"]) {
    validateAction(node[name], `${path}.${name}`, errors, actionNames);
  }
  if (node.onBrowseFolders !== undefined) {
    validateAction(node.onBrowseFolders, `${path}.onBrowseFolders`, errors, actionNames);
  }
}

function validateLoadingState(node, path, { errors }) {
  if (node.variant && !["spinner", "skeleton"].includes(node.variant)) errors.push(`${path}.variant must be spinner or skeleton.`);
  if (node.lines !== undefined && (!Number.isInteger(node.lines) || node.lines < 1 || node.lines > 6)) errors.push(`${path}.lines must be from 1 to 6.`);
}

function validateTabs(node, path, { errors, visit }) {
  if (!Array.isArray(node.tabs) || !node.tabs.length) errors.push(`${path}.tabs must be a non-empty array.`);
  const ids = new Set();
  for (const [index, tab] of (Array.isArray(node.tabs) ? node.tabs : []).entries()) {
    rejectUnknown(tab, ["id", "label", "content"], `${path}.tabs[${index}]`, errors);
    if (typeof tab?.id !== "string" || !tab.id || ids.has(tab.id)) errors.push(`${path}.tabs[${index}].id must be unique text.`);
    if (typeof tab?.label !== "string") errors.push(`${path}.tabs[${index}].label must be text.`);
    ids.add(tab?.id);
    if (tab?.content) visit(tab.content, `${path}.tabs[${index}].content`);
    else errors.push(`${path}.tabs[${index}].content is required.`);
  }
  if (node.selected && !ids.has(node.selected)) errors.push(`${path}.selected must name a tab.`);
}

function validateDisclosure(node, path, { errors, visit }) {
  if (typeof node.label !== "string" || !node.label) errors.push(`${path}.label must be text.`);
  if (node.expanded !== undefined && typeof node.expanded !== "boolean") errors.push(`${path}.expanded must be a boolean.`);
  if (node.content) visit(node.content, `${path}.content`);
  else errors.push(`${path}.content is required.`);
}

function validateMenuButton(node, path, { errors, actionNames }) {
  if (typeof node.label !== "string" || !node.label) errors.push(`${path}.label must be text.`);
  if (!Array.isArray(node.items) || !node.items.length) errors.push(`${path}.items must be a non-empty array.`);
  for (const [index, item] of (Array.isArray(node.items) ? node.items : []).entries()) {
    rejectUnknown(item, ["label", "action", "confirm", "valueRefs"], `${path}.items[${index}]`, errors);
    if (typeof item?.label !== "string") errors.push(`${path}.items[${index}].label must be text.`);
    validateAction(item?.action, `${path}.items[${index}].action`, errors, actionNames);
    if (item?.confirm) validateConfirm(item.confirm, `${path}.items[${index}].confirm`, errors);
  }
}

function validateBreadcrumb(node, path, { errors }) {
  if (!Array.isArray(node.items) || !node.items.length) errors.push(`${path}.items must be a non-empty array.`);
  for (const [index, item] of (Array.isArray(node.items) ? node.items : []).entries()) {
    rejectUnknown(item, ["label", "pageId"], `${path}.items[${index}]`, errors);
    if (typeof item?.label !== "string") errors.push(`${path}.items[${index}].label must be text.`);
    if (item?.pageId !== undefined && typeof item.pageId !== "string") errors.push(`${path}.items[${index}].pageId must be text.`);
  }
}

function validateWikiContent(node, path, { errors }) {
  if (!Array.isArray(node.blocks) || node.blocks.length > 100) {
    errors.push(`${path}.blocks must be an array of at most 100 blocks.`);
    return;
  }
  for (const [index, block] of node.blocks.entries()) {
    const location = `${path}.blocks[${index}]`;
    if (!block || typeof block !== "object") { errors.push(`${location} must be an object.`); continue; }
    if (!["paragraph", "heading", "list", "table", "formula"].includes(block.kind)) {
      errors.push(`${location}.kind is not supported.`);
      continue;
    }
    if (["paragraph", "heading"].includes(block.kind)) {
      rejectUnknown(block, ["kind", "level", "content"], location, errors);
      if (block.kind === "heading" && ![2, 3, 4].includes(block.level ?? 3)) errors.push(`${location}.level must be 2, 3, or 4.`);
      validateWikiInline(block.content, `${location}.content`, errors);
    } else if (block.kind === "list") {
      rejectUnknown(block, ["kind", "ordered", "items"], location, errors);
      if (block.ordered !== undefined && typeof block.ordered !== "boolean") errors.push(`${location}.ordered must be a boolean.`);
      if (!Array.isArray(block.items)) errors.push(`${location}.items must be an array.`);
      for (const [itemIndex, item] of (Array.isArray(block.items) ? block.items : []).entries()) validateWikiInline(item, `${location}.items[${itemIndex}]`, errors);
    } else if (block.kind === "table") {
      rejectUnknown(block, ["kind", "caption", "columns", "rows"], location, errors);
      if (!Array.isArray(block.columns) || !block.columns.length || block.columns.some((column) => typeof column !== "string")) errors.push(`${location}.columns must contain text labels.`);
      if (!Array.isArray(block.rows) || block.rows.length > 100) errors.push(`${location}.rows must be an array of at most 100 rows.`);
      for (const [rowIndex, row] of (Array.isArray(block.rows) ? block.rows : []).entries()) {
        if (!Array.isArray(row) || row.length !== block.columns?.length) { errors.push(`${location}.rows[${rowIndex}] must match the columns.`); continue; }
        row.forEach((cell, cellIndex) => validateWikiInline(cell, `${location}.rows[${rowIndex}][${cellIndex}]`, errors));
      }
    } else {
      rejectUnknown(block, ["kind", "alt", "expression"], location, errors);
      if (typeof block.alt !== "string" || !block.alt) errors.push(`${location}.alt must describe the formula.`);
      validateMath(block.expression, `${location}.expression`, errors, 0);
    }
  }
}

function validateWikiInline(parts, path, errors) {
  if (!Array.isArray(parts)) { errors.push(`${path} must be an array of text runs.`); return; }
  for (const [index, part] of parts.entries()) {
    const location = `${path}[${index}]`;
    rejectUnknown(part, ["text", "style", "href"], location, errors);
    if (typeof part?.text !== "string") errors.push(`${location}.text must be a string.`);
    if (part?.style && !["strong", "em", "code"].includes(part.style)) errors.push(`${location}.style is not supported.`);
    if (part?.href && !(/^https:\/\/[^\s]+$/i.test(part.href) || /^\/(?!\/)[^\s]*$/.test(part.href))) errors.push(`${location}.href must be HTTPS or a site path.`);
  }
}

function validateMath(expression, path, errors, depth) {
  const tags = new Set(["mrow", "mi", "mn", "mo", "mtext", "mfrac", "msup", "msub", "msqrt"]);
  if (!expression || typeof expression !== "object" || Array.isArray(expression) || depth > 8) { errors.push(`${path} must be a limited MathML expression.`); return; }
  rejectUnknown(expression, ["tag", "text", "children"], path, errors);
  if (!tags.has(expression.tag)) errors.push(`${path}.tag is not supported.`);
  if (expression.text !== undefined && typeof expression.text !== "string") errors.push(`${path}.text must be a string.`);
  if (expression.children !== undefined && !Array.isArray(expression.children)) errors.push(`${path}.children must be an array.`);
  if (["mfrac", "msup", "msub"].includes(expression.tag) && expression.children?.length !== 2) errors.push(`${path}.children must contain two parts.`);
  for (const [index, child] of (Array.isArray(expression.children) ? expression.children : []).entries()) validateMath(child, `${path}.children[${index}]`, errors, depth + 1);
}

function validateButton(node, path, { errors, actionNames }) {
  validateAction(node.action, `${path}.action`, errors, actionNames);
  if (node.payload !== undefined) {
    if (!node.payload || typeof node.payload !== "object" || Array.isArray(node.payload) ||
        !isJsonValue(node.payload, new Set())) {
      errors.push(`${path}.payload must be a JSON-compatible object.`);
    } else if (["action", "model", "pageId", "controlId", "appId"].some((key) => Object.prototype.hasOwnProperty.call(node.payload, key))) {
      errors.push(`${path}.payload must not contain reserved action context properties.`);
    }
  }
}

function validateIconButton(node, path, context) {
  validateButton(node, path, context);
  if (typeof node.icon !== "string" || !/^[a-z0-9-]+$/.test(node.icon)) context.errors.push(`${path}.icon must name an approved icon.`);
}

function validatePanel(node, path, { errors, actionNames }) {
  if (node.action) validateAction(node.action, `${path}.action`, errors, actionNames);
}

function validateMonthCalendar(node, path, { errors, actionNames }) {
  if (node.onSelect) validateAction(node.onSelect, `${path}.onSelect`, errors, actionNames);
  if (node.month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(node.month)) errors.push(`${path}.month must be YYYY-MM.`);
  if (node.selectedDate && !validIsoDate(node.selectedDate)) errors.push(`${path}.selectedDate must be a valid YYYY-MM-DD date.`);
  if (node.events && (!Array.isArray(node.events) || node.events.some((event) => !validIsoDate(event?.date)))) errors.push(`${path}.events must contain valid YYYY-MM-DD dates.`);
  for (const [index, event] of (Array.isArray(node.events) ? node.events : []).entries()) rejectUnknown(event, ["date"], `${path}.events[${index}]`, errors);
}

function validateFieldRow(node, path, { errors }) {
  if (!Array.isArray(node.fields)) errors.push(`${path}.fields must contain one or more field definitions.`);
}

function validateForm(node, path, { errors, actionNames }) {
  if (!Array.isArray(node.fields)) errors.push(`${path}.fields must be an array.`);
  const names = new Set();
  for (const [index, field] of (Array.isArray(node.fields) ? node.fields : []).entries()) {
    if (typeof field?.name === "string" && names.has(field.name)) errors.push(`${path}.fields[${index}].name must be unique within the form.`);
    names.add(field?.name);
  }
  validateAction(node.submitAction, `${path}.submitAction`, errors, actionNames);
}

function validateSplitView(node, path, { errors, visit }) {
  if (!Array.isArray(node.panes) || node.panes.length < 2) errors.push(`${path}.panes must contain at least two panes.`);
  if (node.direction && !["horizontal", "vertical"].includes(node.direction)) errors.push(`${path}.direction must be horizontal or vertical.`);
  for (const [index, pane] of (Array.isArray(node.panes) ? node.panes : []).entries()) {
    rejectUnknown(pane, ["label", "size", "minSize", "content"], `${path}.panes[${index}]`, errors);
    if (!pane || !Number.isFinite(Number(pane.size)) || Number(pane.size) <= 0) errors.push(`${path}.panes[${index}].size must be a positive number.`);
    if (!pane?.content) errors.push(`${path}.panes[${index}].content is required.`);
    else visit(pane.content, `${path}.panes[${index}].content`);
  }
}

function validateFileExplorer(node, path, { errors, actionNames }) {
  if (node.onSelect) validateAction(node.onSelect, `${path}.onSelect`, errors, actionNames);
  if (!Array.isArray(node.items)) errors.push(`${path}.items must be an array.`);
  for (const [index, item] of (Array.isArray(node.items) ? node.items : []).entries()) validateTreeItem(item, `${path}.items[${index}]`, errors);
}

function validateTable(node, path, { errors, resourceNames, resources, actionNames }) {
  if (node.selectionKey !== undefined && (typeof node.selectionKey !== "string" || !node.selectionKey.trim())) {
    errors.push(`${path}.selectionKey must be a non-empty string.`);
  }
  if (node.onSelect !== undefined) {
    if (!node.selectionKey) errors.push(`${path}.onSelect requires selectionKey.`);
    validateAction(node.onSelect, `${path}.onSelect`, errors, actionNames);
  }
  if (typeof node.resource !== "string") errors.push(`${path}.resource must name a host resource.`);
  else if (resourceNames && !resourceNames.has(node.resource)) errors.push(`${path}.resource references an unregistered host resource: ${node.resource}.`);
  else if (resources) {
    const resource = resources[node.resource];
    if (!resource || typeof resource !== "object" || Array.isArray(resource) || !["loading", "ready", "failure", "offline"].includes(resource.state)) {
      errors.push(`${path}.resource must have a valid resource state.`);
    } else {
      if (resource.state === "ready" && (!Array.isArray(resource.items) || resource.items.some((item) => !item || typeof item !== "object" || Array.isArray(item)))) {
        errors.push(`${path}.resource ready items must be an array of objects.`);
      } else if (resource.state === "ready" && typeof node.selectionKey === "string" && node.selectionKey.trim()) {
        const values = resource.items.map((item) => Object.prototype.hasOwnProperty.call(item, node.selectionKey) ? item[node.selectionKey] : undefined);
        if (values.some((value) => typeof value !== "string" || !value.trim()) || new Set(values).size !== values.length) {
          errors.push(`${path}.selectionKey must identify a unique non-empty string in every row.`);
        }
      }
      if (resource.message !== undefined && typeof resource.message !== "string") errors.push(`${path}.resource message must be text.`);
    }
  }
  for (const name of ["searchable", "sortable"]) {
    if (node[name] !== undefined && typeof node[name] !== "boolean") errors.push(`${path}.${name} must be a boolean.`);
  }
  if (node.pageSize !== undefined && (!Number.isInteger(node.pageSize) || node.pageSize < 1)) errors.push(`${path}.pageSize must be a positive integer.`);
  if (!Array.isArray(node.columns)) errors.push(`${path}.columns must be an array.`);
  for (const [index, column] of (Array.isArray(node.columns) ? node.columns : []).entries()) {
    const columnPath = `${path}.columns[${index}]`;
    rejectUnknown(column, ["key", "header", "cell", "filterable", "sortable", "label", "hrefKey", "target", "action", "confirm", "valueRefs", "appearance", "icon"], columnPath, errors);
    if (typeof column?.key !== "string") errors.push(`${columnPath}.key must be a string.`);
    if (column?.cell === "button") {
      if (typeof column.label !== "string" || !column.label.trim()) errors.push(`${columnPath}.label must be non-empty text.`);
      if (column.icon !== undefined && (typeof column.icon !== "string" || !/^[a-z0-9-]+$/.test(column.icon))) errors.push(`${columnPath}.icon must name an approved icon.`);
      validateAction(column.action, `${columnPath}.action`, errors, actionNames);
      if (column.confirm !== undefined) validateConfirm(column.confirm, `${columnPath}.confirm`, errors);
    } else if (column?.action !== undefined || column?.confirm !== undefined || column?.valueRefs !== undefined) {
      errors.push(`${columnPath} action properties require a button cell.`);
    }
    if (column?.cell === "link") {
      if (column.appearance !== undefined && column.appearance !== "text") errors.push(`${columnPath}.appearance must be text.`);
      if (typeof column.hrefKey !== "string" || !column.hrefKey.trim()) errors.push(`${columnPath}.hrefKey must be a non-empty string.`);
      if (column.label !== undefined && (typeof column.label !== "string" || !column.label.trim())) errors.push(`${columnPath}.label must be non-empty text.`);
      if (column.target !== undefined && !["_blank", "_self"].includes(column.target)) errors.push(`${columnPath}.target must be _blank or _self.`);
      const resource = resources?.[node.resource];
      if (resource?.state === "ready" && Array.isArray(resource.items) &&
          resource.items.some((item) => !validServiceUrl(item?.[column.hrefKey]))) {
        errors.push(`${columnPath}.hrefKey must identify an absolute HTTP or HTTPS URL without credentials in every row.`);
      }
    } else if (column?.hrefKey !== undefined || column?.target !== undefined || (column?.label !== undefined && column?.cell !== "button")) {
      errors.push(`${columnPath} link properties require a link cell.`);
    }
    if (column?.cell !== "button" && column?.icon !== undefined) errors.push(`${columnPath}.icon requires a button cell.`);
    if (column?.cell !== "link" && column?.appearance !== undefined) errors.push(`${columnPath}.appearance requires a link cell.`);
    for (const name of ["filterable", "sortable"]) {
      if (column?.[name] !== undefined && typeof column[name] !== "boolean") errors.push(`${columnPath}.${name} must be a boolean.`);
    }
  }
}

function validateRow(node, path, { errors }) {
  if (![2, 4].includes(node.columns ?? 2)) errors.push(`${path}.columns must be 2 or 4.`);
}

function validateSignaturePanel(node, path, { errors, actionNames }) {
  if (node.icon && !/^[a-z0-9-]+$/.test(node.icon)) errors.push(`${path}.icon must name an approved icon.`);
  if (node.statusTone && !toneKinds.has(node.statusTone)) errors.push(`${path}.statusTone is not a supported KUI tone.`);
  if (node.actions !== undefined && !Array.isArray(node.actions)) errors.push(`${path}.actions must be an array.`);
  for (const [index, action] of (Array.isArray(node.actions) ? node.actions : []).entries()) {
    rejectUnknown(action, ["icon", "label", "action", "disabled", "confirm", "valueRefs"], `${path}.actions[${index}]`, errors);
    validateAction(action?.action, `${path}.actions[${index}].action`, errors, actionNames);
    if (typeof action?.icon !== "string" || !/^[a-z0-9-]+$/.test(action.icon)) errors.push(`${path}.actions[${index}].icon must name an approved icon.`);
    if (action?.confirm) validateConfirm(action.confirm, `${path}.actions[${index}].confirm`, errors);
  }
}
