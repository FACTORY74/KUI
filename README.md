# KUI

KUI is a small, dependency-free foundation for a shared customer Web UI. It currently
contains a runnable, Office-inspired UI-only showcase and a deliberately constrained
declarative renderer.

The baked-in theme is inspired by KoreUI's dense dark workbench language: a monospace
interface, square controls, fine borders and a green technical accent. It is intentionally
not skinnable; the style is a KUI contract.
Framed text tags have rounded ends, while action buttons retain square corners.
Text inputs and selects share the same KUI input styling in forms, standalone controls,
and table toolbars.

## Run

```text
py -3 -m http.server 4173
```

Then open <http://localhost:4173>. The command uses Python's built-in static server, so
Python 3 must be available. No package installation or build step is required. Where
Node/npm is installed, `npm run start` provides the equivalent command.
Showcase pages can be opened directly with `?page=home`, `?page=calendar`, or another
page ID, which also makes each example easy to inspect independently.

## What is implemented

- A responsive shell with product navigation, a contextual app bar and status strip.
- Shared page, panel, toolbar, button, square icon button, metric, table, tag, notice,
  inline-control row, integer stepper, progress indicator, pie chart, bar chart, file
  explorer, resizable split view, styled confirmation dialog and form primitives.
- A safe JSON-compatible page definition format with validation and action/resource
  registries. Definitions name actions and resources; they never contain executable code
  or REST URLs.
- A UI-only productivity showcase for home, customers, calendar, files, dialogs and settings.
- Toast feedback and simulated REST provider states, including a deliberate offline
  failure path.

The Control lab includes a Wikipedia-style `wikiContent` example with structured text,
links, a list, a table and an accessible MathML formula.

`src/kui.js` is the public browser runtime entry point. `src/control-registry.js`
keeps each node's allowed properties, renderer selection and specialised validation
together; `src/schema.js` walks definitions and checks their structure and named host
references. `src/shell.js` renders the shared workspace chrome. Controls live under
`src/controls/`, with the line chart in its own module and shared chart helpers in
`chart-shared.js`. Control CSS is grouped by responsibility under `src/styles/`, and
the baked-in visual values live in `src/styles/tokens.css`. Customer applications supply page
definitions, a host-owned model and named action functions to `createKuiWorkspace()`.
The included `src/showcase/` pages, model and actions form an example host application,
not part of the runtime.

Form submissions use native required-field validation and pass a `values` object to the
registered submit action. Page validation checks nested field controls, action names,
resource names, row layouts and split-pane definitions before rendering.

## Host contract and custom controls

Pass `customControls` to `createKuiWorkspace()` to register application-owned controls:

```js
const customControls = {
  graph: {
    validate: (props) => typeof props.label === "string" ? [] : ["label must be text"],
    mount: ({ root, props, model, pageId, invokeAction }) => {
      const content = document.createElement("div");
      content.textContent = props.label;
      root.append(content);
      return () => { /* release application-owned listeners and resources */ };
    }
  }
};

const page = {
  type: "page", id: "graph", title: "Graph",
  children: [{ type: "custom", control: "graph", props: { label: "Graph view" } }]
};
```

`validate` must return an array of error strings. Props must be JSON-compatible.
`mount` is called synchronously after its host is connected, receives a ShadowRoot and
returns an optional synchronous cleanup function. KUI calls cleanup before refresh,
navigation and destruction. The shadow tree inherits KUI tokens but not KUI component
CSS; custom controls own their scoped styles, accessibility and any custom state.
Shadow DOM isolates styling, not trusted application JavaScript. Actions can be invoked
with `invokeAction(name, payload)`; `action`, `model` and `pageId` are reserved payload
keys. The host must register every action it calls.

The workspace provides `navigate(pageId)`, `refresh()`, `resetState(pageId?)`,
`showToast(message, tone)` and `destroy()`. Input values, file selections and table
filters are retained in memory per page and definition across refresh and navigation,
until reset or destruction. Definitions must not reuse the same control object within a
page. Destroy a workspace before reusing its root. Custom controls retain their own state
through the host model. Invalid page IDs,
definitions and table resources are reported explicitly. A ready table resource requires
an `items` array of objects. Action handlers may return nothing for no feedback, or
`{ message, state }` for a toast; thrown errors are reported as failures. Custom-control
`invokeAction` resolves to the handler result, or `{ state: "danger", message }` when an
action fails or is unregistered.

## Dense controls and icons

