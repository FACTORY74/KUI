# KUI

KUI is a standalone local UI application. Other applications register JSON page
definitions and handle named UI events over HTTP. KUI owns the shared shell, standard
controls and baked-in theme; trusted local applications may supply specialised UI
extensions for domain-specific surfaces.

The baked-in theme is inspired by KoreUI's dense dark workbench language: a monospace
interface, square controls, fine borders and a green technical accent. It is intentionally
not skinnable; the style is a KUI contract.
Framed text tags have rounded ends, while action buttons retain square corners.
Text inputs and selects share the same KUI input styling in forms, standalone controls,
and table toolbars.

## Run

Start KUI and the example application in separate terminals:

```text
py -3 kui_server.py
py -3 examples/showcase.py
```

Open <http://127.0.0.1:4173>. Python 3 is required; no packages or build step are needed.
`npm run start` is an alternative way to start KUI. The example registers the original
showcase pages and provides its own callback server. A specific page can be opened with
`?app=showcase&page=controls`.

On Windows, `.\run.cmd` starts KUI and Notepad together. With KUI running,
start each additional example in its own terminal from the repository root.
Keep the terminals open and switch apps using the application picker.

| Example | PowerShell command |
| --- | --- |
| Showcase | `python examples\showcase.py` |
| Notepad | `python examples\notepad\notepad.py` |
| Paint | `python examples\paint\paint.py` |
| Calculator | `python examples\calculator\calculator.py` |
| Chess | `python -m examples.chess.chess` |
| Speech | `python examples\speech\speech.py` |

The application picker includes KUI's own dashboard, showing registered applications,
their health and callback addresses, REST endpoints, and traffic. Its listener form
saves a loopback IPv4 address and port for the next restart in `~/.kui/settings.json`.
`--host` and `--port` override the saved values for the current run.
Use `--app-root APP_ID=PATH` to mount a trusted application's local extension
directory as `/apps/APP_ID/`; for KonX this is
`--app-root konx=C:\Util\GithubRepos\KONX\ui`.

Switching applications retains their workspace state, including unsaved edits, in the
current browser tab. Autosave continues while another application is selected. Reloading
or closing the tab does not preserve that in-memory state; unsaved documents warn before
leaving. An application definition change or disconnection may require confirmation.

Traffic totals include HTTP headers and bodies, but not TCP/IP overhead. Application
totals include AppID-scoped API requests and KUI's callback and health-check requests
while an application is registered; its totals are discarded on disconnection.
Endpoint totals cover KUI API requests. Bandwidth is the bytes completed during the
most recent second, separately for inbound and outbound traffic. Totals reset on KUI
restart and do not include static assets or incomplete requests still in progress.
Dashboard traffic columns keep stable widths as values change; wide tables scroll
horizontally, retaining their position across updates.
The endpoint bandwidth chart shows inbound plus outbound bytes per second for each
endpoint over the last 60 completed one-second buckets. History is kept in memory
while KUI runs; earlier buckets are zero after startup and history resets on restart.

KUI writes request and error logs to `~/.kui/logs/kui.log` rather than the console.
Logs rotate at 5 MiB, retaining up to five older files. `--data-dir` also changes the
parent directory for the `logs` folder.

KUI listens only on IPv4 loopback addresses; there is **no authentication**. Any local process can
read, register, replace or remove applications and trigger their actions. Use it only in
a trusted local environment. The API rejects browser requests from other origins, but
this does not protect against local processes.

## What is implemented

- A responsive shell with product navigation, a contextual app bar and status strip.
- Shared page, panel, toolbar, button, square icon button, metric, table, tag, notice,
  inline-control row, integer stepper, progress indicator, pie chart, bar chart, file
  explorer, resizable split view, styled confirmation dialog and form primitives.
- Versioned JSON application definitions, named actions and resource bindings.
- A separate example application for home, customers, calendar, files, dialogs, settings
  and controls, with callbacks and simulated resource states.

The Customers page includes an **Inspect** button on each table row. It demonstrates
receiving the clicked customer in a callback and displays the customer's name as feedback.

The Control lab includes a Wikipedia-style `wikiContent` example with structured text,
links, a list, a table and an accessible MathML formula.

### Notepad example

With KUI running, start the separate plain-text editor:

```text
py -3 examples\notepad\notepad.py
py -3 examples\notepad\notepad.py --directory "C:\path\to\folder"
```

