export const dialogsPage = {
    id:       "dialogs",
    navLabel: "Dialogs",
    title:    "Modal dialogs",
    subtitle: "NATIVE DIALOG / KUI PRESENTATION",
    type:     "page",
    children: [
      {
        type:  "panel",
        title: "Confirmation patterns",
        children: [
          { type: "notice", tone: "info", message: "Choose a button to preview an accessible modal confirmation. Confirm and cancel outcomes are handled by host actions." },
          {
            type:     "commandBar",
            label:    "Modal dialog examples",
            children: [
              {
                type: "button",
                label: "Standard confirmation",
                action: "dialog.standard",
                confirm: {
                  title: "Continue with this change?",
                  message: "This standard confirmation shows the default KUI modal treatment.",
                  confirmLabel: "Continue",
                  tone: "accent"
                }
              },
              {
                type: "button",
                label: "Information dialog",
                action: "dialog.information",
                confirm: {
                  overline: "INFORMATION",
                  title: "A preview is ready",
                  message: "This dialog presents useful context before the user continues.",
                  confirmLabel: "Got it",
                  tone: "info"
                }
              },
              {
                type: "button",
                label: "Warning confirmation",
                tone: "warning",
                action: "dialog.warning",
                confirm: {
                  overline: "WARNING",
                  title: "Pause before continuing",
                  message: "This action may interrupt a running workflow. Confirm only when ready.",
                  confirmLabel: "Continue anyway",
                  tone: "warning"
                }
              },
              {
                type: "button",
                label: "Destructive confirmation",
                tone: "warning",
                action: "dialog.destructive",
                confirm: {
                  overline: "DESTRUCTIVE ACTION",
                  title: "Remove this draft?",
                  message: "The draft will be removed from this demonstration workspace.",
                  confirmLabel: "Remove draft",
                  tone: "danger"
                }
              }
            ]
          }
        ]
      }
    ]
  };
