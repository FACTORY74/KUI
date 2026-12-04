export const filesPage = {
    id:       "files",
    navLabel: "Files",
    title:    "Project files",
    subtitle: "RESIZABLE EXPLORER / SPLIT WORKSPACE",
    type:     "page",
    children: [
      {
        type:      "splitView",
        direction: "horizontal",
        panes: [
          {
            label:   "Project file explorer",
            size:    24,
            content: {
              type:     "fileExplorer",
              title:    "Explorer",
              subtitle: "WORKSPACE / KUI",
              label:    "KUI project files",
              onSelect: "file.open",
              items: [
                {
                  label: "src",
                  expanded: true,
                  children: [
                    { label: "kui.js", active: true },
                    { label: "kui.css" },
                    { label: "showcase.js" }
                  ]
                },
                {
                  label: "assets",
                  expanded: false,
                  children: [
                    { label: "icons" },
                    { label: "fonts" }
                  ]
                },
                { label: "architecture.md" },
                { label: "README.md" }
              ]
            }
          },
          {
            label:   "File preview",
            size:    76,
            content: {
              type:  "panel",
              title: "kui.js",
              children: [
                { type: "notice", tone: "info", message: "Select a file in the explorer. This UI-only preview demonstrates the shared resizable workspace." },
                { type: "tag", tone: "accent", label: "EDITOR PLACEHOLDER" }
              ]
            }
          }
        ]
      }
    ]
  };
