import { rejectUnknown, validateAction, validateConfirm, validIsoDate, validateTreeItem, validateStepper } from "./validation-helpers.js";
import { toneKinds } from "./control-constants.js";

/** The public properties, renderer, and specialised validation for every node. */
export const controlRegistry = Object.freeze({
  barChart: {
    properties: ["title", "label", "data"],
    render:     (node, ui) => ui.renderBarChart(node),
    validate:   validateSimpleChart
  },
  button: {
    properties: ["action", "label", "tone", "disabled", "confirm"],
    render:     (node, ui) => ui.renderButton(node),
    validate:   validateButton
  },
  breadcrumb: {
    properties: ["label", "items"],
    render:     (node, ui) => ui.renderBreadcrumb(node),
    validate:   validateBreadcrumb
  },
  checkbox: {
    properties: ["id", "name", "label", "value", "required", "disabled", "onChange"],
    render:     (node, ui) => ui.renderCheckbox(node),
    validate:   validateInput
  },
  commandBar: {
    properties: ["label", "children"],
    render:     (node, ui) => ui.renderCommandBar(node)
  },
  controlRow: {
    properties: ["label", "children"],
    render:     (node, ui) => ui.renderControlRow(node)
  },
  custom: {
    properties: ["control", "props"],
    render:     (node, ui) => ui.renderCustom(node),
    validate:   validateCustom
  },
  datePicker: {
    properties: ["id", "name", "label", "value", "min", "max", "required", "disabled", "onChange"],
    render:     (node, ui) => ui.renderDatePicker(node),
    validate:   validateDatePicker
  },
  disclosure: {
    properties: ["label", "expanded", "content"],
    render:     (node, ui) => ui.renderDisclosure(node),
    validate:   validateDisclosure
  },
  donutChart: {
    properties: ["title", "label", "data", "totalLabel"],
    render:     (node, ui) => ui.renderDonutChart(node),
    validate:   validateSimpleChart
  },
  fieldRow: {
    properties: ["label", "fields"],
    render:     (node, ui) => ui.renderFieldRow(node),
    validate:   validateFieldRow
  },
  filePicker: {
    properties: ["id", "name", "label", "accept", "multiple", "required", "disabled", "onChange", "onUpload", "uploadLabel"],
    render:     (node, ui) => ui.renderFilePicker(node),
    validate:   validateFilePicker
  },
  fileExplorer: {
    properties: ["title", "subtitle", "label", "items", "onSelect"],
    render:     (node, ui) => ui.renderFileExplorer(node),
    validate:   validateFileExplorer
  },
  form: {
    properties: ["fields", "submitAction", "submitLabel", "confirm"],
    render:     (node, ui) => ui.renderForm(node),
    validate:   validateForm
  },
  iconButton: {
    properties: ["icon", "label", "action", "disabled", "confirm"],
    render:     (node, ui) => ui.renderIconButton(node),
    validate:   validateIconButton
  },
  lineChart: {
    properties: ["title", "label", "labels", "series", "showPoints", "showDropLines", "areaMode"],
    render:     (node, ui) => ui.renderLineChart(node),
    validate:   validateLineChart
  },
  loadingState: {
    properties: ["label", "variant", "lines"],
    render:     (node, ui) => ui.renderLoadingState(node),
    validate:   validateLoadingState
  },
  menuButton: {
    properties: ["label", "items"],
    render:     (node, ui) => ui.renderMenuButton(node),
    validate:   validateMenuButton
  },
  metric: {
    properties: ["label", "value", "detail"],
    render:     (node, ui) => ui.renderMetric(node)
  },
  monthCalendar: {
    properties: ["title", "label", "month", "selectedDate", "events", "onSelect"],
    render:     (node, ui) => ui.renderMonthCalendar(node),
    validate:   validateMonthCalendar
  },
  notice: {
    properties: ["tone", "message"],
    render:     (node, ui) => ui.renderNotice(node)
  },
  numberStepper: {
    properties: ["id", "name", "label", "value", "min", "max", "step", "digits", "required", "disabled", "onChange"],
    render:     (node, ui) => ui.renderNumberStepper(node),
    validate:   validateNumberStepper
  },
  page: {
    properties: ["id", "navLabel", "title", "subtitle", "description", "children"],
    render:     (node, ui) => ui.renderContainer(node, "kui-page__content")
  },
  panel: {
    properties: ["title", "action", "actionLabel", "children"],
    render:     (node, ui) => ui.renderPanel(node),
    validate:   validatePanel
  },
  pieChart: {
    properties: ["title", "label", "data"],
    render:     (node, ui) => ui.renderPieChart(node),
    validate:   validateSimpleChart
  },
  progress: {
    properties: ["label", "value", "max", "tone", "valueLabel"],
    render:     (node, ui) => ui.renderProgress(node)
  },
  radioGroup: {
    properties: ["id", "name", "label", "value", "options", "required", "disabled", "onChange"],
    render:     (node, ui) => ui.renderRadioGroup(node),
    validate:   validateOptionsInput
  },
  row: {
    properties: ["columns", "children"],
    render:     (node, ui) => ui.renderContainer(node, `kui-row kui-row--${node.columns ?? 2}`),
    validate:   validateRow
  },
  searchField: {
    properties: ["id", "name", "label", "value", "placeholder", "required", "disabled", "onChange", "onSearch"],
    render:     (node, ui) => ui.renderSearchField(node),
    validate:   validateSearchField
  },
  searchableSelect: {
    properties: ["id", "name", "label", "value", "placeholder", "options", "required", "disabled", "onChange"],
    render:     (node, ui) => ui.renderSearchableSelect(node),
    validate:   validateOptionsInput
  },
  select: {
    properties: ["id", "name", "label", "value", "options", "required", "disabled", "onChange"],
    render:     (node, ui) => ui.renderSelect(node),
    validate:   validateOptionsInput
  },
  signaturePanel: {
    properties: ["tone", "icon", "overline", "title", "description", "status", "statusTone", "statusDetail", "endpoint", "actions"],
    render:     (node, ui) => ui.renderSignaturePanel(node),
    validate:   validateSignaturePanel
  },
  splitView: {
    properties: ["direction", "panes"],
    render:     (node, ui) => ui.renderSplitView(node),
    validate:   validateSplitView
  },
  stack: {
    properties: ["title", "description", "children"],
    render:     (node, ui) => ui.renderContainer(node, "kui-stack")
  },
  switch: {
    properties: ["id", "name", "label", "value", "required", "disabled", "onChange"],
    render:     (node, ui) => ui.renderSwitch(node),
    validate:   validateInput
  },
  stackedBarChart: {
    properties: ["title", "label", "segments", "data"],
    render:     (node, ui) => ui.renderStackedBarChart(node),
    validate:   validateStackedBarChart
  },
  table: {
    properties: ["id", "label", "resource", "emptyState", "columns", "searchable", "sortable", "pageSize"],
    render:     (node, ui) => ui.renderTable(node),
    validate:   validateTable
  },
  tabs: {
    properties: ["label", "tabs", "selected"],
    render:     (node, ui) => ui.renderTabs(node),
    validate:   validateTabs
  },
  tag: {
    properties: ["tone", "label", "value"],
    render:     (node, ui) => ui.renderTag(node)
  },
  textField: {
    properties: ["id", "name", "label", "value", "placeholder", "inputType", "multiline", "required", "disabled", "onChange"],
    render:     (node, ui) => ui.renderTextField(node),
    validate:   validateTextField
  },
  wikiContent: {
    properties: ["title", "blocks"],
    render:     (node, ui) => ui.renderWikiContent(node),
    validate:   validateWikiContent
  }
});