The explorer starts in the current folder unless `--directory` is supplied. Open a file
by selecting it; Close file clears the editor, Save writes it back, and Bullets, Indent
and Outdent edit selected lines. Indent adds four spaces; Outdent removes up to four
spaces or one leading tab. Use Tab or Ctrl+] to indent, and Shift+Tab or Ctrl+[ to
outdent, for the selected lines or the current line.
Close is available when a file is open; Save is available when that file has unsaved changes.
Drag the divider or use its arrow keys to resize the file explorer.
Choose folder opens KUI's folder selector; browse with Up and the folder list, or enter
an absolute path and press Enter. On Windows, Up from a drive root opens the available local drives.
Selecting a different folder closes the current file
after confirmation if it has unsaved changes.
Insert date and Insert time add the local date (`YYYY-MM-DD`) or 24-hour time (`HH:MM:SS`)
at the cursor, replacing any selection.
Wrap text toggles line wrapping; wrapping is off initially. Standard text editing
shortcuts work in the editor, including undo for toolbar edits.
Autosave defaults to Off and runs after 5 seconds, 1 minute or 10 minutes without an edit.
Closing or switching files or applications with unsaved edits requires confirmation.

The example edits UTF-8, Windows-1252 and BOM-marked UTF-16 files up to 1 MiB,
preserving their encoding and consistent line endings. Binary files, mixed line endings,
file paths outside the chosen folder, and externally changed files are rejected rather than
overwritten. Symbolic links are not listed. This is a local service on port 4175;
as with KUI, use it only in a trusted local environment. Start KUI before the example;
restart the example to register it again after KUI restarts.
Notepad registers a `documentEditor` through the KUI API and provides file callbacks;
the editor's interface and styling are supplied by KUI and are available to other applications.

### Paint example

With KUI running, start the local image editor:

```text
py -3 examples\paint\paint.py
py -3 examples\paint\paint.py --directory "C:\path\to\images"
```

Paint uses the same folder-oriented file panel as Notepad, filtering it to PNG, JPEG,
WebP and BMP images. Open an image from the panel or choose another folder. The canvas
provides pencil, eraser, fill, colour picker, line, rectangle and ellipse tools;
stroke size and foreground/canvas colours; undo/redo; clear; horizontal and vertical
flip; resize; save back to the opened image; and PNG export.
Text can be placed on the canvas, and layers can be added, selected, reordered, hidden and deleted.
Hold Shift while drawing a rectangle or ellipse to constrain it to a square or circle.
Use the selection tool to drag a rectangular region, move it on the active layer, cut
and paste it within Paint, or export the selected region as PNG. Layers are flattened
when saving or exporting an image and are not restored when the image is reopened.
Browser canvas encoding means BMP source files save as PNG data; use Export PNG when you want an unambiguous
filename and format. Images are limited to 5 MiB and 4096 pixels in either dimension.
This local service uses port 4178.

### Calculator example

With KUI running, start the Windows Calculator-inspired example:

```text
py -3 examples\calculator\calculator.py
```

It provides Standard, Scientific, and Programmer modes. Standard and Scientific modes
support keyboard input, arithmetic history, memory, parentheses, powers, roots,
factorials, trigonometry and degree/radian/grad angle units. Programmer mode includes
hexadecimal, decimal, octal and binary input; 64-, 32-, 16- and 8-bit words; bitwise
operations, shifts, and a clickable bit display. The example is self-contained and has
no extra Python packages.

### Speech example

Start Ollama on this PC and run `ollama pull lfm3-audio` once. With KUI running,
run `python examples\speech\speech.py` and open [Speech](http://127.0.0.1:4173/?app=speech)
in Edge or Chrome. The example uses port 4179 for KUI health checks. The browser
sends recordings and submitted text directly to Ollama at `127.0.0.1:11434`.

* Choose **Listen** to record first and transcribe on stop. Choose **ListenLive**
  for a draft that updates as you speak, roughly every 1.5 seconds when Ollama
  keeps up. **Stop live** makes a final pass over the recording. Both modes stop
  after 60 seconds. **Open WAV** transcribes an existing file.
* Edit the transcript and select **Use for speech** to replace the text in the
  second box. You can also type there directly. Choose a voice and **Submit & play**.
* **Load model** keeps the model in memory without an idle timeout. Transcription
  and synthesis also load it automatically. Use **Unload model** to release it
  before leaving. Closing the tab leaves the model loaded in Ollama.

### Chess example

The Chess example demonstrates an application-owned graphic board, keyboard-accessible
click-to-move, drag/drop, SVG piece assets, local clocks and game setup. It uses
the `chess` package for legal moves and game outcomes.

The requirements select `chess` 2.0.0 on Python 3.11+ and 1.11.2 on Python 3.8–3.10.
If your environment already has the old `python-chess` package, use a fresh virtual
environment for 2.0.0. The old package requires `chess` below 2.0.

With the environment active, install the dependency and start Chess after KUI:

```text
python -m pip install -r examples\chess\requirements.txt
python -m examples.chess.chess
```

Under **Game setup**, adjust **Computer Elo (approx.)** and select **Start new game**.
After a win, press **+** once for a 50-point increase. The computer's player strip
shows the current setting. **Reset** keeps the current game's strength, colour
and time limit.

| Practice target | Opponent | Playing style |
| --- | --- | --- |
| 500 | Beginner | Original single-move scoring |
| 900 | Casual | Checks your next reply |
| 1200 | Club (default) | Searches deeper and follows exchanges |
| 1500 | Strong | Searches for up to two seconds per move |

These estimates have no calibration against rated players. Between targets, each
step increases the chance of using the stronger search on each move. Thinking
time counts against the computer's clock.

The **Move log** shows White and Black side by side in standard algebraic notation.
It highlights the latest move and follows the board when you undo. **Copy moves**
copies the numbered sequence, player colours and computer setting for review.
Copy before resetting or starting another game to keep a record.

See [the Chess architecture](examples/chess/architecture.md) for the control and host boundaries.

`kui_server.py` starts the KUI application; `kui_service/` separates the HTTP API,
contract checks, in-memory application state and callback transport. `src/application.js` manages
application selection and synchronization, and `src/application-api.js` handles HTTP
and event serialization. `src/kui.js` manages the workspace lifecycle;
`src/workspace-renderers.js` assembles its controls. The versioned
`src/control-manifest.json` provides shared control and field properties; the registry
maps controls to renderers and validators. `src/schema.js` walks definitions and checks
their structure and named references. `src/shell.js` renders the shared workspace chrome. Controls live under
`src/controls/`, with the line chart in its own module and shared chart helpers in
`chart-shared.js`. Control CSS is grouped by responsibility under `src/styles/`, and
the baked-in visual values live in `src/styles/tokens.css`. The separate
`examples/showcase.json`, `examples/pages/` and `examples/showcase.py` provide the
example configuration, individual pages and callback service.

Form submissions use native required-field validation and pass a `values` object to the
registered submit action. Page validation checks nested field controls, action names,
resource names, row layouts and split-pane definitions before rendering.

## Application API

Applications register or replace a definition with `PUT /api/apps/{appId}`. AppIDs use
letters, digits, `.`, `_` or `-` and start with a letter or digit. The JSON body is:

```json
{
  "schemaVersion": 1,
  "name": "Example",
  "callbackUrl": "http://127.0.0.1:4174/events",
  "actions": ["refresh"],
  "model": { "resources": {} },
  "pages": [{
    "type": "page", "id": "home", "title": "Home",
    "children": [{ "type": "button", "id": "refresh-button", "label": "Refresh", "action": "refresh" }]
  }]
}
```

For a specialised local UI surface, add a `uiExtension` declaration. Its module must
live under `/examples/<name>/`, and its control-property lists are checked against the
loaded module before KUI creates the workspace. See [UI extensions](docs/ui-extensions.md)
for the module API and a complete boundary description.

```json
"uiExtension": {
  "module": "/examples/example/example-ui.js",
  "controls": {
    "exampleBoard": { "properties": ["label", "items", "onMove"] }
  }
}
```

Every control and form field requires a unique `id` within the application; pages have
unique page IDs. Actions must be listed in `actions`. KUI rejects unknown standard
controls, unknown properties and unsupported schema versions. Date picker bounds and
values and table row-link URLs are checked at registration as well as rendering; other
specialised control constraints are checked when rendering, and errors are displayed in KUI. New drawing types
must use a [trusted local UI extension](docs/ui-extensions.md).

Table columns can render row-specific links or action buttons; see
[table row links and actions](architecture.md#table-row-links-and-actions).

`GET /api/apps` lists connected applications with a monotonically increasing `revision`; `GET /api/apps/{appId}` retrieves a
connected application's definition; `DELETE /api/apps/{appId}` unregisters it.
Definition reads include an `ETag` based on that revision and honour `If-None-Match`, so
clients can poll the small application list without repeatedly transferring unchanged definitions.
Definitions and models exist only in memory while registered. KUI checks for registration
and model changes while open. `PUT` replaces the complete definition.
Applications must register on startup and register again after KUI restarts or removes
them; KUI does not discover or reconnect applications itself. Any legacy
`~/.kui/applications.json` is ignored and left untouched.
`GET /api/system/status` provides dashboard status and traffic, while
`PUT /api/system/settings` saves `{ "host": "127.0.0.1", "port": 4173 }` for restart.
The status response also includes the KUI `version` from `src/version.py`.
The status response's `traffic.endpointHistory` maps each endpoint to 60 total-byte
counts, ordered oldest to newest, for the most recent completed one-second buckets.

KUI checks the registered callback URL with `HEAD` once per second; a successful
response must have a 2xx status. Applications must implement this health check as
well as the event `POST`. After three consecutive failed checks KUI removes the
application and its in-memory model, and stops checking it. It returns only when
the application registers again. The browser refreshes its
application list once per second, so it may take up to an additional second to
reflect a health change. The example callback implements `HEAD /events`.

When a named action runs, KUI sends JSON to the registered callback URL with `appId`,
`pageId`, `controlId`, `action` and event-specific data such as `value`, `values`,
`date` or `item`. An action can specify `valueRefs` to include a `controlValues`
snapshot keyed by the IDs of selected same-page inputs or selectable tables. Invalid,
disabled or unavailable referenced values prevent the action; confirmation captures
the values before opening. See [the interaction guide](architecture.md#working-with-multiple-values)
for supported controls, selection and a complete domain-management example.
The callback must return a JSON object; optional `message` and
`state` show feedback. An optional `model` replaces the complete in-memory model.
Callback URLs must use HTTP on `127.0.0.1` with an explicit port. Callback errors are
shown in KUI. File values are objects with `name`, `type`, `size` and `contentBase64`;
requests and callback responses are limited to 8 MiB.

For a focused update, a callback may return `modelPatch` instead of `model`. KUI applies
the object-only JSON Merge Patch recursively; `null` removes a key and arrays replace as
whole values. A callback must return one of `model` or `modelPatch`, not both.

Buttons and icon buttons can include a JSON `payload` object whose fields are included
in the event. `action`, `model`, `pageId`, `controlId` and `appId` are reserved.
Do not use `payload.controlValues` when `valueRefs` is present.
Standard application definitions cannot supply CSS, classes or executable UI code. A
trusted local `uiExtension` is the explicit exception for a domain-specific renderer;
see [UI extensions](docs/ui-extensions.md). It is not a remote-plugin facility.

## Dense controls and icons

Choose an icon by name from the [icon catalogue](docs/icons.md); applications do not
need asset paths or filenames. KUI colours icons to match the baked-in green control
language. Use an `iconButton` with a descriptive `label`; KUI renders it as a square
button and uses the label for both the accessible name and tooltip.

Use `controlRow` when controls should share a line and wrap cleanly on small screens.
The standard `numberStepper` is an integer-only `minus | value | plus` control with
square end buttons, bounds, step size and an optional named action.
Use it for numeric input in pages, forms and field rows. Native numeric input types
are rejected by the application contract; styling and controls belong in KUI.

Dashboard definitions can use `pieChart` and `barChart` nodes with labelled numeric
data, and `progress` nodes with a value and optional maximum. Pie charts use responsive
SVG and text legends; bar charts use responsive rows with accessible labels.
Horizontal and vertical bars share a fixed 24px thickness set by KUI. The Home
showcase uses the horizontal and stacked vertical charts; `progress` remains a
separate control for completion against a target.

Additional dashboard controls use the same baked-in palette: `donutChart` takes the
same `data` as `pieChart` plus an optional `totalLabel`; `lineChart` takes `labels`
and a `series` array of `{ label, values }` (or a `$` model binding to that array);
`stackedBarChart` takes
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
`{ date, pageId, controlId, appId }` when a date is selected. The Home and Calendar pages show
the chart and calendar controls.

Run `py -3 tools/check.py` before shipping changes. It checks the control registry,
relative imports and literal colours outside the token source. If Node is installed,
it also checks every JavaScript module's syntax. Page definitions reject unknown
properties, including custom colours, classes and inline styles.
Run `py -3 tools/browser-check.py` for the automated desktop and narrow browser tests;
it starts its own temporary local server and requires Edge, Chrome or Chromium.
The browser checks cover both control contracts and the example application's HTTP
callbacks at desktop and narrow widths. Run the following for API and settings checks:

```text
py -3 -m unittest discover -s tests -p test_application.py
```

Run `npm run test:all` to execute the API and browser suites together.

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

See [architecture.md](architecture.md) for the application boundaries and future work.
