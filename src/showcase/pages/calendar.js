export const calendarPage = {
    id:       "calendar",
    navLabel: "Calendar",
    title:    "Delivery calendar",
    subtitle: "UI-ONLY EXAMPLE / RESPONSIVE AGENDA",
    type:     "page",
    children: [
      {
        type:     "commandBar",
        children: [
          { type: "button", label: "New delivery", tone: "accent", action: "calendar.create" }
        ]
      },
      {
        type:    "row",
        columns: 2,
        children: [
          {
            type:  "panel",
            title: "Month view",
            children: [{
              type:         "monthCalendar",
              title:        "Delivery dates",
              month:        "2026-12",
              selectedDate: "2026-12-04",
              onSelect:     "calendar.select",
              events: [
                { date: "2026-12-04" },
                { date: "2026-12-09" },
                { date: "2026-12-17" }
              ]
            }]
          },
          {
            type:  "panel",
            title: "Upcoming deliveries",
            children: [
              { type: "notice", tone: "accent",  message: "04 DEC  Architecture review — KUI extension policy" },
              { type: "notice", tone: "info",    message: "09 DEC  Customer API contract review" },
              { type: "notice", tone: "warning", message: "17 DEC  Mobile web accessibility test" }
            ]
          }
        ]
      }
    ]
  };