export const controlTypes = Object.freeze(Object.keys(controlRegistry));

function validateCustom(node, path, { errors, customControls }) {
  if (typeof node.control !== "string" || !node.control) {
    errors.push(`${path}.control must name a custom control.`);
    return;
  }
  if (!node.props || typeof node.props !== "object" || Array.isArray(node.props)) {
    errors.push(`${path}.props must be an object.`);
    return;
  }
  if (!isJsonValue(node.props, new Set())) {
    errors.push(`${path}.props must contain only JSON-compatible values.`);
    return;
  }
  if (customControls === undefined) return;
  const definition = Object.prototype.hasOwnProperty.call(customControls, node.control) ? customControls[node.control] : undefined;
  if (!definition) {
    errors.push(`${path}.control references an unregistered custom control: ${node.control}.`);
    return;
  }
  const result = definition.validate(node.props);
  if (!Array.isArray(result) || result.some((message) => typeof message !== "string")) {
    throw new TypeError(`Custom control ${node.control} validate() must return an array of error strings.`);
  }
  for (const message of result) errors.push(`${path}.props: ${message}`);
}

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

function validateInput(node, path, { errors, actionNames }) {
  if (typeof node.label !== "string" || !node.label) errors.push(`${path}.label must be text.`);
  if (node.onChange) validateAction(node.onChange, `${path}.onChange`, errors, actionNames);
  for (const name of ["required", "disabled", "multiple", "multiline"]) {
    if (node[name] !== undefined && typeof node[name] !== "boolean") errors.push(`${path}.${name} must be a boolean.`);
  }
}

