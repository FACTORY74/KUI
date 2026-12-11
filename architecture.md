# KUI architecture

## Purpose

KUI is the shared user-interface platform for customer products. It provides a coherent,
accessible and branded experience across browser, mobile-web and future platform
adapters, while leaving customer domain logic and services where they belong.

## Current application architecture

KUI is a standalone local application: `kui_server.py` serves the UI and an AppID-scoped
REST API on an IPv4 loopback address. Applications register versioned JSON definitions, data and a
local callback URL. KUI keeps connected registrations and models in memory, renders the declared KUI
controls, and posts events containing the AppID, page ID, control ID, action and event
data to the owning application. Callback results can replace the model and provide
feedback. The browser refreshes registered definitions and data while open.
Application switching keeps each workspace and its controls alive in the current tab,
including unsaved editor state and background autosave. Browser reload or close ends
that in-memory session; editor leave guards still protect unsaved documents. A changed
or disconnected application may need confirmation before its workspace is discarded.
KUI checks callback URLs once per second and removes applications and their models
after three consecutive failed checks. Applications register explicitly on startup;
they must register again after a disconnection or KUI restart. KUI does not discover
or retain offline applications.

The application picker includes a built-in KUI administration dashboard. It shows
application health, callback addresses, REST endpoints and HTTP byte totals with
one-second throughput. The server keeps 60 completed per-endpoint bandwidth buckets
in memory for the dashboard's rolling chart. Listener settings are saved for restart and restricted to
IPv4 loopback addresses until network access and authentication are designed.

The API currently has no authentication and is intended only for a trusted local
environment. Business logic remains in the connected application. KUI owns its shell,
standard visual controls and tokenised theme. A trusted local application may instead
declare a `uiExtension` for a specialised domain surface; the extension owns its custom
controls, assets and scoped stylesheet. This is deliberately not a remote-plugin or
general theming facility. See [UI extensions](docs/ui-extensions.md). The existing
showcase is the separate example application in `examples/showcase.py`, with its
configuration in `examples/showcase.json` and page definitions in `examples/pages/`.
Production extensions stay with their owning application. KUI mounts each one only
when started with `--app-root APP_ID=PATH`, serving it as `/apps/APP_ID/` and requiring
that application to register the matching extension module.

The versioned `src/control-manifest.json` supplies standard-control and field properties
to both the server and browser. The browser registry maps standard controls to renderers
and validators, then merges a registered application's declared extension controls for
that workspace only.
The server checks registration structure and date picker properties; additional
specialised validation runs in the renderer. Page padding,
row and stack gaps, and panel-body padding and gaps share `--kui-layout-spacing`;
control-internal spacing is separate. See [README.md](README.md) for the API and
startup commands.

The `kui_service/` package separates the contract, store, callback transport and HTTP
routes. On the browser side, `src/application-api.js` handles transport and
serialization, `src/application.js` synchronizes registered applications, and
`src/workspace-renderers.js` assembles the renderers used by `src/kui.js`.

## Integrating an application

An application registers a JSON definition with `PUT /api/apps/{appId}` and runs a
local HTTP callback service. The callback URL must accept both health-check `HEAD`
requests and event `POST` requests. KUI owns the standard interface; the application
owns its data, validation rules and domain operations, plus any declared extension UI.
See [README.md](README.md) for the full registration and callback contract,
[UI extensions](docs/ui-extensions.md) for specialised rendering, and
[the showcase](examples/showcase.py) for an example application.

### Icons

Use the `icon` name from the [icon catalogue](docs/icons.md), rather than an asset
path, for `iconButton` controls and signature panels and their actions. KUI resolves
the image internally. Give each icon button a descriptive `label` for its tooltip
and accessible name, independent of the icon's name.

### Control identity and events

- Give every registered control and form field a non-empty `id`, unique across the
  application. Each page also needs its own unique page `id`. IDs are defined in the
  registration JSON; they are not generated from labels or HTML element IDs.
- List action names in the application's `actions` array and associate each action
  with its control, for example a button's `action` or an input's `onChange`. When
  a named action runs, the callback receives `appId`, `pageId`, `controlId` and
  `action`, plus data specific to that event. KUI checks that the action belongs to
  that control on that page.