The approved icon pack imported from KoreUI is stored directly under `assets/icons/`,
together with the original provenance manifest. KUI loads the icons as images and
colours them to match the baked-in green control language. Use an `iconButton` with a
descriptive `label`; KUI renders it as a square button and uses the label for both the
accessible name and tooltip.

Use `controlRow` when controls should share a line and wrap cleanly on small screens.
The standard `numberStepper` is an integer-only `minus | value | plus` control with
square end buttons, bounds, step size and an optional named host callback:

```js
{
  type:  "controlRow",
  label: "Dense editing controls",
  children: [
    {
      type:   "iconButton",
      icon:   "refresh-cw-alt",
      label:  "Refresh data",
      action: "resource.refresh"
    },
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
}
```

The optional `workspace.iconBaseUrl` setting lets packaged host applications provide a
different public URL for the imported icon assets.

Dashboard definitions can use `pieChart` and `barChart` nodes with labelled numeric
data, and `progress` nodes with a value and optional maximum. Pie charts use responsive
SVG and text legends; bar charts use responsive rows with accessible labels.
Horizontal and vertical bars share a fixed 24px thickness set by KUI. The Home
showcase uses the horizontal and stacked vertical charts; `progress` remains a
separate control for completion against a target.

Additional dashboard controls use the same baked-in palette: `donutChart` takes the
same `data` as `pieChart` plus an optional `totalLabel`; `lineChart` takes `labels`
and a `series` array of `{ label, values }`; `stackedBarChart` takes
`segments` (`{ label }`) and `data` (`{ label, values }`). Values in each
series or stack correspond to labels or segments by position. Line charts show
data point nodes by default (`showPoints: false` hides them). Set
`showDropLines: true` for dotted guides from each point to the X axis.
`areaMode` is `"none"` by default, `"individual"` to fill each series to zero,
or `"stacked"` to compound non-negative series into stacked areas and totals.
These options use the shared palette; definitions cannot supply colours.
`monthCalendar` takes
an optional ISO `month`, `selectedDate`, and `events` (`{ date }` items). Its month
buttons and Today button work locally; `onSelect` names a host action receiving
`{ date, pageId, model }` when a date is selected. The Home and Calendar pages show
the chart and calendar controls.

Run `py -3 tools/check.py` before shipping changes. It checks the control registry,
relative imports and literal colours outside the token source. If Node is installed,
it also checks every JavaScript module's syntax. Page definitions reject unknown
properties, including custom colours, classes and inline styles.
Run `py -3 tools/browser-check.py` for the automated desktop and narrow browser tests;
it starts its own temporary local server and requires Edge, Chrome or Chromium.
Open <http://localhost:4173/tests/smoke.html> to exercise schema style rejection,
line chart modes, calendar navigation and selection, explorer expansion, split view
keyboard resizing, responsive layout, file selection, and modal confirmation in a
browser. Run it at both desktop and narrow viewport widths.
Consuming projects can run `py -3 tools/check.py --consumer PATH` in their CI to flag
CSS rules that target `.kui-*` classes or redefine `--kui-*` tokens. Host applications
should compose KUI nodes and use named actions rather than override KUI's markup or CSS.

Use `splitView` with labelled pane definitions to create a draggable workspace. Its
separators support pointer dragging and arrow-key resizing. A `fileExplorer` node renders
a nested, expandable tree with arrow-key, Home/End and Enter/Space navigation, then sends
selected items to a named host action. Split views stack on narrow screens and their
separators resize with pointer or keyboard input. The Files showcase page demonstrates
both controls together.

Add a `confirm` object to a button or icon-button definition when the user must approve
an action first. KUI shows its native accessible modal dialog in the baked-in style;
Cancel and Escape leave the host action untouched.
The Dialogs showcase page contains standard, informational, warning and destructive
confirmation examples.

Use `fieldRow` for labelled controls that should share a line. Every field label is
above its own control. Fields pack to their semantic size and wrap as the page narrows;
they are not forced into equal-width grid columns. Use `size: "standard"`,
`size: "wide"`, or `size: "compact"` to express the intended space for each field.

`numberStepper` controls are intrinsically compact: they default to a four-digit display
width and never stretch to fill their grid column. Set `digits` from `1` to `4` where a
narrower value is appropriate.

## Checks

```text
npm run check
```

This parses the JavaScript files when Node/npm is available.

The next implementation increment should split `src/kui.js` into published core and web
adapter packages, then add JSON Schema validation and OpenAPI-generated host clients as
described in [architecture.md](architecture.md).
