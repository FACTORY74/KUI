import { element } from "./dom.js";
import { chart, colors, legend } from "./chart-shared.js";

function numericItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter((item) => item && typeof item.label === "string" && Number.isFinite(Number(item.value)))
    .map((item) => ({ ...item, value: Math.max(0, Number(item.value)) }));
}

export function renderDonutChart(node) {
  const figure = chart(node, "kui-donut-chart", "Distribution");
  const data   = numericItems(node.data);
  const total  = data.reduce((sum, item) => sum + item.value, 0);
  if (!total) {
    figure.append(element("div", "kui-empty-state", "No chart data."));
    return figure;
  }

  let offset = 0;
  const stops = data.map((item, index) => {
    const start = offset;
    offset += item.value / total * 100;
    return `${colors[index % colors.length]} ${start}% ${offset}%`;
  });
  const ring = element("div", "kui-donut-chart__ring");
  ring.style.background = `conic-gradient(${stops.join(", ")})`;
  ring.setAttribute("role", "img");
  ring.setAttribute("aria-label", node.label ?? `${node.title ?? "Distribution"}: ${data.map((item) => `${item.label} ${item.value}`).join(", ")}`);
  const centre = element("div", "kui-donut-chart__centre");
  centre.append(element("strong", "", String(total)), element("span", "", node.totalLabel ?? "Total"));
  ring.append(centre);
  figure.append(ring, legend(data));
  return figure;
}

export function renderStackedBarChart(node) {
  const figure   = chart(node, "kui-stacked-chart", "Activity");
  const segments = Array.isArray(node.segments) ? node.segments.filter((item) => item && typeof item.label === "string") : [];
  const data     = Array.isArray(node.data) ? node.data.filter((item) => item && typeof item.label === "string" && Array.isArray(item.values)) : [];
  if (!segments.length || !data.length) {
    figure.append(element("div", "kui-empty-state", "No chart data."));
    return figure;
  }

  const totals = data.map((item) => segments.reduce((sum, _, index) => sum + Math.max(0, Number(item.values[index]) || 0), 0));
  const max    = Math.max(1, ...totals);
  const plot   = element("div", "kui-stacked-chart__plot");
  plot.setAttribute("role", "list");
  plot.setAttribute("aria-label", node.label ?? `${node.title ?? "Activity"} stacked bar chart`);
  data.forEach((item, index) => {
    const column = element("div", "kui-stacked-chart__column");
    column.setAttribute("role", "listitem");
    column.setAttribute("aria-label", `${item.label}: ${segments.map((segment, part) => `${segment.label} ${Math.max(0, Number(item.values[part]) || 0)}`).join(", ")}`);
    const track = element("div", "kui-stacked-chart__track");
    const stack = element("div", "kui-stacked-chart__stack");
    stack.style.height = `${totals[index] / max * 100}%`;
    segments.forEach((segment, part) => {
      const value = Math.max(0, Number(item.values[part]) || 0);
      if (!value) return;
      const bar = element("span", "kui-stacked-chart__segment");
      bar.style.flex = String(value);
      bar.style.backgroundColor = colors[part % colors.length];
      stack.append(bar);
    });
    track.append(stack);
    column.append(track, element("span", "kui-stacked-chart__label", item.label));
    plot.append(column);
  });
  figure.append(plot, legend(segments.map((item, index) => ({
    ...item,
    value: data.reduce((sum, entry) => sum + Math.max(0, Number(entry.values[index]) || 0), 0)
  }))));
  return figure;
}


export function renderPieChart(node) {
  const figure = chart(node, "kui-pie-chart", "Distribution");
  const data   = numericItems(node.data);
  const total  = data.reduce((sum, item) => sum + item.value, 0);
  if (!total) {
    figure.append(element("div", "kui-empty-state", "No chart data."));
    return figure;
  }

  const svg = svgElement("svg", {
    viewBox:      "0 0 160 160",
    role:         "img",
    "aria-label": node.label ?? `${node.title ?? "Distribution"} pie chart`
  });
  let angle = -Math.PI / 2;
  if (data.length === 1) {
    const circle = svgElement("circle", { cx: "80", cy: "80", r: "68", fill: colors[0] });
    const title  = svgElement("title");
    title.textContent = `${data[0].label}: ${data[0].value} (100%)`;
    circle.append(title);
    svg.append(circle);
  } else {
    data.forEach((item, index) => {
      const sliceAngle = item.value / total * Math.PI * 2;
      const path = svgElement("path", {
        d:              pieSlicePath(80, 80, 68, angle, angle + sliceAngle),
        fill:           colors[index % colors.length],
        stroke:         "var(--kui-surface)",
        "stroke-width": "2"
      });
      const title = svgElement("title");
      title.textContent = `${item.label}: ${item.value} (${Math.round(item.value / total * 100)}%)`;
      path.append(title);
      svg.append(path);
      angle += sliceAngle;
    });
  }

  figure.append(svg, legend(data));
  return figure;
}

export function renderBarChart(node) {
  const figure = chart(node, "kui-bar-chart", "Values");
  const data   = numericItems(node.data);
  if (!data.length) {
    figure.append(element("div", "kui-empty-state", "No chart data."));
    return figure;
  }

  const maxValue = Math.max(...data.map((item) => item.value), 1);
  const plot     = element("div", "kui-bar-chart__plot");
  plot.setAttribute("role", "list");
  plot.setAttribute("aria-label", node.label ?? `${node.title ?? "Values"} bar chart`);
  data.forEach((item, index) => {
    const row   = element("div", "kui-bar-chart__row");
    const label = element("span", "kui-bar-chart__label", item.label);
    const track = element("span", "kui-bar-chart__track");
    const bar   = element("span", "kui-bar-chart__bar");
    row.setAttribute("role", "listitem");
    track.setAttribute("aria-hidden", "true");
    bar.style.width = `${item.value / maxValue * 100}%`;
    bar.style.backgroundColor = colors[index % colors.length];
    track.append(bar);
    row.append(label, track, element("span", "kui-bar-chart__value", String(item.value)));
    plot.append(row);
  });
  figure.append(plot);
  return figure;
}

function pieSlicePath(cx, cy, radius, startAngle, endAngle) {
  const startX = cx + radius * Math.cos(startAngle);
  const startY = cy + radius * Math.sin(startAngle);
  const endX = cx + radius * Math.cos(endAngle);
  const endY = cy + radius * Math.sin(endAngle);
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${startX} ${startY} A ${radius} ${radius} 0 ${largeArc} 1 ${endX} ${endY} Z`;
}

function svgElement(name, attributes = {}) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) {
    node.setAttribute(key, value);
  }
  return node;
}

