# UI extensions

Use a UI extension when an application needs a domain-specific interactive surface that
does not belong in KUI's standard control set. KUI remains responsible for the
workspace, model binding, named actions, lifecycle cleanup and local static delivery;
the application owns its specialised rendering, interaction, assets and styles.

This facility is for trusted, locally developed applications. It is not a remote plugin
or theming mechanism.

## Files

Place the extension alongside its application definition:

```text
examples/example/
  example.py
  example.json
  example-ui.js
  example-ui.css
  assets/
```

KUI serves example extensions from `/examples/<name>/`. A production application may
also have one explicit trusted root, supplied when KUI starts:

```text
python kui_server.py --app-root konx=C:\Util\GithubRepos\KONX\ui
```

That root is served only as `/apps/konx/`; the `konx` application can load modules
from it, while another application cannot. Do not use remote module URLs.

Start KUI first, then register the application with `PUT /api/apps/{appId}` as usual.
The extension declaration is part of that application definition, so restart or
re-register the application after changing its definition. If you change KUI's runtime
or registration contract, restart KUI before registering the application again.

## Application declaration

```json
"uiExtension": {
  "module": "/examples/example/example-ui.js",
  "controls": {
    "exampleBoard": { "properties": ["label", "items", "onMove"] }
  }
}
```

`module` must be `/examples/<name>/<module>.js` or
`/apps/<appId>/<module>.js` for an explicitly mounted local app root. Each custom control must have a unique
camel-case type name that does not replace a KUI standard control. Its `properties`
are the only additional JSON keys allowed on that node. Continue to declare every
action name in the application's top-level `actions` array.

Use a page's generic `"chrome": "minimal"` setting when a specialised surface needs
the compact shell. It removes the top navigation/status chrome without making KUI aware
of any particular application or control type.

## Module API

The module must export `controls`. Its property arrays must exactly match the
application declaration. A control renderer receives the original declarative node and
the generic KUI interaction services it needs.

```js
export const stylesheet = "/examples/example/example-ui.css";
export const workspaceClass = "example-extension";

export const controls = {
  exampleBoard: {
    properties: ["label", "items", "onMove"],
    render(node, { invokeAction, resolveValue, registerCleanup }) {
      const board = document.createElement("section");
      board.className = "example-board";
      const items = resolveValue(node.items) ?? [];
      // Render application-owned DOM. Call invokeAction for named host actions.
      return board;
    }
  }
};
```

Available services are:

- `resolveValue(value)` resolves `$` model bindings.
- `invokeAction(node, extra)` invokes a declared action; pass at least `action` and
  the control `id` in `node`.
- `registerCleanup(callback)` disposes timers, observers or listeners when KUI rerenders
  or destroys the workspace.

Export `stylesheet` to load an extension stylesheet once and `workspaceClass` to scope
that stylesheet to the application's root. Use KUI CSS tokens and preserve keyboard
accessibility, focus indication and responsive layout in the extension.

KUI checks that the module's declared properties match the application definition
before creating the workspace. It validates the normal page/action/model contract as
usual, but application-specific value shapes remain the extension's responsibility.

Extensions are trusted local code. They are suitable for first-party examples and
explicitly mounted local applications, not untrusted remote plugins.
