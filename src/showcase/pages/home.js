export const homePage = {
    id:       "home",
    navLabel: "Home",
    title:    "Workspace",
    subtitle: "LIVE OVERVIEW / 4 CONNECTED RESOURCES",
    type:     "page",
    children: [
      {
        type:     "commandBar",
        label:    "Workspace commands",
        children: [
          { type: "button", label: "New record",      tone: "accent", action: "record.create" },
          { type: "button", label: "Refresh data",    action: "resource.refresh" },
          {
            type:    "button",
            label:   "Simulate offline",
            tone:    "warning",
            action:  "resource.offline",
            confirm: {
              title:        "Simulate lost connectivity?",
              message:      "The customer resource will enter its offline state until refreshed.",
              confirmLabel: "Simulate offline",
              tone:         "warning"
            }
          }
        ]
      },
      {
        type:    "row",
        columns: 4,
        children: [
          { type: "metric", label: "OPEN TASKS",   value: 18,    detail: "+4 this week" },
          { type: "metric", label: "ACTIVE CLIENTS", value: 42,   detail: "3 require review" },
          { type: "metric", label: "API HEALTH",    value: "99.98%", detail: "Last 30 days" },
          { type: "metric", label: "QUEUE",        value: 7,     detail: "Normal priority" }
        ]
      },
      {
        type:    "row",
        columns: 2,
        children: [
          {
            type:  "panel",
            title: "Recent activity",
            children: [
              { type: "notice", tone: "info",    message: "Customer import completed: 38 records checked against the REST contract." },
              { type: "notice", tone: "success", message: "Invoice workflow has been approved by Billing Platform." },
              { type: "notice", tone: "warning", message: "Two extensions require accessibility review before their expiry date." }
            ]
          },
          {
            type:  "panel",
            title: "Shared UI rules",
            children: [
              {
                type:  "controlRow",
                label: "Dense shared controls",
                children: [
                  { type: "iconButton", icon: "file-plus",      label: "New record",      action: "record.create" },
                  { type: "iconButton", icon: "refresh-cw-alt", label: "Refresh data",    action: "resource.refresh" },
                  { type: "iconButton", icon: "calendar-days",  label: "Go to calendar",  action: "calendar.today" },
                  {
                    type:     "numberStepper",
                    id:       "refresh-interval",
                    label:    "Refresh interval in minutes",
                    value:    6,
                    min:      1,
                    max:      60,
                    step:     1,
                    onChange: "settings.refreshInterval"
                  }
                ]
              },
              { type: "tag", tone: "accent",  label: "TOKEN-ONLY STYLING" },
              { type: "tag", tone: "info",    label: "NAMED REST OPERATIONS" },
              { type: "tag", tone: "warning", label: "REVIEWED EXTENSIONS" }
            ]
          },
          {
            type:        "signaturePanel",
            tone:        "info",
            icon:        "chats",
            overline:    "KUI SERVICE",
            title:       "Customer REST API",
            description: "Shared customer service for records, renewals and delivery workflows.",
            status:      "Running",
            statusTone:  "success",
            statusDetail:"127.0.0.1:29602/api",
            endpoint:    "https://api.example.test/customers",
            actions: [
              { icon: "arrow-right",  label: "Open customer service", action: "service.open" },
              { icon: "circle-check", label: "Check service health",   action: "service.health" },
              { icon: "refresh-cw-alt", label: "Refresh service",       action: "service.refresh" }
            ]
          }
        ]
      },
      {
        type:    "row",
        columns: 2,
        children: [
          {
            type:  "panel",
            title: "Customer mix",
            children: [
              {
                type:  "pieChart",
                title: "Accounts by segment",
                data: [
                  { label: "Enterprise", value: 18 },
                  { label: "Growth",     value: 15 },
                  { label: "Scale",      value: 9 }
                ]
              }
            ]
          },
          {
            type:  "panel",
            title: "Monthly activity",
            children: [
              {
                type:  "barChart",
                title: "API requests / thousands",
                data: [
                  { label: "JUN", value: 42 },
                  { label: "JUL", value: 56 },
                  { label: "AUG", value: 48 },
                  { label: "SEP", value: 73 },
                  { label: "OCT", value: 64 }
                ]
              }
            ]
          }
        ]
      },
      {
        type:  "panel",
        title: "Service trends",
        children: [
          {
            type:   "lineChart",
            title:  "Requests processed / thousands",
            labels: ["JUN", "JUL", "AUG", "SEP", "OCT", "NOV"],
            showDropLines: true,
            areaMode:      "individual",
            series: [
              { label: "Processed", values: [42, 56, 48, 73, 64, 81] },
              { label: "Target",    values: [45, 49, 53, 58, 65, 72] }
            ]
          }
        ]
      },
      {
        type:  "panel",
        title: "Compounded activity",
        children: [{
          type:          "lineChart",
          title:         "Requests by channel / thousands",
          labels:        ["JUN", "JUL", "AUG", "SEP", "OCT", "NOV"],
          areaMode:      "stacked",
          showDropLines: true,
          series: [
            { label: "Web", values: [22, 28, 25, 33, 31, 39] },
            { label: "API", values: [14, 17, 20, 24, 26, 30] },
            { label: "Jobs", values: [6,  8,  7,  9,  11, 12] }
          ]
        }]
      },
      {
        type:    "row",
        columns: 2,
        children: [
          {
            type:  "panel",
            title: "Delivery state",
            children: [{
              type:       "donutChart",
              title:      "Work items by state",
              totalLabel: "Items",
              data: [
                { label: "Complete", value: 25 },
                { label: "Running",  value: 12 },
                { label: "Blocked",  value: 5 }
              ]
            }]
          },
          {
            type:  "panel",
            title: "Daily work",
            children: [{
              type:     "stackedBarChart",
              title:    "Work items / last six days",
              segments: [
                { label: "Done" },
                { label: "Running" },
                { label: "Blocked" }
              ],
              data: [
                { label: "MON", values: [5, 3, 1] },
                { label: "TUE", values: [4, 4, 0] },
                { label: "WED", values: [6, 2, 1] },
                { label: "THU", values: [7, 3, 0] },
                { label: "FRI", values: [5, 4, 2] },
                { label: "SAT", values: [3, 1, 0] }
              ]
            }]
          }
        ]
      }
    ]
  };
