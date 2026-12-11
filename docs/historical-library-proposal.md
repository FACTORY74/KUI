# Historical library-based proposal


Everything below this heading records the earlier library-based proposal. It is not the
current architecture: its embedded host adapters and React-first delivery plans are
superseded by the standalone application. For the implemented local `uiExtension`
contract, see [UI extensions](ui-extensions.md); do not use this proposal as an
integration specification.

### Previous implementation and target

The runnable implementation is a dependency-free browser renderer with one baked-in dark
workbench style. `src/control-registry.js` defines each public node's properties,
renderer selection and specialised validation. `src/schema.js` walks definitions,
`src/kui.js` composes the workspace, and `src/shell.js` renders its chrome. The controls
under `src/controls/` are split by responsibility, with a dedicated line chart and
shared chart helpers. CSS is grouped by control family under `src/styles/`, while
`src/styles/tokens.css` owns colour and spacing values. The showcase under
`src/showcase/` is a host example. `py -3 tools/check.py` checks registration, imports
and literal colours; the browser smoke page checks key interactions at desktop and
narrow widths. Broader accessibility automation remains work for the delivery roadmap.
Applications can register custom controls with validated properties and Shadow DOM
mount/cleanup hooks; the browser runtime also owns workspace teardown and per-page
input state. Shadow DOM is a styling boundary, not a JavaScript security boundary.

The package architecture, TypeScript/React adapter, CLI, generated schemas and release
gates described later in this document are target capabilities, not current features.
KUI has one approved visual style. Customer skinning is outside its contract.

KUI is a **product platform**, not a copied stylesheet. It owns the design language,
component behaviour, composition contracts, quality gates and supported upgrade path.
It must make the approved path faster than bespoke pages, and make visual divergence
deliberate, reviewable, measurable and reversible.

## Architectural decisions

| Decision | Rationale |
| --- | --- |
| Web and mobile web are first-class targets | A responsive, installable web application reaches desktop, tablet and phone without separate UI implementations. |
| The KUI core is renderer-neutral | Schemas, tokens, action contracts and validation work independently of React, Python or a native UI toolkit. |
| TypeScript + React is the reference adapter | It gives the first delivery team a productive implementation without making React part of KUI's public schema. |
| Python services remain host-owned | Python applications expose or consume REST APIs; KUI renders their state and calls named operations, but never owns business rules. |
| REST is contract-first | OpenAPI definitions, generated clients and common error/pagination conventions prevent every project inventing another integration style. |
| Code-first precedes remote configuration | Page definitions live in source control until secure remote authoring and publishing controls exist. |
| Native mobile is an adapter, not a promise | KUI prepares semantic contracts for native implementations but claims parity only after an adapter is certified. |

## Principles

- **Opinionated defaults, deliberate extensions.** Teams get responsive, accessible
  pages with little configuration. Exceptions are explicit and time-bound.
- **Configuration for repetition, code for novelty.** Standard forms, lists, details
  and shells may be declared as data. Specialised workflows use public components or
  approved extensions; a schema must not become a programming language.
- **Contracts before implementations.** Tokens, schemas, REST operations, events and
  adapters are versioned public contracts. Applications never import KUI internals.
- **Accessible and mobile-ready by construction.** Keyboard, touch, screen-reader,
  focus, contrast, localisation and small-screen behaviour are component requirements.
- **One KUI style through tokens.** KUI owns semantic values and component geometry;
  host page definitions cannot supply colours, classes or arbitrary CSS.
- **Host-owned data and authorisation.** KUI displays state and emits intent. The host
  application and its APIs own business decisions, permissions and persistence.
- **Observable composition.** Rendered pages report KUI/schema versions and approved
  extension keys without reporting sensitive application data.

## Scope and non-goals

KUI supplies the application shell, layout primitives, controls, feedback and data
patterns, tokens, schemas, adapter contracts and developer tooling.

KUI does not own Python services, databases, REST endpoint implementations, customer
business rules or API authorisation. UI visibility is never a security control. KUI also
does not promise a pixel-identical native mobile experience before a native adapter is
implemented and certified.

## Platform model

```text
Customer product
  |- Python or other services, REST APIs, business rules and authorisation
  |- OpenAPI contracts and generated API clients
  |- Host state, action handlers and approved page definitions
  `- Web/mobile-web app or future platform adapter
                              |
                              v
