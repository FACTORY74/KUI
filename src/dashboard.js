import { request } from "./application-api.js";

export const DASHBOARD_ID = "$kui";

const columns = [
  { key: "total", header: "TOTAL" },
  { key: "received", header: "IN TOTAL" },
  { key: "sent", header: "OUT TOTAL" },
  { key: "bandwidth", header: "TOTAL / SEC" },
  { key: "receiveRate", header: "IN / SEC" },
  { key: "sendRate", header: "OUT / SEC" }
];

const historyLabels = Array.from({ length: 60 }, (_, index) =>
  ({ 0: "-60s", 15: "-45s", 30: "-30s", 45: "-15s", 59: "-1s" })[index] ?? ""
);

const pages = [{
  type: "page", id: "kui", navLabel: "Overview", title: "KUI administration",
  subtitle: "APPLICATIONS / API / NETWORK",
  children: [
    { type: "panel", title: "Listener", children: [
      { type: "form", submitAction: "kui.saveSettings", submitLabel: "Save for restart", fields: [
        { name: "host", label: "LISTEN IP (LOOPBACK)", value: "$settings.host", required: true },
        { name: "port", label: "LISTEN PORT", value: "$settings.port", required: true }
      ] },
      { type: "metric", label: "CURRENT LISTENER", value: "$listener", detail: "Changes apply after restarting KUI." }
    ] },
    { type: "panel", title: "Applications", children: [
      { type: "table", label: "Applications", resource: "applications", emptyState: "No applications are registered.",
        columns: [
          { key: "name", header: "APPLICATION" }, { key: "status", header: "STATUS", cell: "tag" },
          { key: "host", header: "CALLBACK IP" }, { key: "port", header: "PORT" },
          { key: "endpoint", header: "CALLBACK ENDPOINT" }, ...columns
        ] }
    ] },
    { type: "panel", title: "KUI REST endpoints", children: [
      { type: "table", label: "KUI REST endpoints", resource: "endpoints", columns: [
        { key: "endpoint", header: "ENDPOINT" }, ...columns
      ] }
    ] },
    { type: "panel", title: "Endpoint bandwidth - last 60 seconds", children: [
      { type: "lineChart", title: "Total bandwidth by endpoint (B/s, completed seconds)",
        labels: historyLabels, series: "$endpointSeries", showPoints: false }
    ] }
  ]
}];

function bytes(value) {
  const units = ["B", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB"];
  let amount = value;
  let unit = 0;
  while (amount >= 1024 && unit < units.length - 1) {
    amount /= 1024;
    unit++;
  }
  return `${unit ? amount.toFixed(1) : amount} ${units[unit]}`;
}

function traffic(value = {}) {
  const received = value.receivedBytes ?? 0;
  const sent = value.sentBytes ?? 0;
  const receiveRate = value.receivedBytesPerSecond ?? 0;
  const sendRate = value.sentBytesPerSecond ?? 0;
  return {
    total: bytes(received + sent),
    received: bytes(received),
    sent: bytes(sent),
    bandwidth: `${bytes(receiveRate + sendRate)}/s`,
    receiveRate: `${bytes(receiveRate)}/s`,
    sendRate: `${bytes(sendRate)}/s`
  };
}

export function dashboardDefinition(status) {
  if (!status.traffic.endpointHistory) {
    throw new Error("Endpoint history is unavailable. Restart KUI to update the server.");
  }
  return {
    schemaVersion: 1, name: "KUI", pages, actions: ["kui.saveSettings"],
    model: {
      settings: status.settings,
      listener: `${status.running.host}:${status.running.port}`,
      endpointSeries: Object.entries(status.traffic.endpointHistory)
        .map(([label, values]) => ({ label, values })),
      resources: {
        applications: { state: "ready", items: status.applications.map((app) => {
          const callback = new URL(app.callbackUrl);
          return {
            name: app.name, status: "Active",
            host: callback.hostname, port: callback.port, endpoint: callback.pathname + callback.search,
            ...traffic(status.traffic.app[app.appId])
          };
        }) },
        endpoints: { state: "ready", items: Object.entries(status.traffic.endpoint)
          .map(([endpoint, totals]) => ({ endpoint, ...traffic(totals) })) }
      }
    }
  };
}

export async function saveSettings({ values }) {
  if (!/^\d+$/.test(values.port)) throw new Error("Port must be an integer from 1 to 65535.");
  await request("/api/system/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ host: values.host.trim(), port: Number(values.port) })
  });
  return { state: "success", message: "Network settings saved. Restart KUI to apply them." };
}
