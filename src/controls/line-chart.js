import { element } from "./dom.js";
import { chart, colors, legend } from "./chart-shared.js";

export function renderLineChart(node) {
  const figure = chart(node, "kui-line-chart", "Trend");
  const labels = Array.isArray(node.labels) ? node.labels.map(String) : [];
  const series = (Array.isArray(node.series) ? node.series : [])
    .filter((item) => item && typeof item.label === "string" && Array.isArray(item.values) &&
      item.values.length === labels.length && item.values.every((value) => Number.isFinite(Number(value))));
  if (labels.length < 2 || !series.length) {
    figure.append(element("div", "kui-empty-state", "No chart data."));
    return figure;
  }

  const areaMode   = node.areaMode ?? "none";
  const stacked    = areaMode === "stacked";
  const cumulative = labels.map(() => 0);
  const layers     = series.map((item) => {
    const lower = [...cumulative];
    const upper = item.values.map((value, position) => {
      const next = stacked ? cumulative[position] + Number(value) : Number(value);
      if (stacked) cumulative[position] = next;
      return next;
    });
    return { item, lower, upper };
  });
  const values = layers.flatMap(({ upper }) => upper);
  const min    = stacked ? 0 : Math.min(0, ...values);
  const max    = Math.max(1, ...values);
  const range  = max - min || 1;
  const plot   = element("div", "kui-line-chart__plot");
  const axis   = element("div", "kui-line-chart__axis");
  for (let tick = 4; tick >= 0; tick--) axis.append(element("span", "", String(Math.round(min + range * tick / 4))));
  const canvas = element("div", "kui-line-chart__canvas");
  const svg    = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", node.label ?? `${node.title ?? "Trend"}: ${series.map((item) => `${item.label} ${item.values.join(", ")}`).join("; ")}`);
  const x = (position) => position / (labels.length - 1) * 100;
  const y = (value) => 100 - (value - min) / range * 100;
  const plotted = layers.map(({ item, lower, upper }, index) => ({
    item,
    lower,
    upper,
    color:  colors[index % colors.length],
    points: upper.map((value, position) => [x(position), y(value)])
  }));

  if (areaMode !== "none") plotted.forEach(({ lower, points, color }) => {
    const baseline = stacked ? lower : lower.map(() => 0);
    const bottom   = baseline.map((value, position) => [x(position), y(value)]).reverse();
    const shape    = document.createElementNS("http://www.w3.org/2000/svg", "path");
    shape.setAttribute("d", `M ${[...points, ...bottom].map(([px, py]) => `${px},${py}`).join(" L ")} Z`);
    shape.setAttribute("fill", color);
    shape.setAttribute("class", "kui-line-chart__area");
    svg.append(shape);
  });

  if (node.showDropLines) plotted.forEach(({ points, color }) => points.forEach(([px, py]) => {
    const drop = element("span", "kui-line-chart__drop");
    drop.style.left   = `${px}%`;
    drop.style.height = `${100 - py}%`;
    drop.style.setProperty("--kui-series-color", color);
    drop.setAttribute("aria-hidden", "true");
    canvas.append(drop);
  }));

  plotted.forEach(({ points, color }) => {
    const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    line.setAttribute("points", points.map(([px, py]) => `${px},${py}`).join(" "));
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", color);
    line.setAttribute("stroke-width", "1.3");
    line.setAttribute("vector-effect", "non-scaling-stroke");
    svg.append(line);
  });
  canvas.append(svg);
  if (node.showPoints !== false) plotted.forEach(({ item, upper, points, color }) => points.forEach(([px, py], position) => {
    const point = element("span", "kui-line-chart__point");
    point.style.left   = `${px}%`;
    point.style.bottom = `${100 - py}%`;
    point.style.setProperty("--kui-series-color", color);
    point.title = `${labels[position]} · ${item.label}: ${item.values[position]}${stacked ? ` (total ${upper[position]})` : ""}`;
    point.setAttribute("aria-hidden", "true");
    canvas.append(point);
  }));
  plot.append(axis, canvas);
  const xAxis = element("div", "kui-line-chart__labels");
  labels.forEach((label, index) => {
    const tick = element("span", "", label);
    tick.style.setProperty("--kui-line-label-position", `${x(index)}%`);
    xAxis.append(tick);
  });
  const keys = legend(series.map((item) => ({ label: item.label, value: item.values.at(-1) })));
  figure.append(plot, xAxis, keys);
  return figure;
}