KUI adapter boundary
  |- Renderer and component registry for the target platform
  |- Accessibility, responsive layout, focus and gesture implementations
  `- Maps named KUI actions to host operations
                              |
                              v
KUI core (platform-neutral)
  |- JSON Schema validation and page-definition migration
  |- Binding evaluator, action/result contracts and registry interfaces
  |- Token manifests and extension manifests
  `- Shared test fixtures and conformance specifications
                              |
                              v
KUI foundation
  |- Semantic design tokens, icons and content conventions
  |- Component specifications and quality baselines
  `- CLI, lint rules, generators and visual/a11y test tooling
```

The core must not import browser DOM APIs, React, CSS or a visual component package.
An adapter owns rendering. This prevents a React implementation choice from becoming a
requirement for another web framework, a Python-hosted application or native mobile.

### Packages and dependency direction

Use a monorepo for coordinated development and semantically versioned published packages
for consumption. Enforce the listed dependency direction in workspace and release tools.

| Package | Responsibility | May depend on |
| --- | --- | --- |
| `@kui/tokens` | Baked-in token source and generated CSS/JSON/types | nothing |
| `@kui/icons` | Approved icon assets and metadata | `@kui/tokens` |
| `@kui/schema` | Page, action, extension and REST-binding JSON Schemas | nothing |
| `@kui/core` | Validation, migrations, binding evaluator and renderer interfaces | `@kui/schema` |
| `@kui/web-components` | Accessible responsive web controls and application shell | tokens, icons |
| `@kui/react` | React bindings and renderer for web components | core, schema, web components |
| `@kui/rest` | OpenAPI client conventions, operation adapters and test doubles | schema |
| `@kui/cli` | Validation, generation, inspection and migration commands | core, schema |
| `@kui/eslint-config` | Import, styling and page-definition lint rules | tooling only |
| `@kui/testkit` | Fixtures, selectors and accessibility/visual helpers | public KUI packages |
| `@kui/showcase` | UI-only examples, documentation and visual baselines | public KUI packages |

`@kui/web-components` is the initial visual implementation, so non-React web hosts have
a stable integration point. A future native adapter implements the same schema, token
and conformance contracts but does not consume browser components.

## Foundation: tokens, style and content

Tokens own the palette, typography and spacing scale. Component CSS may define fixed
geometry needed by KUI controls. Page definitions cannot supply visual values.
Page padding, row and stack gaps, and panel-body padding and gaps share the single
`--kui-layout-spacing` token at all viewport widths. Control-internal spacing is separate.

```css
:root {
  --kui-bg:                 #0a0d12;
  --kui-surface:            #10151d;
  --kui-text:               #d0d8e5;
  --kui-accent:             #56ef91;
  --kui-layout-spacing:     12px;
  --kui-space-2:            8px;
  --kui-radius:             2px;
  --kui-font:               "Cascadia Mono", "Roboto Mono", Consolas, monospace;
}
```

The current source of truth is `src/styles/tokens.css`. A future structured token source
may generate CSS custom properties, JSON and typed bindings. Literal colours belong only
in the token source; component code uses semantic tokens for colours and shared values.

KUI publishes one token set. Applications cannot substitute a customer theme or alter
component markup, interaction semantics or accessibility thresholds. Changes to the
palette and geometry are reviewed in KUI and released to every consuming project.

All user-facing text is a message key or a host-supplied, localised string. Components
support right-to-left layout, locale-aware dates/numbers, dynamic text expansion and
pluralisation. A component must not depend on an English label's width or word order.

## Component and platform conformance model

Each control has a platform-neutral specification and one or more implementations. The
specification records semantic role, input/output states, keyboard behaviour, touch
behaviour, screen-reader announcements, responsive behaviour and automation hooks.

Every public implementation must provide:

- typed APIs and a JSON-schema representation when it can be declared;
- documented loading, empty, disabled, invalid and error states;
- WCAG 2.2 AA evidence, keyboard tests and appropriate screen-reader verification;
- touch targets, safe-area behaviour and small-screen baselines where applicable;
- dark and forced-colours visual baselines;
- stable `data-kui` and `data-kui-id` hooks on web implementations; and
- unit, interaction, accessibility, responsive and visual-regression coverage.

Initial families are shell/navigation, inputs, actions, data display, feedback and
layout. Ship complex productivity controls—ribbon, spreadsheet-style grid, calendar and
splitter—only after their keyboard, touch and performance contracts are mature.