- `controlId` identifies the control that raised the action. A form submission uses
  the form's ID; a field's `onChange` uses the field's ID. Menu items, panel header
  actions and table row buttons use their owning control's ID.
- A select's `onChange` supplies its selected `value`. A text field's `onChange`
  supplies its value on the browser's change event, not on every keystroke. Local
  interactions and native validation do not necessarily call the application.
  Returned `message` and `state` produce KUI feedback; they are not inline
  per-field validation messages.

### Document editor

`documentEditor` is a rich first-party control with a lazy folder tree, Save, line
formatting, local date and time insertion and an optional idle autosave. These insert
at the cursor or replace the selection, in `YYYY-MM-DD` and 24-hour `HH:MM:SS` format.
The Wrap text button toggles visual line wrapping without changing file contents;
wrapping is disabled initially. Indent adds four spaces per selected line; Outdent
removes up to four leading spaces or one tab. Toolbar edits participate in native text undo.
Define a unique `id`, `label`, `onBrowse`,
`onOpen` and `onSave`; register all three actions. The callbacks receive the editor
control ID and:

- Browse: `path` is the folder's relative path (empty for the root). Return `entries`,
  each with text `name`, text `path` and boolean `directory`.
- Open: `path` identifies a file. Return `document` with its `path`, `text`, and an
  opaque non-empty `version`.
- Save: `path`, `text` and `version` identify the edited content and the version that
  was opened. Verify the version before writing and return the new `version`. Return
  a danger result with a message for errors; failed saves retain unsaved text.

Applications may also register `onBrowseFolders` to enable KUI's folder selector. It
receives `path` (null for the initial folder) and returns `path`, `parent` (null at
the root), and `entries` with `name` and absolute `path` strings. For this option,
root Browse responses must include the current absolute `folder` alongside `entries`.
KUI sends `folder` with subsequent Browse, Open and Save events, so the application
can scope relative file paths independently for each editor. The Notepad example permits all local
folders and exposes local drives above a Windows drive root. The folder is changed
only after a successful Browse, with confirmation before discarding unsaved edits.

The control asks before discarding changes when closing or switching files, warns before leaving
the browser, and provides a workspace leave guard for application switching.
Autosave is off initially and fires after the chosen period without editing. The
separate [notepad example](examples/notepad/notepad.py) shows a local file implementation.
The editor is grouped with KUI's first-party rich controls rather than the rendering
primitives, and its toolbar styling is KUI-owned. It is available to any application
that registers a `documentEditor`; the toolbar colours are not standalone button options.
In the KUI application shell, a page whose only child is a document editor fills the
available window; its file tree and text area scroll independently. The divider between
them uses KUI's split view and supports pointer and arrow-key resizing.

### Working with multiple values

Add `valueRefs` to an action-bearing control to explicitly request a snapshot of
other value controls on the **same page**. When the action is invoked, KUI sends
`controlValues`, an object keyed by control **ID**, alongside the event's usual
fields. Nothing is collected automatically: list only the values the action needs.
The array must be non-empty, contain unique IDs, and reference valid value controls.
Both registration and browser validation check these references.

Supported values are text fields, selects, searchable selects, search fields,
checkboxes, switches, radio groups, date pickers, number steppers, file pickers,
form fields of those types, and tables with `selectionKey`. Text, select, radio,
date and stepper values are strings; checkboxes and switches are booleans. A file
picker yields a file object or `null`, or an array of files when `multiple` is set;
files are serialized as described in the README. A table yields the selected row's
key string. Calendar and file-explorer selections are delivered by their own selection
actions, but cannot currently be referenced as values. A missing, disabled or invalid
referenced control, or a table with no selection, prevents the action and reports
feedback. Required inputs are validated
using their native validation rules. Snapshots are taken before confirmation opens;
cancelling confirmation sends no action.

`valueRefs` works with buttons, icon buttons, form submissions, input change,
search and upload actions, panel header actions, menu and signature-panel actions,
file-explorer selections, calendar selections, table row buttons and selectable-table actions. For menu
items and signature-panel actions an item's `valueRefs` overrides its parent's.
Buttons can also send fixed `payload` fields; `payload.controlValues` is reserved
when using `valueRefs`. Existing form submissions still send `values` keyed by field
**name**, excluding disabled fields, in addition to any `controlValues`. A form
has one `submitAction` and performs native form validation.

