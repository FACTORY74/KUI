import { rejectUnknown } from "../validation-helpers.js";

export function validateLineChart(node, path, { errors, resolveValue }) {
  const binding = typeof node.series === "string" && node.series.startsWith("$");
  const chartSeries = binding && resolveValue ? resolveValue(node.series) : node.series;
  for (const [index, series] of (Array.isArray(chartSeries) ? chartSeries : []).entries()) rejectUnknown(series, ["label", "values"], `${path}.series[${index}]`, errors);
  if (node.showPoints !== undefined && typeof node.showPoints !== "boolean") errors.push(`${path}.showPoints must be a boolean.`);
  if (node.showDropLines !== undefined && typeof node.showDropLines !== "boolean") errors.push(`${path}.showDropLines must be a boolean.`);
  if (node.areaMode !== undefined && !["none", "individual", "stacked"].includes(node.areaMode)) errors.push(`${path}.areaMode must be none, individual, or stacked.`);
  if (!Array.isArray(node.labels) || node.labels.length < 2 || node.labels.some((label) => typeof label !== "string")) errors.push(`${path}.labels must contain at least two text labels.`);
  if (!(binding && !resolveValue) && (!Array.isArray(chartSeries) || !chartSeries.length || chartSeries.some((series) =>
    typeof series?.label !== "string" || !Array.isArray(series.values) ||
    series.values.length !== node.labels?.length || series.values.some((value) => !Number.isFinite(Number(value)))))) {
    errors.push(`${path}.series must contain labelled numeric values for every label.`);
  }
  if (node.areaMode === "stacked" && Array.isArray(chartSeries) && chartSeries.some((series) =>
    Array.isArray(series?.values) && series.values.some((value) => Number(value) < 0))) {
    errors.push(`${path}.series values must be non-negative for stacked area charts.`);
  }
}

export function validateStackedBarChart(node, path, { errors }) {
  for (const [index, segment] of (Array.isArray(node.segments) ? node.segments : []).entries()) rejectUnknown(segment, ["label"], `${path}.segments[${index}]`, errors);
  for (const [index, item] of (Array.isArray(node.data) ? node.data : []).entries()) rejectUnknown(item, ["label", "values"], `${path}.data[${index}]`, errors);
  if (!Array.isArray(node.segments) || !node.segments.length || node.segments.some((segment) => typeof segment?.label !== "string")) errors.push(`${path}.segments must contain labels.`);
  if (!Array.isArray(node.data) || !node.data.length || node.data.some((item) =>
    typeof item?.label !== "string" || !Array.isArray(item.values) ||
    item.values.length !== node.segments?.length || item.values.some((value) => !Number.isFinite(Number(value)) || Number(value) < 0))) {
    errors.push(`${path}.data must contain a non-negative value for every segment.`);
  }
}

export function validateSimpleChart(node, path, { errors }) {
  if (!Array.isArray(node.data)) errors.push(`${path}.data must be an array.`);
  for (const [index, item] of (Array.isArray(node.data) ? node.data : []).entries()) {
    rejectUnknown(item, ["label", "value"], `${path}.data[${index}]`, errors);
    if (typeof item?.label !== "string" || !Number.isFinite(Number(item.value)) || Number(item.value) < 0) errors.push(`${path}.data[${index}] requires a label and non-negative value.`);
  }
}