Components expose intentional variants, for example:

```ts
type ButtonAppearance =
  | "primary"
  | "secondary"
  | "subtle";
```

They do not accept arbitrary padding, font, colour or DOM overrides.

## REST and Python integration

KUI standardises how clients integrate with REST APIs; it does not prescribe whether a
service is Python, .NET, Java or another language. Python services should expose
versioned OpenAPI descriptions alongside their implementation. Python applications
consuming services use generated or contract-validated clients in the same way as web
hosts.

### REST contract rules

- Every endpoint has an OpenAPI operation ID, request/response schemas and examples.
- Generate typed clients for TypeScript and Python from the same contract; hand-written
  HTTP calls need an explicit, reviewed exception.
- Use a common error format based on RFC 9457 Problem Details, including a stable error
  code, correlation ID and field-level validation errors where relevant.
- Adopt one documented pagination model (cursor pagination by default) and shared
  filtering/sorting conventions for collection operations.
- Version APIs compatibly; additive fields are preferred, breaking changes require a
  new version and deprecation window.
- Send credentials, tenancy and correlation context through the host's approved HTTP
  client. UI schemas never contain access tokens, arbitrary URLs or secrets.

The host registers named resource and action providers. A page definition refers to an
operation key, never directly to an HTTP URL. Authentication, retries, offline policy and
service routing therefore remain under host control.

```text
Page definition -> named operation -> host REST provider -> generated client -> API
       |                  |                    |                   |
       `-- loading/error/empty state ----------'                   `-- OpenAPI