function validateTextField(node, path, context) {
  validateInput(node, path, context);
  if (node.inputType && !["text", "email", "url", "tel", "password"].includes(node.inputType)) context.errors.push(`${path}.inputType is not supported.`);
}

function validateOptionsInput(node, path, context) {
  validateInput(node, path, context);
  if (!Array.isArray(node.options) || !node.options.length) context.errors.push(`${path}.options must be a non-empty array.`);
  for (const [index, option] of (Array.isArray(node.options) ? node.options : []).entries()) {
    if (typeof option === "string") continue;
    rejectUnknown(option, ["label", "value"], `${path}.options[${index}]`, context.errors);
    if (typeof option?.label !== "string" || typeof option?.value !== "string") context.errors.push(`${path}.options[${index}] requires text label and value.`);
  }
}

function validateSearchField(node, path, context) {
  validateInput(node, path, context);
  if (node.onSearch) validateAction(node.onSearch, `${path}.onSearch`, context.errors, context.actionNames);
}

function validateDatePicker(node, path, context) {
  validateInput(node, path, context);
  for (const key of ["min", "max"]) {
    if (node[key] && !validIsoDate(node[key])) context.errors.push(`${path}.${key} must be a valid YYYY-MM-DD date.`);
  }
  if (node.value && !(typeof node.value === "string" && node.value.startsWith("$")) && !validIsoDate(node.value)) context.errors.push(`${path}.value must be a valid YYYY-MM-DD date or model binding.`);
}

function validateFilePicker(node, path, context) {
  const { errors, actionNames } = context;
  validateInput(node, path, context);
  if (node.accept !== undefined && typeof node.accept !== "string") errors.push(`${path}.accept must be text.`);
  if (node.onUpload) validateAction(node.onUpload, `${path}.onUpload`, errors, actionNames);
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
    rejectUnknown(item, ["label", "action", "confirm"], `${path}.items[${index}]`, errors);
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
}

function validateIconButton(node, path, context) {
  validateButton(node, path, context);
  if (typeof node.icon !== "string" || !/^[a-z0-9-]+$/.test(node.icon)) context.errors.push(`${path}.icon must name an approved icon.`);
}

function validatePanel(node, path, { errors, actionNames }) {
  if (node.action) validateAction(node.action, `${path}.action`, errors, actionNames);
}

function validateNumberStepper(node, path, context) {
  validateInput(node, path, context);
  validateStepper(node, path, context.errors);
}

function validateMonthCalendar(node, path, { errors, actionNames }) {
  if (node.onSelect) validateAction(node.onSelect, `${path}.onSelect`, errors, actionNames);
  if (node.month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(node.month)) errors.push(`${path}.month must be YYYY-MM.`);
  if (node.selectedDate && !validIsoDate(node.selectedDate)) errors.push(`${path}.selectedDate must be a valid YYYY-MM-DD date.`);
  if (node.events && (!Array.isArray(node.events) || node.events.some((event) => !validIsoDate(event?.date)))) errors.push(`${path}.events must contain valid YYYY-MM-DD dates.`);
  for (const [index, event] of (Array.isArray(node.events) ? node.events : []).entries()) rejectUnknown(event, ["date"], `${path}.events[${index}]`, errors);
}