For example, register `domain.create`, `domain.rename` and `domain.delete` in
`actions`, provide this model resource:

```json
{
  "resources": {
    "domains": { "state": "ready", "items": [{ "id": "domain-42", "name": "News" }] }
  }
}
```

Then put this panel in the page's `children`:

```json
{
  "type": "panel", "id": "manage-domains", "title": "Manage domains",
  "children": [
    { "type": "table", "id": "domains-table", "label": "Domains",
      "resource": "domains", "selectionKey": "id",
      "columns": [{ "key": "name", "header": "Domain" }] },
    { "type": "textField", "id": "domain-name", "label": "Name", "required": true },
    { "type": "controlRow", "id": "domain-actions", "children": [
      { "type": "button", "id": "domain-create", "label": "Create", "action": "domain.create",
        "valueRefs": ["domain-name"] },
      { "type": "button", "id": "domain-rename", "label": "Rename", "action": "domain.rename",
        "valueRefs": ["domains-table", "domain-name"] },
      { "type": "button", "id": "domain-delete", "label": "Delete", "action": "domain.delete",
        "confirm": "Delete the selected domain?", "valueRefs": ["domains-table"] }
    ] }
  ]
}
```

With `domain-42` selected and `World` entered, Rename sends:

```json
{
  "appId": "example",
  "pageId": "domains",
  "controlId": "domain-rename",
  "action": "domain.rename",
  "controlValues": { "domains-table": "domain-42", "domain-name": "World" }
}
```

Table selection is opt-in. `selectionKey` names a property containing a unique,
non-empty string in every ready resource row. Selecting a row is local unless the
table also names an `onSelect` action, which receives `value` (the key) and `item`
(the row). Selection survives model refreshes while the key remains present, and
clears if the row disappears or the workspace is reset or recreated. Filtering and
paging do not clear it. A loading or unavailable resource cannot supply a selected
value until it becomes ready again.

### Table row links and actions

Tables can include a service link or an action button in each row. For example, with
`model.resources.services` containing:

```json
{
  "state": "ready",
  "items": [{ "id": "svc-1", "name": "Search", "url": "http://127.0.0.1:8080/" }]
}
```

use this table and register `service.inspect` in the application's `actions`:

```json
{
  "type": "table", "id": "services-table", "label": "Services", "resource": "services",
  "columns": [
    { "key": "name", "header": "Service" },
    { "key": "name", "header": "Open", "cell": "link", "hrefKey": "url", "label": "Open" },
    { "key": "id", "header": "Action", "cell": "button", "label": "Inspect", "action": "service.inspect" }
  ]
}
```

The link opens the row's `url` in a new tab without a callback. Set `target` to
`"_self"` to replace the current application tab instead. Every ready row must provide
an absolute HTTP or HTTPS URL without credentials; invalid URLs prevent the table from
being accepted or rendered. A link's `label` is optional and defaults to the column's
value. Row buttons require a `label` and registered `action`, and may
also specify `confirm` and `valueRefs`. Clicking Inspect sends:

```json
{
  "appId": "example", "pageId": "services", "controlId": "services-table",
  "action": "service.inspect", "columnKey": "id", "value": "svc-1",
  "item": { "id": "svc-1", "name": "Search", "url": "http://127.0.0.1:8080/" }
}
```

`controlId` is the table's ID, `columnKey` identifies the column, and `item` is
the clicked row. A button or link does not change table selection or emit `onSelect`.
The application must validate the row and perform its own action.

### Callback ordering

One configured action produces one callback; local selection need not produce one.
A separately configured input `onChange` may also fire as focus leaves the input,
so do not depend on callback ordering: use the button's snapshot. The application
must authorize and validate every operation, preserve associated feeds and articles
on rename, and return or publish an updated model after changes. KUI does not add
these actions to an existing application automatically.

## Historical proposal

The superseded library-based design is retained in [the historical proposal](docs/historical-library-proposal.md).