```

Each provider returns a normalised state: `idle`, `loading`, `ready`, `empty`,
`validationError`, `failure` or `offline`. It supports cancellation, correlation IDs
and retry metadata. The adapter maps these to consistent KUI feedback components.

Use a backend-for-frontend or API gateway where a mobile/browser app would otherwise
need to combine private services, reshape data excessively or expose unsuitable service
contracts. Do not make the browser orchestrate privileged service-to-service work.

## Declarative page contract

The page definition is JSON-compatible, versioned and validated at build time and
runtime. It describes KUI composition, data bindings and named host operations; it
cannot carry executable JavaScript. Initially definitions live in source control and are
deployed with the host application.

```json
{
  "$schema":        "https://kui.example/schemas/page/v1.json",
  "id":             "customer-list",
  "title":          { "message": "customers.title" },
  "layout": {
    "type":         "page",
    "header": {
      "type":       "commandBar",
      "items": [
        {
          "type":       "button",
          "id":         "newCustomer",
          "label":      { "message": "customers.new" },
          "icon":       "add",
          "appearance": "primary",
          "action":     "customer.create"
        }
      ]
    },
    "content": {
      "type":        "table",
      "id":          "customers",
      "resource":    "customers.search",
      "emptyState":  "customers.empty",
      "columns": [
        { "key": "name",   "header": "customers.column.name",   "sortable": true },
        { "key": "status", "header": "customers.column.status", "cell": "statusBadge" }
      ],
      "onRowInvoke": "customer.open"
    }
  }
}
```

Bindings use a deliberately small, specified expression grammar for path lookup,
boolean logic and basic comparisons. They cannot invoke functions, mutate state, access
globals or interpolate HTML. Maximum nesting, expression length and evaluation cost are
validated to avoid unreliable or abusive definitions.

The schema explicitly models:

- visibility, enabled state and feature availability as presentation rules only;
- loading, empty, error, offline and retry states for every resource-bound node;
- cursor pagination, sort and filter inputs for collection controls;
- controlled form values, synchronous/async validation, dirty state, submission result
  and unsaved-change navigation guard;
- locale message keys and rich text only through a sanitised, dedicated component; and
- responsive choices from a documented set, such as a table becoming a card list.

The host owns domain state. KUI owns only transient UI state such as overlay position,
focus restoration and an input's uncommitted value. Actions receive a typed event and
abort signal, then return the normalised result contract described above.

### Remote definition publishing, later

Remote/CMS delivery is a Phase 4 capability. Before enabling it, provide tenant
isolation, author/publisher roles, approval workflow, immutable revisions, audit trail,
rollback, integrity validation, allow-listed keys, payload limits and staged rollout.
An invalid or unknown future schema version is rejected safely.

## Extension model

Most work uses standard components or declared pages. KUI permits two controlled
extension types:

1. **Composite component.** A reusable composition of public KUI components, registered
   under a namespaced key such as `acme.invoiceSummary` with its own schema and tests.
2. **Custom renderer.** A specialised visual surface, such as geographical planning,
   registered behind an approved schema node. It uses KUI tokens and standard loading,
   error, focus and telemetry semantics; it is not a route for rebuilding basic controls.

Every extension is a versioned package and has a manifest checked in CI:

```json
{
  "key":                  "acme.invoiceSummary",
  "package":              "@acme/kui-invoice-summary",
  "version":              "2.3.0",
  "kuiRange":             "^1.4.0",
  "owner":                "Billing Platform",
  "approvedNodes":        ["acme.invoiceSummary"],
  "securityReview":       "SEC-1427",
  "accessibilityReview":  "A11Y-891",
  "reviewBy":             "2027-06-30",
  "justification":        "Domain-specific tax reconciliation view"
}
```

CI rejects unregistered keys, incompatible versions, expired reviews and missing
evidence. The runtime allows only standard or allow-listed extension keys. Extension
packages are pinned by lockfiles and supply-chain policy; a manifest never fetches code
from an arbitrary URL.

## Enforcing the common UI

Enforcement is layered around an excellent supported path, not merely prohibition.

| Layer | Guardrail | Outcome |
| --- | --- | --- |
| Public APIs | Applications import only published `@kui/*` entry points | No dependence on internals |
| Styling | Lint covers CSS, CSS-in-JS, inline styles, SVG attributes and third-party wrappers; token-source and approved calculation exceptions are explicit | No silent visual bypass |
| Composition | CLI validates schemas, messages, resource/action keys and expression limits | Invalid pages fail before release |
| Registry | Production adapters load only standard or allow-listed nodes | Unreviewed UI cannot silently appear |
| CI | Required unit, interaction, responsive, a11y, visual and REST-contract checks | Regressions are caught consistently |
| Review | CODEOWNERS protects tokens, schemas, core components and extension allow-list | Platform owners review high-impact changes |
| Release | Compatibility tests, lockfile/supply-chain checks and migration reports | Upgrades are predictable |
| Runtime evidence | Privacy-safe version/extension telemetry | Compliance and upgrade status are measurable |

`kui create page`, editor autocomplete, copyable showcase examples, generated REST
stubs and codemods make the compliant path quick. Lint errors state the supported
alternative and offer safe fixes where feasible. There is no global CSS, `!important`
or arbitrary style-override escape hatch in product applications.

## Accessibility, mobile, performance and reliability

KUI targets WCAG 2.2 AA for supported controls and its baked-in style. Automated checks include axe
and keyboard tests; manual checks cover screen-reader announcements and complex patterns
such as grids, menus and dialogs.

The web implementation is mobile-first: responsive layouts use named tokenised
breakpoints, controls meet the agreed touch-target minimum, and components handle safe
areas, virtual keyboards, reduced motion and pointer/keyboard input. Mobile web is
tested on the agreed browser/device matrix, including constrained network and
offline/reconnect scenarios.

Set and enforce budgets for initial JavaScript, CSS, image/icon payload, route load time
and interaction responsiveness. Heavy controls are route- or feature-loaded; the shell,
forms and core navigation remain small. Server-rendered hosts declare whether a route is
SSR, hydrated or client-only, and provide a usable pre-hydration state.

Treat page definitions as untrusted input even when they normally originate in source
control: validate schema, limit nesting/payload size and render registered nodes only.
Use a restrictive Content Security Policy. Escape text by default and permit rich text
only through a sanitised component. Emit structured errors with page/schema/component
identifiers and correlation IDs, never sensitive model values. Section-level error
boundaries prevent one failed extension from blanking the application shell.

Telemetry is opt-in where required, minimised, documented and free of user-entered or
business data. Retention, access and deletion rules follow the host product's privacy
policy.

## Versioning, ownership and change management

KUI uses semantic versioning. Component APIs, schemas, token names, events, selectors,
REST operation conventions and adapter conformance behaviour are public contracts.
Breaking changes require a major release, migration guide and codemod where practical.

The runtime supports the current schema version and one previous major version during a
published migration window. Every release includes a changelog, compatibility matrix,
upgrade guide and visual-diff report.

| Role | Accountable for |
| --- | --- |
| KUI product owner | Roadmap, adoption metrics and prioritisation |
| Design-system owner | Tokens and visual standards |
| Engineering maintainers | Release train, adapters, performance and reliability |
| Accessibility owner | Conformance policy and review evidence |
| API standards owner | OpenAPI conventions, generated clients and REST compatibility |
| Extension review board | Exception approval, expiry and recurring-gap triage |
| Customer project owner | Host integration, API authorisation and timely upgrades |

## Showcase: productivity-suite examples

`@kui/showcase` is documentation, a visual contract and a safe demonstration app. It
uses static data only—no customer services or business logic—and demonstrates familiar
productivity patterns without copying Microsoft branding, icons, labels, layouts or
interaction details.

| Example page | KUI capability demonstrated |
| --- | --- |
| Home / recent documents | Shell, navigation, cards, loading and empty states |
| Document workspace | Command bar, contextual tabs, split buttons, status and dialogs |
| Workbook-style data view | Data grid, formula input, selection, side pane and menus |
| Mail workspace | List-detail layout, search, filters, preview and attachments |
| Calendar | Date navigation, agenda/grid views, forms and reminders |
| Settings | Grouped forms, validation, toggles, confirmation and audit notices |
| Admin users | Table, cursor pagination, bulk actions, permission display and drawers |

Each page links to the exact component API, schema fragment, REST test double and
accessibility notes. It includes density, RTL, touch-target and accessibility
inspection modes. Desktop and mobile screenshots form the visual-regression suite.

## Developer workflow

1. Start with a showcase pattern or run `kui create page`.
2. Define the page in source control with generated schema autocomplete.
3. Generate or consume a contract-validated REST client, then register named host
   resources and actions.
4. Bind page nodes to those named providers and message keys.
5. Run validation, component tests, REST-contract tests, accessibility checks,
   responsive/device tests and visual-regression checks.
6. Submit an extension only with its reviewed manifest and evidence.

```text
kui create page customer-list
kui openapi validate openapi/customer-api.yaml
kui validate src/pages/customer-list.page.json
kui inspect src/pages/customer-list.page.json
kui migrate --from 1 --to 2 src/pages
```

`kui inspect` should report component and extension inventory, schema versions, named REST
operations and token dependencies. It would enable a useful per-project UI audit.

## Delivery roadmap

### Phase 0 — ratify contracts and pilot

Choose the reference web stack, browser/device support matrix, OpenAPI/error/pagination
standards, token source format, owners and a representative pilot product.

### Phase 1 — foundations and standard web UI

Deliver tokens, icons, web shell, layout primitives, common inputs/actions/
feedback, OpenAPI client conventions, documentation, code generators, lint rules and
a11y/visual/REST-contract pipelines. Build standard pages with components, not the
declarative runtime.

### Phase 2 — declarative standard workflows

Deliver the renderer-neutral core, versioned schemas, React adapter, validator and CLI.
Use source-controlled definitions for simple forms, lists and detail pages. Build Home,
Settings and Admin Users showcase pages from schemas.

### Phase 3 — productivity patterns and mobile hardening

Add mature command bars, split panes, complex data patterns and productivity-suite
examples. Validate mobile-web performance, offline behaviour and device accessibility.
Only then define a native-adapter conformance plan if products need it.

### Phase 4 — governed remote composition and broad adoption

Enable remotely published page definitions only after publishing controls are complete.
Pilot migration, publish codemods and make KUI/REST contract validation required CI for
new customer UI work.

## Success measures

- At least 80% of rendered UI nodes in adopting products are standard KUI components.
- No production page contains an unapproved or expired extension.
- Every supported component meets accessibility and visual-baseline gates.
- A standard API-backed data-entry page can be generated, completed and reviewed within
  one working day.
- Median page delivery time, extension count/age, accessibility escape rate,
  visual-regression failure rate and KUI upgrade lag are reported per project.
- Supported mobile-web routes meet agreed payload and interaction performance budgets.
- REST contract-breaking changes are detected in CI before consumer release.

## Decisions to ratify before implementation

1. Confirm the first web stack, target browser/device matrix and whether mobile web is
   sufficient for the first products.
2. Select the OpenAPI generator, RFC 9457 profile and cursor/filter/sort conventions.
3. Select the token source format and build pipeline.
4. Agree the Phase 1 component list, performance budgets and approved extension policy.
5. Name accountable owners and choose the pilot API-backed customer product.