function validateLineChart(node, path, { errors }) {
  for (const [index, series] of (Array.isArray(node.series) ? node.series : []).entries()) rejectUnknown(series, ["label", "values"], `${path}.series[${index}]`, errors);
  if (node.showPoints !== undefined && typeof node.showPoints !== "boolean") errors.push(`${path}.showPoints must be a boolean.`);
  if (node.showDropLines !== undefined && typeof node.showDropLines !== "boolean") errors.push(`${path}.showDropLines must be a boolean.`);
  if (node.areaMode !== undefined && !["none", "individual", "stacked"].includes(node.areaMode)) errors.push(`${path}.areaMode must be none, individual, or stacked.`);
  if (!Array.isArray(node.labels) || node.labels.length < 2 || node.labels.some((label) => typeof label !== "string")) errors.push(`${path}.labels must contain at least two text labels.`);
  if (!Array.isArray(node.series) || !node.series.length || node.series.some((series) =>
    typeof series?.label !== "string" || !Array.isArray(series.values) ||
    series.values.length !== node.labels?.length || series.values.some((value) => !Number.isFinite(Number(value))))) {
    errors.push(`${path}.series must contain labelled numeric values for every label.`);
  }
  if (node.areaMode === "stacked" && Array.isArray(node.series) && node.series.some((series) =>
    Array.isArray(series?.values) && series.values.some((value) => Number(value) < 0))) {
    errors.push(`${path}.series values must be non-negative for stacked area charts.`);
  }
}

function validateStackedBarChart(node, path, { errors }) {
  for (const [index, segment] of (Array.isArray(node.segments) ? node.segments : []).entries()) rejectUnknown(segment, ["label"], `${path}.segments[${index}]`, errors);
  for (const [index, item] of (Array.isArray(node.data) ? node.data : []).entries()) rejectUnknown(item, ["label", "values"], `${path}.data[${index}]`, errors);
  if (!Array.isArray(node.segments) || !node.segments.length || node.segments.some((segment) => typeof segment?.label !== "string")) errors.push(`${path}.segments must contain labels.`);
  if (!Array.isArray(node.data) || !node.data.length || node.data.some((item) =>
    typeof item?.label !== "string" || !Array.isArray(item.values) ||
    item.values.length !== node.segments?.length || item.values.some((value) => !Number.isFinite(Number(value)) || Number(value) < 0))) {
    errors.push(`${path}.data must contain a non-negative value for every segment.`);
  }
}

function validateSimpleChart(node, path, { errors }) {
  if (!Array.isArray(node.data)) errors.push(`${path}.data must be an array.`);
  for (const [index, item] of (Array.isArray(node.data) ? node.data : []).entries()) {
    rejectUnknown(item, ["label", "value"], `${path}.data[${index}]`, errors);
    if (typeof item?.label !== "string" || !Number.isFinite(Number(item.value)) || Number(item.value) < 0) errors.push(`${path}.data[${index}] requires a label and non-negative value.`);
  }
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

function validateTable(node, path, { errors, resourceNames, resources }) {
  if (typeof node.resource !== "string") errors.push(`${path}.resource must name a host resource.`);
  else if (resourceNames && !resourceNames.has(node.resource)) errors.push(`${path}.resource references an unregistered host resource: ${node.resource}.`);
  else if (resources) {
    const resource = resources[node.resource];
    if (!resource || typeof resource !== "object" || Array.isArray(resource) || !["loading", "ready", "failure", "offline"].includes(resource.state)) {
      errors.push(`${path}.resource must have a valid resource state.`);
    } else {
      if (resource.state === "ready" && (!Array.isArray(resource.items) || resource.items.some((item) => !item || typeof item !== "object" || Array.isArray(item)))) {
        errors.push(`${path}.resource ready items must be an array of objects.`);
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
    rejectUnknown(column, ["key", "header", "cell", "filterable", "sortable"], `${path}.columns[${index}]`, errors);
    if (typeof column?.key !== "string") errors.push(`${path}.columns[${index}].key must be a string.`);
    for (const name of ["filterable", "sortable"]) {
      if (column?.[name] !== undefined && typeof column[name] !== "boolean") errors.push(`${path}.columns[${index}].${name} must be a boolean.`);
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
    rejectUnknown(action, ["icon", "label", "action", "disabled", "confirm"], `${path}.actions[${index}]`, errors);
    validateAction(action?.action, `${path}.actions[${index}].action`, errors, actionNames);
    if (typeof action?.icon !== "string" || !/^[a-z0-9-]+$/.test(action.icon)) errors.push(`${path}.actions[${index}].icon must name an approved icon.`);
    if (action?.confirm) validateConfirm(action.confirm, `${path}.actions[${index}].confirm`, errors);
  }
}
