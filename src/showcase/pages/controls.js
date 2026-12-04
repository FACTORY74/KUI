export const controlsPage = {
  type:     "page",
  id:       "controls",
  navLabel: "Controls",
  title:    "Control lab",
  subtitle: "INPUTS / NAVIGATION / FEEDBACK",
  children: [
    {
      type:  "breadcrumb",
      items: [{ label: "Workspace", pageId: "home" }, { label: "Control lab" }]
    },
    {
      type:     "row",
      columns: 2,
      children: [
        {
          type:  "panel",
          title: "Text and choices",
          children: [
            { type: "textField", id: "project-name", label: "PROJECT NAME", value: "KUI pilot", onChange: "controls.changed" },
            { type: "select", id: "priority", label: "PRIORITY", value: "Normal", options: ["Low", "Normal", "High"], onChange: "controls.changed" },
            { type: "searchField", id: "lookup", label: "SEARCH", placeholder: "Search projects", onSearch: "controls.search" },
            { type: "searchableSelect", id: "owner", label: "OWNER", options: ["A. Watson", "M. Chen", "S. Ortiz", "J. Singh"], onChange: "controls.changed" }
          ]
        },
        {
          type:  "panel",
          title: "Decisions",
          children: [
            { type: "checkbox", id: "notify", label: "Send notifications", value: true, onChange: "controls.changed" },
            { type: "switch", id: "offline", label: "Offline cache", value: false, onChange: "controls.changed" },
            { type: "radioGroup", id: "view", label: "DEFAULT VIEW", value: "List", options: ["List", "Board", "Calendar"], onChange: "controls.changed" },
            { type: "datePicker", id: "deadline", label: "DEADLINE", value: "2026-12-18", onChange: "controls.changed" }
          ]
        }
      ]
    },
    {
      type:     "row",
      columns: 2,
      children: [
        {
          type:  "panel",
          title: "Files and actions",
          children: [
            { type: "filePicker", label: "ATTACH FILES", multiple: true, onUpload: "controls.upload" },
            { type: "menuButton", label: "More actions", items: [
              { label: "Refresh", action: "resource.refresh" },
              { label: "Export", action: "customer.export" }
            ] }
          ]
        },
        {
          type:  "panel",
          title: "Loading states",
          children: [
            { type: "loadingState", label: "Loading records" },
            { type: "loadingState", label: "Loading preview", variant: "skeleton", lines: 3 }
          ]
        }
      ]
    },
    {
      type:  "panel",
      title: "Sections",
      children: [
        {
          type: "tabs",
          label: "Project sections",
          tabs: [
            { id: "overview", label: "Overview", content: { type: "notice", tone: "info", message: "Project overview content." } },
            { id: "activity", label: "Activity", content: { type: "notice", tone: "accent", message: "Recent project activity." } },
            { id: "history", label: "History", content: { type: "notice", tone: "warning", message: "Audit history from the host." } }
          ]
        },
        {
          type:    "disclosure",
          label:   "Advanced details",
          content: { type: "notice", tone: "info", message: "Expanded details use the same KUI content controls." }
        }
      ]
    },
    {
      type:  "panel",
      title: "Wikipedia-style text",
      children: [{
        type:  "wikiContent",
        title: "A guide to the control lab",
        blocks: [
          { kind: "paragraph", content: [
            { text: "The control lab", style: "strong" },
            { text: " demonstrates reusable interface components and their behaviour. This article is an example of structured, Wikipedia-style content." }
          ] },
          { kind: "heading", content: [{ text: "What you can explore" }] },
          { kind: "list", items: [
            [{ text: "Inputs and navigation", style: "em" }, { text: " for collecting and organising information." }],
            [{ text: "Tables and charts for presenting data." }]
          ] },
          { kind: "table", caption: "Example components", columns: ["Component", "Purpose"], rows: [
            [[{ text: "Table" }], [{ text: "Search, filter and sort records" }]],
            [[{ text: "Chart" }], [{ text: "Compare values visually" }]]
          ] },
          { kind: "heading", content: [{ text: "Example formula" }] },
          { kind: "formula", alt: "Average equals total divided by count", expression: {
            tag: "mrow", children: [
              { tag: "mi", text: "average" },
              { tag: "mo", text: "=" },
              { tag: "mfrac", children: [{ tag: "mi", text: "total" }, { tag: "mi", text: "count" }] }
            ]
          } },
          { kind: "paragraph", content: [
            { text: "Read about " },
            { text: "Wikipedia", href: "https://en.wikipedia.org/wiki/Wikipedia" },
            { text: " for more on the encyclopedia format." }
          ] }
        ]
      }]
    }
  ]
};
