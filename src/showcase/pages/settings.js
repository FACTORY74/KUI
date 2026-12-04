export const settingsPage = {
    id:       "settings",
    navLabel: "Settings",
    title:    "Workspace settings",
    subtitle: "CONTROL EXAMPLE / VALIDATED HOST ACTION",
    type:     "page",
    children: [
      {
        type:  "panel",
        title: "Notification preferences",
        children: [
          {
            type:         "form",
            submitAction: "settings.save",
            submitLabel:  "Save preferences",
            fields: [
              { name: "displayName", label: "DISPLAY NAME", value: "$operator" },
              { name: "endpoint",    label: "REST GATEWAY", value: "https://api.example.test", type: "url" },
              { name: "alerts",      label: "Send alerts", control: "checkbox", value: true },
              { name: "reviewDate",  label: "NEXT REVIEW", control: "datePicker", value: "2026-12-18" }
            ]
          }
        ]
      },
      {
        type:  "panel",
        title: "Layout and data defaults",
        children: [
          {
            type:  "fieldRow",
            label: "Workspace controls",
            fields: [
              {
                name:    "startPage",
                label:   "START PAGE",
                size:    "standard",
                control: "select",
                value:   "Workspace",
                options: ["Workspace", "Customers", "Calendar"]
              },
              {
                name:    "density",
                label:   "DENSITY",
                size:    "standard",
                control: "select",
                value:   "Compact",
                options: ["Comfortable", "Compact", "Dense"]
              },
              {
                name:     "pageSize",
                label:    "PAGE SIZE",
                size:     "compact",
                control:  "numberStepper",
                id:       "page-size",
                value:    25,
                min:      10,
                max:      100,
                step:     5,
                onChange: "settings.pageSize"
              },
              {
                name:     "refreshInterval",
                label:    "REFRESH (MINUTES)",
                size:     "compact",
                control:  "numberStepper",
                id:       "settings-refresh-interval",
                value:    15,
                min:      1,
                max:      60,
                step:     1,
                onChange: "settings.refreshInterval"
              }
            ]
          }
        ]
      }
    ]
  };
