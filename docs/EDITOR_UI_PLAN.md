# Web Prolog Studio Plan

A plan for a new browser editor UI for Web Prolog. It takes its look
from [Trinity SXML Studio](https://trinity.elfenbenstornet.se/sxml-studio/)
and has the features of the current demonstrator
([`web/demonstrator.html`](../web/demonstrator.html)). The page is called
**Web Prolog Studio** and is served at `/studio`.

> **Status (8 December 2026).** Work started on branch `studio-20261207`.
> Phase 0 is recorded, the phase 1 checklist is drafted with proposed marks
> awaiting agreement, phase 2 has three slices done, the phase 3 shell is
> built, phase 4 is complete (editor, examples, terminal and logger), and
> phase 5 has its four slices done: ACTOR, ISOTOPE and ISOBASE nodes, and the
> node menu with sign-in and Reconnect, and its browser UI tests run against
> the new page (see [Progress](#progress)). The decisions under [Decided](#decided) were made on
> 7 December 2026; the rest are listed under [Open decisions](#open-decisions).

## Starting points

| | Demonstrator | SXML Studio |
|---|---|---|
| Source | `web/demonstrator.html` in this repo (at `a1968eb`) | `sxml-studio/` in `book-project-home` (`~/trinity_homepage`, at `de358c4`) |
| Size | one file, about 12,500 lines, about 420 Vue methods | about 13 classic scripts; `js/app.js` is about 2,300 lines |
| Framework | Vue 3 global build, no bundler; jQuery for jquery.terminal | none: `getElementById`, a local `h()` element helper, manual re-rendering |
| Editor | CodeMirror 5 in an iframe (`/editor_frame`) with a bridge | CodeMirror 5 in the page |
| Runtime | tracked symlinks into the pinned `swi-wasm-node` (`4de94ef`) | copied files from `swi-wasm-node` `a225840` |
| Served by | each node's `/demonstrator` route, or the static build | GitHub Pages, fully static |
| Talks to | the browser node and remote nodes, with sign-in | the browser node only |

The Studio look is in its CSS (`studio-fonts.css`, `studio.css`,
`studio-chrome.css`, `studio-tools.css`, `studio-welcome.css`,
`studio-tour.css`), its icon handling in `js/studio-chrome.js`, and its
preference handling in `js/ui-preferences.js`. None of that depends on a
framework, so it carries over to a Vue page.

## Decided

1. **Vue 3**, using the global build already in `web/vendor/vue.global.prod.js`.
   No bundler and no build step, as in the demonstrator.
2. **The page lives in this repo**, beside `demonstrator.html`. It has to reach
   real nodes, use their sign-in and run the pinned runtime. A page on GitHub
   Pages would face cross-origin and OAuth cookie problems, and its runtime
   copies would drift from the pin.
3. **The two pages coexist.** The demonstrator stays the default and keeps
   working until the new page reaches the parity agreed in phase 1. Replacing
   it is a separate later decision.
4. **Copy Studio's look, not its page logic.** Stylesheets, icons and
   preference handling are copied into this repo with a provenance record.
   Studio's application code is not ported, except for self-contained pieces
   named below.
5. **The runtime comes from the existing symlinks** (`web/vendor/swi-wasm-node.js`,
   `web/swi_wasm_actor_worker.js`, `web/swipl-bundle.js`), never from copies.
6. **Name and path:** Web Prolog Studio, at `/studio`, from `web/studio.html`.
7. **No change to language semantics.** Behaviour belongs to the runtimes and
   nodes. Any observable difference between the two UIs that is intentional is
   recorded in [DEVIATIONS.md](../DEVIATIONS.md).
8. **SXML Studio stays plain JavaScript for now.** It is not ported to Vue
   ahead of time. Web Prolog Studio is built so that SXML Studio can later be
   merged into it; see [Merging SXML Studio later](#merging-sxml-studio-later).

## Demonstrator feature inventory

Taken from the demonstrator's template and methods. Phase 1 turns this into a
checked list with a v1 or later mark for each line.

**Nodes and sign-in**
- Node picker in the header: the browser node, remote SWI nodes and remote
  non-SWI nodes; the current node's address, runtime and version.
- Intro splash with node cards; Discovery Hub link.
- Sign in and sign out per node; admin access probe; Reconnect and Restart.
- Node profile and sandbox mode read from the node's announcement, which caps
  the allowed transport.

**Profiles and transports**
- `actor` over WebSocket sessions, `isotope` over HTTP sessions (with query
  generations, prompt correlation and the 5 December timeout handling) and
  `stateless` over `/call` slices.
- Profile menu; the highest allowed interactive transport per node.

**Editor and workspace**
- Two editor kinds: Web Prolog and SXML (statechart).
- Scratch buffer; Prolog, actor and statechart examples, each marked
  unavailable where the node's profile does not allow it; dirty state.
- Load the buffer into the current session (consult), editor autoload, and
  `src_text(<editor>)` placeholders.
- Web Prolog predicate highlighting and code colouring.

**Tutorials**
- Tutorials shown in a frame, with a bridge for ask, paste, consult, request
  source and external examples; deep links; theme sync.

**Terminal**
- Queries with `$Var` bindings carried between queries; Next, Stop and Abort;
  input prompts answered from the terminal, or in a dialog (below).
- Streaming output, timing lines, answer formatting, pid display with dead pids
  marked, links, predicate highlighting, error detail setting.
- History menu, an examples menu built from the buffer's example queries,
  greeting and system information.
- Statechart trace display for the browser node.

**Logger**
- Protocol logger with per-kind filters, cropping and pretty JSON.

**Help**
- Help panel, the manual, and the intro.

**Settings**
- Theme (System, Light, Dark), typography, code colouring, terminal startup,
  links, predicate highlighting, error detail, pid display, browser runtime
  model, reset to defaults.

**Admin** (also available separately as `web/admin.html`)
- Runtime configuration and limits, live sessions and actors (terminate,
  reclaim), principals, rate-limit reset.

**Layout and other**
- Resizable split, collapsible examples and logger panels, all remembered.
- Interaction reporting (`reportInteraction`: device, time zone, language).

## Studio features to adopt

- Header with brand and the System, Light and Dark mode switch; status bar
  showing engine and node.
- Examples panel on the left; editor in the centre, sharing its pane with the
  terminal where SXML Studio has its diagram; tabbed side panel on the right;
  resizable dividers.
- Document actions: New, Open (file picker), Save and Save As (the File System
  Access API where available, otherwise a download), rename, unsaved marker.
- Recovery of the working document after a reload.
- Find and replace (`js/editor-search.js`, self-contained) and the problems
  strip under the editor.
- Settings for UI font size and weight.
- Welcome dialog and guided tour.
- The input dialog for prompts, as an alternative to answering in the terminal.
- Later: the live SXML diagram (`js/sxml-diagram.js` with ELK) for the SXML
  editor kind, wrapped as a Vue component.

## Design

### Layout

- **Header:** brand, node picker, sign-in state, mode switch, Tour (Help became
  Tour on 14 December 2026; the welcome screen stays in Settings).
- **Left:** Examples and Tutorials, collapsible.
- **Centre:** the editor with document toolbar, Web Prolog / SXML kind, find and
  replace, and a problems strip. The terminal shares the pane, in the place
  of SXML Studio's diagram, with SXML Studio's view switch as Source, Split
  (side by side or stacked) and Terminal, and a divider between editor and
  terminal (decided 8 December 2026). Tabs choose Web Prolog or SXML mode;
  in SXML mode the editor holds a statechart, the diagram takes the
  terminal's place and the terminal moves to the side panel (decided 9
  December 2026; see [SXML mode](#sxml-mode-decided-9-december-2026)).
- **Right:** tabs for the Runner (Web Prolog mode, first; added 14 December
  2026), Logger, Settings and Admin (Admin shown only with admin access).
- **Status bar:** node, runtime, transport and session state.

### Code structure

```
web/studio.html                    page shell and Vue mount point
web/vendor/studio/css/             Studio stylesheets, copied, with PROVENANCE.json
web/vendor/studio/js/components/   Vue components (header, editor, terminal, logger, settings, admin)
web/vendor/wp-client/              shared modules used by both pages (phase 2)
```

Everything except the page itself sits under `web/vendor/`, because `/vendor/`
is the only general asset prefix the nodes serve (see [Serving](#serving)).
Putting new files there needs no upstream route.

Components are classic scripts that register on a global, as Studio's scripts
do. Templates are strings in those scripts. The Vue global build includes the
template compiler, which the demonstrator already relies on for its in-page
template.

Shared modules follow the pattern of `web/vendor/trinity-host.js`: one file,
`module.exports` under Node and a property of the `WPClient` global in the
browser, so the same file serves both pages and Node tests.

### Shared client core

The demonstrator's non-presentation logic moves into `web/vendor/wp-client/`,
roughly one module per area:

- query text: `$Var` handling, `src_text(<editor>)` expansion, comment
  stripping and negation escaping (slice 1, done);
- protocol logger formatting: field order, cropping, pretty JSON, query
  parameters and object literals (slice 2, done), and transport lines
  (slice 3, done);
- pid and answer display: hiding the local node in pids, binding rows and pid
  recognition, with the caller passing which nodes are local (slice 3, done);
- Web Prolog predicate highlighting for CodeMirror, moved from
  `web/editor_frame.html` into `web-prolog-overlay.js` (phase 4, done);
- example curation, profile availability, the examples index and the
  tutorials for each profile: `examples.js` (phase 4, done);

- node announcements, profiles, labels and references: the announced
  profile, auth and sandbox modes, the transport a profile allows, the node's
  Prolog system, sign-in hints, node labels and the local-pid rule, in
  `node-info.js` (phase 5, done); so are the node list and page links
  for the node menu and the sign-in hint in error texts (phase 5, done; the
  sign-in URLs come from `web/vendor/trinity-host.js`);
- the three transports (`actor`, `isotope`, `stateless`), with prompt
  correlation, streaming, cancellation and session retirement. ACTOR is
  `actor-session.js`, ISOTOPE `isotope-session.js` and ISOBASE
  `isobase-session.js` (phase 5): new code that follows the demonstrator's
  WebSocket, ISOTOPE and `/call` methods request for request and offers
  Studio's session interface, because those methods are
  bound to the page's terminal and Vue state; the demonstrator keeps its own
  until it can switch. Their HTTP requests go through the demonstrator's
  `requestJson`, moved unchanged into `http-request.js` (phase 5, done);
- browser-node (SWI-WASM) query running and the statechart trace; Studio
  drives the runtime's own session API (`SwiWasmNode.create`) from
  `web/vendor/studio/js/toplevel.js` (phase 4), while the demonstrator keeps
  its adapter methods;
- output and timing formatting (the timing colour is terminal styling): error
  summaries, output tidying and the statechart trace wording in
  `output-format.js` (phase 4, done), and node error messages and actor exit
  reasons (phase 5, done);
- logger entries: kinds, labels, scopes and filters in `log-format.js`, with
  the visible kinds stored under the demonstrator's `wb.visibleLogKinds`
  keys in `preferences.js`, so both pages share them (phase 4, done);
- the admin API client;
- preference storage: `web/vendor/wp-client/preferences.js` (phase 3, used by
  Studio; the demonstrator still has its own copy of the theme functions,
  which a later slice can switch to the module).

Each module exposes plain functions and events, with no DOM and no Vue, so both
pages and Node-based tests can use them.

### Editor

CodeMirror 5 in the page, as Studio does it, with the Web Prolog mode and
predicate highlighting taken from `web/editor_frame.html`. The tutorial bridge
currently targets the editor frame. It must work against the new editor or be
adapted.

### Terminal

Keep jquery.terminal for v1, styled with Studio's CSS. Output formatting,
history and prompts are built around it, and replacing it is not needed for
parity. A native console component can come later.

### Preferences

Read and write the demonstrator's existing keys (the `wp_theme_mode` cookie,
`wb.themeMode`, `wb.fontSizeMode` and the terminal settings), so the theme and
settings carry over between the two pages. Use new keys only for what is new
(recovery, panel layout, tour). Studio's `trinity-sxml-studio.*` keys are not
shared: that site runs on a different origin.

## Merging SXML Studio later

The two studios may become one app. That is not decided. This section keeps
the option cheap without porting SXML Studio first.

### What a merge would keep and replace

Most of SXML Studio's code is independent of its page. Measured at
`de358c4`:

| Keep unchanged, mounted in Vue components | Lines | Global |
|---|---|---|
| `js/sxml-model.js`: SXML parsing and document model | 824 | `SXML` |
| `js/sxml-diagram.js`: SVG diagram with ELK layout | 1,179 | `SXMLDiagram` |
| `js/editor-search.js`: find and replace | 94 | `SXMLSearch` |
| `js/editor-format.js`: source formatting | 91 | `SXMLFormat` |
| `js/diagram-image.js`: SVG and PNG export | 35 | `SXMLImage` |

Neither the model nor the diagram module looks up page elements; each exposes
one global. That is about 2,200 lines a Vue component can host as it is.

What a merge replaces is the page shell: `js/app.js` (2,313 lines: documents,
inspector, runner) and the smaller `studio-chrome.js`, `studio-tools.js`,
`studio-tour.js`, `studio-welcome.js`, `studio-workspace.js` and
`ui-preferences.js`. These become Vue components in `/studio`, written once.
Porting the shell to Vue now would mean writing it twice: a standalone Vue
shell, then a merge of that shell into Web Prolog Studio.

### Rules that keep the merge cheap

1. **The `/studio` editor area hosts document kinds.** Web Prolog and SXML are
   the first two. The editor, toolbar, problems strip and side-panel tabs are
   chosen by kind, so SXML can arrive as one more kind with its own Source,
   Diagram and Split views.
2. **The SXML runner fits the shared client core.** Running a chart on the
   browser node uses the same browser-node module (phase 2) as the terminal,
   not a second worker setup.
3. **SXML Studio's core modules stay free of page code.** When SXML Studio is
   changed before a merge, new logic goes into those modules, or new ones like
   them, rather than into `app.js`.
4. **One runtime.** SXML Studio runs on copies from `swi-wasm-node` `a225840`;
   this repo pins `4de94ef`. A merged app uses only the pinned runtime through
   the symlinks.
5. **One look.** The copied CSS starts the same as SXML Studio's. If a merge
   becomes likely, the styles move to one shared source (open decision 5)
   before they drift apart.

### Reconsider porting first if

SXML Studio is going to grow a lot before a merge. Every feature added to its
shell by hand is code to rewrite later, so heavy development there makes an
earlier port to Vue worthwhile.

### A merge would add

- the SXML kind in the `/studio` editor, with the model and diagram mounted;
- SXML Studio's Inspector and Runner as side-panel tabs for that kind;
- its 17 examples beside the Web Prolog examples;
- its tests in `sxml-studio/tests/` (42 browser `.cjs` tests plus 3 others),
  adapted to the merged page;
- a decision about the book site: keep a standalone SXML Studio there, or link
  to `/studio` on a node.

### SXML mode (decided 9 December 2026)

SXML Studio comes into `/studio` as a second mode, not as a second app.
This settles open decision 6.

- **Two mode tabs** at the start of the editor's tab strip: Web Prolog and
  SXML. Each holds its own document, with its own recovery record, as the
  demonstrator keeps two buffers, so a program and a chart are open at once.
  Opening a `.sxml` or `.xml` file goes to the SXML tab, and a Prolog file
  to the Web Prolog tab.
- **The Shared DB pane stays in both modes.** A chart is an actor started
  with `statechart_spawn`, and it imports the shared database as every
  actor does; SXML Studio itself runs charts on a browser node with a shared
  database. The Web Prolog program stays the session's program in SXML mode,
  hidden, and a chart does not see it, as a spawned actor does not.
- **In SXML mode** the editor holds the SXML source, with Format XML and the
  problems strip. The diagram, with SXML Studio's chart toolbar, takes the
  terminal's place, and the view switch is Source, Split and Diagram.
- **The terminal moves to the side panel** in SXML mode, as a Terminal tab
  beside Logger and Settings, where SXML Studio has its Runner. It is the
  same terminal, moved with a Teleport, so switching modes keeps the
  session. There is one runner, and it runs charts on remote nodes too: the
  SWI nodes take `statechart_spawn` and the statechart trace over WebSocket.
- **Not an iframe.** Embedding SXML Studio would bring a second runtime and
  a second look, and could not share the Shared DB pane or the terminal.

Slices:

1. Mode tabs, the SXML document, and the diagram, not yet editable: layout,
   zoom, fit, and Save diagram as SVG or PNG. Problems under the source.
   The terminal moves to its side tab in SXML mode.
2. Running charts: `<editor>` in the terminal, traces lighting up the
   diagram, and a click on a transition sending its event. The browser node
   first, then the SWI nodes.
3. Editing in the diagram, undo and redo, the Inspector as a side tab,
   nested charts, direction and spacing.
4. SXML Studio's 17 examples, its tour and its tests; and whether the book
   site keeps a standalone SXML Studio. A potential addition: its diagram
   style settings (colours, line and border widths, label size) in Settings.

**Slice 1 (done 9 December 2026).** The mode tabs (`#mode-prolog`,
`#mode-sxml`) start the tab strip, with a star for a mode whose document has
unsaved changes. The editor keeps one CodeMirror document per mode, swapped
with `swapDoc`, so each keeps its undo history; the SXML document's recovery
record is `wps.sxmlRecovery.v1`, and an SXML document kept as the one
document before this is moved to the SXML tab. Opening a file, or an
example, goes to the tab of its kind, and New in SXML mode starts from SXML
Studio's template. The mode is kept in the layout (`wps.layout.v1`). The
terminal loads the Web Prolog document in either mode, and
`src_text(<editor>)` sends the SXML document. SXML Studio's `chart.css`,
`sxml-model.js`, `sxml-diagram.js`, `diagram-image.js`, `editor-format.js`
and ELK are copied unchanged from `de358c4` (PROVENANCE.json). The diagram
(`components/diagram.js`) parses the source as SXML Studio does, keeps the
last drawing faded on an XML error, and reports problems with their source
lines; they are listed under the source, and choosing one moves the cursor
and shows the state. Its toolbar has Save diagram (SVG or PNG, Transparent)
and zoom; it is read-only for now. The terminal is moved to the side panel's
Terminal tab with a Teleport, keeping its session. The tab strip answers to
its own width with a container query: the view switch and Shared DB lose
their labels below 600px, and Web Prolog becomes PL below 420px. Tests: the
documents test covers the two documents; the toplevel test the separate
SXML document; the preferences test the mode and the Terminal tab; the
Chrome test, on the browser node, the mode switch with the same session,
the diagram following the source, problems, Format XML, zoom, Save diagram,
`src_text(<editor>)` from the side panel, a reload in SXML mode, and the
way back.

**Slice 2 (done 9 December 2026).** The terminal passes every statechart
trace to the page with the chart's pid, as well as to the logger: the
ACTOR and ISOTOPE sessions (`actor-session.js`, `isotope-session.js`) take
an optional `onTrace(data, pid)`, and the browser node is created with the
runtime's `statechartInspection`, so that its traces name the chart and
include `transition_fired`. The traces only inspection sends
(`transition_fired`, `guard_result`, `datamodel_snapshot`, `chart_invoked`,
`macrostep_complete`) go to the diagram, not the logger, which shows what
the demonstrator's does. The diagram follows a chart not seen before whose
first configuration names only states of the SXML document, so the chart
spawned last from `<editor>` wins and an older one does not take over; a
pending edit reaches the diagram before `src_text(<editor>)` sends the
chart. As in SXML Studio's runner, the active states and the transitions
the last event fired are lit, from `transition_fired` where the runtime
sends it and otherwise worked out from the transition trace and the event
(SXML Studio's `firedTransition`); a top-level final state ends the run. A
status in the diagram's toolbar shows the configuration, with Stop
following; a change to the chart's states or transitions in the source
stops it too. A click on a transition with an event, while a chart is
followed, types `Pid ! Event.` into the terminal (asking for a concrete
event where the pattern has variables), or says the terminal is busy; SXML
Studio's `'$statechart_step'` is not used, as it is the browser runtime's
own. Charts run on the ACTOR nodes (the browser node, N3, N4); N1 and N2
have no `statechart_spawn/2`. Tests: a new diagram unit test
(`studio_diagram.cjs`: trace terms, which chart is followed, fired
transitions with and without inspection, sending, a final state); the
session tests check `onTrace`; the Chrome test, on the browser node, N3
and N4, follows a chart spawned from the editor, sends `start` and `done`
by clicking, and checks that a changed source and Stop end it.

**Slice 3 (done 9 December 2026).** The diagram is edited as in SXML
Studio, with its code rewritten into the Studio's components: the diagram
(`components/diagram.js`) and a new `sxml-inspector.js` are derived from
SXML Studio's `app.js` (with the sections of its `studio-chrome.js` and the
subchart tools of its `studio-tools.js`), and its `studio-model.js` is
copied unchanged (PROVENANCE.json). A click selects a state or transition
and shows it in the Inspector, a new side tab before the terminal in SXML
mode (the side panel's tabs are Inspector, Terminal, Logger and Settings
there); a double-click renames a state or edits a transition's trigger and
guard on the canvas, or adds a state; the selected state's toolbar adds a
child, a transition to a new state (named in place), or a transition to a
state chosen with the Transition tool, or deletes it; Delete and Escape
work as there. The Inspector has SXML Studio's fields and sections:
ID, type, initial, history, description, datamodel, entry and exit actions,
child states, transitions in priority order, deferred events, actors,
collapse, duplicate and move, and for a transition its target, trigger,
guard, actions and priorities. Every edit changes the model's document and
is written back to the source with SXML Studio's format-keeping
serializer, as one undoable change in the editor that replaces only what
differs; the selection is marked in the source's gutter, and the cursor in
the source selects. Direction is kept in the document, as there; the
spacing and advanced layout panels (with the selected parallel state's
region arrangement) open below their buttons in the diagram's toolbar, and
spacing and layout are kept in this browser (`wps.diagram.v1`, forgotten by
Reset all settings). An inline chart opens as a document of its own in the
SXML tab, named "↳ title.sxml" with a back button; its edits are written
into its parent's `<spawn>` as SXML Studio writes them, and Save, Open, New
and rename go back to the parent first. Three choices differ from SXML
Studio: Undo and Redo are in the source toolbar, for either document,
because the diagram's pane is narrow beside the shared database (they are
hidden in a source pane under 340px, where Ctrl or Command + Z remain, also
in the diagram); while a chart is followed the diagram and the Inspector do
not edit, as SXML Studio's do not while a chart runs, until Stop;
and SXML Studio's diagram style settings (colours and line widths) are not
offered yet. Tests: the preferences test covers the Inspector tab and the
diagram's settings; the Chrome test, on the browser node, the Inspector
renaming with references, Undo and Redo, renaming on the canvas, a new
transition and state named in place and undone as one edit, Delete and
Ctrl or Command + Z in the diagram, direction, spacing, the cursor
selecting a transition, a nested chart edited and written back, and no
editing while a chart is followed.

## Phases

Each phase ends with `tools/test.sh` passing and the demonstrator unchanged in
behaviour.

### Phase 0: decisions

Settle the [open decisions](#open-decisions) needed to start: the
scheduling against the distribution agenda and the v1 scope. The name and
path are decided.

**Recorded 7 December 2026.** Work started that day at the user's request, so
it runs alongside the distribution work rather than after it. The v1 scope is
proposed in the phase 1 checklist and still needs agreement.

**Done when** they are recorded in this document.

### Phase 1: parity checklist

Turn the inventory above into a checklist with v1 or later marks and a note on
how each item will be verified: a test, or a manual check by the user.

**Done when** the checklist is in this document and agreed.

#### Draft checklist (proposed 7 December 2026, not yet agreed)

Verification: *unit* is a Node test of a shared module; *browser* is a
Playwright test like `tests/wasm/terminal_output_browser.cjs`, pointed at the
new page; *manual* is a visual check by the user.

| Area | Item | Proposed | Verified by |
|---|---|---|---|
| Nodes | Browser node | v1 | browser |
| Nodes | Remote SWI nodes | v1 | browser |
| Nodes | Remote non-SWI nodes (N5, N6, N7) | v1, last (phase 8) | browser |
| Nodes | Node address, runtime and version in header and status bar | v1 | unit, manual |
| Nodes | Discovery Hub link | v1 | manual |
| Nodes | Intro splash with node cards | replaced by Studio's welcome dialog | manual |
| Nodes | Sign in and sign out | v1 | manual |
| Nodes | Admin-access probe | with Admin | unit |
| Nodes | Reconnect and Restart | v1 | browser |
| Nodes | Transport capped by announced profile and sandbox mode | v1 | unit |
| Profiles | `actor` (WebSocket) | v1 | browser |
| Profiles | `isotope` (HTTP sessions, generations, timeouts) | v1 | unit, browser |
| Profiles | `stateless` (`/call` slices) | v1 | browser |
| Profiles | Profile menu | v1 | manual |
| Editor | Web Prolog kind | v1 | manual |
| Editor | SXML kind, source only | v1 | manual |
| Editor | SXML diagram | later (merge path) | — |
| Editor | Scratch buffer and dirty state | v1 | manual |
| Editor | Examples with profile availability | v1 | unit, manual |
| Editor | Consult into session, autoload | v1 | browser |
| Editor | `src_text(<editor>)` placeholders | v1 | unit |
| Editor | Predicate highlighting and code colouring | v1 | manual |
| Editor | Studio document actions, recovery, find and replace | v1 | manual |
| Tutorials | Tutorial frame and bridge | later; left out of v1 for now | — |
| Terminal | Queries, `$Var` bindings, Next, Stop, Abort | v1 | unit, browser |
| Terminal | Input prompts (terminal and dialog) | v1 | unit, browser |
| Terminal | Streaming output, timing, answer and pid formatting | v1 | unit, browser |
| Terminal | Links, predicate highlighting, error detail | v1 | manual |
| Terminal | History menu, examples menu, greeting | v1 | manual |
| Terminal | Statechart trace for the browser node | v1 | browser |
| Logger | Protocol logger with filters | v1 | unit, manual |
| Help | Help panel and manual link | v1 | manual |
| Help | Guided tour | later | — |
| Settings | Theme, typography, code colouring | v1 | manual |
| Settings | Terminal settings, pid display, runtime model, reset | v1 | manual |
| Admin | Admin panel | later; `web/admin.html` remains | — |
| Layout | Resizable panels, remembered | v1 | manual |
| Other | Interaction reporting | depends on open decision 4 | — |

### Phase 2: extract the shared client core

Move the logic listed under [Shared client core](#shared-client-core) out of
`demonstrator.html` into `web/vendor/wp-client/`, one area at a time, with no
behaviour change. The demonstrator uses the modules after each step.

- Keep each Vue method's name and signature line, with a body that calls the
  module. Several tests and the N7 tool find methods by their
  `name: function(...) {` line at ten spaces of indentation, and
  `tests/wasm/swi_wasm_rpc_bridge_smoke.js` checks many source strings.
- Some tests cut top-level helpers out of the page between named markers (for
  example `function scanQuotedText` to `function renderOutputData`). When a
  helper moves, change such a test to load the module.
- Only some UI checks run in `tools/test.sh`: the WASM tier runs
  `swi_wasm_rpc_bridge_smoke.js`. These run by hand (Node 22), and are rerun
  after every slice: `tests/wasm/ui_isotope_timeout.cjs`,
  `tests/wasm/ui_prompt_reference.cjs`, `tests/wasm/swi_wasm_host_cases.cjs`,
  `tools/test-portal-runtime.cjs`, `tools/test-node-catalog.cjs`,
  `tools/test-trinity-host.cjs`, and the new module tests.

- Watch for the N7 owner shell: eclipse-node's `tools/n7_ui_assets.py` finds
  `formatOutputDisplay` and `conciseSwiWasmOutput` in `demonstrator.html` by
  name and indentation. Leave those methods in place as thin wrappers, or
  update that tool in step.
- The existing browser UI tests (`tests/wasm/ui_isotope_timeout.cjs`,
  `tests/wasm/ui_prompt_reference.cjs`, `tests/wasm/terminal_output_browser.cjs`
  and others) guard this phase. Add Node-level tests for the modules as they
  appear.

**Done when** the transports, formatting and node handling live in modules and
all existing tests pass.

### Phase 3: Studio look and page shell

Copy the Studio stylesheets and icon handling into `web/vendor/studio/` with a
`PROVENANCE.json` recording the `book-project-home` commit and file hashes.
Build `web/studio.html` with the layout, mode switch, settings, panels and
status bar. No execution yet.

**Done when** the shell renders on a local node in all three modes.

Built on 7 December 2026:

- `web/vendor/studio/css/`: SXML Studio's `studio-fonts.css`, `studio.css`,
  `sxml-studio.css`, `studio-chrome.css`, `studio-tour.css` and
  `studio-welcome.css`, copied unchanged from `de358c4`, with hashes in
  `PROVENANCE.json`. `sxml-studio.css` is included for its side panel,
  settings and dialog rules, and for a later SXML merge. Web Prolog Studio's
  own layout is in `wp-studio.css`, loaded last; the copies are not edited.
- `web/vendor/studio/js/components/`: icons (a selection of SXML Studio's SVG
  paths), header, examples, editor, terminal, logger, settings, status bar and
  welcome. The editor, terminal, logger and examples are placeholders.
- `web/vendor/wp-client/preferences.js`: the colour mode is read and written
  exactly as the demonstrator does (cookie `wp_theme_mode`, then
  `wb.themeMode`), so it carries over between the pages. Typography, panel
  layout and the welcome screen use new `wps.*` keys.
- `web/studio.html`: the layout (examples, editor, resizable side panel with
  Terminal, Logger and Settings tabs, status bar; the terminal later moved
  into the editor pane), the colour mode switch, UI
  typography, the welcome dialog, and the side panel as a drawer on narrow
  screens.
- Tests in the WASM tier: `tests/wasm/wp_client_preferences.cjs` (1,600 theme
  cases against the demonstrator's own functions) and
  `tests/wasm/studio_shell.cjs` (assets, provenance, component registration,
  template compilation and nesting).

A local node cannot serve `/studio` until the native node has a `studio`
route (see [Serving](#serving)). Until then the shell is seen in the static
build, which already includes it, or with `tools/serve-studio.cjs` (from
phase 5).

### Phase 4: browser node

Editor (document actions, recovery, find and replace), terminal, examples and
the logger against the browser node only.

**Done when** the browser node's examples run in the new page with the same
output as in the demonstrator.

Slices:

1. **Editor (done 7 December 2026).** CodeMirror in the page
   (`web/vendor/studio/js/components/editor.js`) with New, Open, Save,
   Save as and rename. Open and Save use the File System Access API where
   available; Save writes back to a file opened or saved earlier, and
   otherwise asks, or downloads without the API. The document and unsaved
   edits are recovered after a reload (`wps.recovery.v1`). Find and replace is
   SXML Studio's `js/editor-search.js`, copied unchanged and recorded in
   `PROVENANCE.json`. Naming, recovery and file handling are in
   `web/vendor/studio/js/documents.js`, free of Vue and CodeMirror. Web Prolog
   predicate highlighting is shared with the demonstrator's editor frame
   (`web/vendor/wp-client/web-prolog-overlay.js`, identical on 30,000 random
   lines), and so is its setting, `wb.webPrologCodeColoring`, which defaults
   to None as in the demonstrator.
2. **Examples and tutorials (done 7 December 2026).** The left panel lists
   the demonstrator's curated Web Prolog and SXML examples from the node's
   examples index (or the static build's `examples_index.json`), and the
   tutorials for the ACTOR profile, since Studio runs against the browser
   node. Curation, profile availability, index parsing and the tutorial tables
   moved unchanged from `demonstrator.html` into
   `web/vendor/wp-client/examples.js` (identical on 1,206 comparisons);
   `tools/test_open_exercises.py` now reads the curation there. Opening an
   example asks before replacing unsaved edits. The editor takes its kind from
   the extension: `.xml` and `.sxml` are SXML, source only, with the shared
   `wb.sxmlCodeColoring` setting (None or XML). Tutorials opened in a new tab;
   since 14 December 2026 they are left out until Studio has a tutorial frame,
   because a tutorial page on its own has no bridge and its example buttons
   do not run.
3. **Terminal (done 7 December 2026).** jquery.terminal in the Studio look,
   with Next, Stop, Abort, Clear and Restart, running queries on the browser
   node through the pinned runtime's session API in a Worker. The query loop
   is `web/vendor/studio/js/toplevel.js`, free of DOM, jQuery and Vue, and
   follows the demonstrator's terminal with its texts: the full-stop rule,
   `;` or space for the next answer and Enter to stop, `$Var` bindings,
   `src_text(<editor>)` for SXML documents, input prompts answered in the
   terminal, and the editor's Web Prolog program loaded into a new shell
   before a query when it has changed ("% Spawned new session and loaded …"),
   which leaves running actors alive. Error summaries and output tidying moved
   unchanged from `demonstrator.html` into
   `web/vendor/wp-client/output-format.js` (identical on 28,116 comparisons).
   The loop is tested with fakes and against real WASM engines in worker
   threads (`tests/wasm/studio_toplevel_runtime.cjs`). Differences for now:
   - Abort uses the runtime's Abort, which also stops loops without I/O. If
     it gets no answer within two seconds, Studio restarts the browser node,
     which stops its actors; the demonstrator instead replaces only the shell
     Worker. A shell replacement for Abort in the runtime's session API
     belongs upstream in `swi-wasm-node`.
   - Program loading uses the runtime's `replaceSwiWasm2Shell` adapter method,
     as the demonstrator does; the session API documents only `open` for one
     program per session.
   - Terminal settings (pid display, greeting, error detail, links, extra
     line), the history and examples menus, predicate highlighting in the
     terminal come with Settings and later slices; the defaults are the
     demonstrator's.
4. **Logger (done 7 December 2026).** The Logger tab lists the messages
   between the page and the browser node, newest first: the shell commands
   the terminal sends and the runtime's replies as JavaScript objects (scope
   STATEFUL WORKER · JS OBJECT), the runtime's own log and traffic lines,
   input prompts and output, statechart traces in the demonstrator's wording
   (`swi-wasm: In: …`), and the terminal's answer, failure, error and warning
   lines. Entries are kept as the demonstrator keeps them, at most 1,000 and
   published in 50 ms batches (`web/vendor/studio/js/log-store.js`). Kinds,
   labels, scopes, the filters (Info, SXML trace, API traffic) and restoring
   stored filters moved unchanged from `demonstrator.html` into
   `log-format.js`, the trace wording into `output-format.js`, and the stored
   filters into `preferences.js` (identical on 327 comparisons); messages use
   the shared cropping and pretty JSON. Differences for now:
   - Error entries use the short error detail, the demonstrator's default,
     until Settings has the error detail setting.
   - The tutorials' highlighting of protocol steps in the logger is not
     included, since Studio has no tutorial frame yet.

All four slices are done. The done-when comparison of the browser node's
examples against the demonstrator is a manual check in the browser.

### Phase 5: remote nodes

Node picker, sign-in, the three profiles and transports, admin-access probe,
Reconnect and Restart.

**Done when** the v1 checklist items for remote nodes pass against local
native nodes, and the browser UI tests also run against the new page.

Slices:

1. **ACTOR nodes (done 7 December 2026).** Studio chooses its node as the
   demonstrator does: `?node=swi-wasm` (or `swi-wasm-2`) is the browser node,
   and so is a static build without a configured node; otherwise the page
   runs on its own node (`TrinityHost.nodeBase`). It reads the node's
   `/node_info` and `/version` and logs what the demonstrator logs
   (`web/vendor/studio/js/node.js`). The terminal greets with the
   demonstrator's text for the node and, on an ACTOR or WORKBENCH node, runs
   the same query loop over the node's `/ws` with
   `web/vendor/wp-client/actor-session.js`: the toplevel is spawned for the
   first query with the editor's program, replaced by `toplevel_halt` and a
   new spawn when the program changes, and answers, paging, `$Var` bindings,
   input prompts with their references, Abort, the toplevel's exit, other
   actors' abnormal exits and statechart traces follow the demonstrator.
   Program output is a character stream, as there. The status bar shows the
   node, its Prolog system and version, and the transport; the logger filters
   follow the node's profile. Announcement handling, labels, the node's
   Prolog system, sign-in hints and the local-pid rule moved unchanged from
   `demonstrator.html` into `web/vendor/wp-client/node-info.js`, and node
   error texts into `output-format.js` (identical on 3,031 comparisons). The
   session is tested with a fake WebSocket and was run by hand against the
   local N3. Differences for now:
   - The node is the page's own node. Moving between nodes came with the
     node menu (slice 4), whose links need the nodes to serve `/studio`;
     until then a remote node is reached by a static build with
     `--node-url` or by `tools/serve-studio.cjs`.
   - A query waiting when the socket closes ends with "ACTOR socket
     closed."; the demonstrator leaves it waiting.
   - Abort waits for the node, as in the demonstrator; it never restarts the
     session. Restart starts a new session at the next query.
   - Reconnect, sign-in and the sign-in hints in error texts followed in
     slice 4, and ISOBASE nodes in slice 3.
2. **ISOTOPE nodes (done 7 December 2026).** On an ISOTOPE node the
   terminal runs the same loop over the node's HTTP API with
   `web/vendor/wp-client/isotope-session.js`, which follows the
   demonstrator's ISOTOPE methods: the session is spawned for the first query
   with the editor's program; a changed program spawns the replacement first
   and then halts the old session, warning only if the node cannot confirm
   it; `responded` and output are followed by a poll; a node `timeout` ends
   only one HTTP wait, so the query keeps running with one "Still running"
   note and Abort available; Abort starts a new query generation, so the
   waiting call's late reply is ignored; `down` and `session_lost` forget the
   session so that the next query starts a new one; prompt replies carry the
   prompt's reference, and a refused reply keeps the prompt open. Restart
   halts the session. The demonstrator's `requestJson` moved unchanged into
   `web/vendor/wp-client/http-request.js` (identical on 80 requests), so both
   pages make and log requests the same way. Tested with a fake node and run
   by hand against the local N2. A static page's 401 handling followed in
   slice 4.
3. **ISOBASE nodes (done 8 December 2026).** On an ISOBASE or RELATION node
   the terminal runs the same loop over the stateless `/call` API with
   `web/vendor/wp-client/isobase-session.js`, which follows the
   demonstrator's `fetchStatelessSlice`: each answer is one GET `/call` with
   the goal, an offset and a limit of one, and the editor's program as
   `src_text` (none on a RELATION node); the next answer asks again with the
   next offset; Stop sends nothing; replies, errors and transport failures
   read as there, and requests are logged under `http`. The node keeps no
   session, so a changed program simply goes with the next request, and, as
   in the demonstrator, Abort and Restart are not offered and nothing
   prompts for input. Every profile a SWI node announces now runs in Studio.
   Tested with a fake node and run by hand against the local N1.
4. **Node menu, profiles and sign-in (done 8 December 2026).** A node
   menu in the header (`web/vendor/studio/js/components/node-menu.js`) says
   what the node announces (profile, principal, auth, as the demonstrator's
   profile menu notes) and offers the demonstrator header's links: the
   browser node, the Discovery Hub and N1 to N4, opened in a new tab as their
   `/studio` pages, the node's shared database, and the admin console when
   the demonstrator's admin probe (a GET of `/admin/config`) answers 200. On
   a static page with sign-in paths it adds Sign in to node, Sign out and
   Reconnect. Reconnect reads the node's announcement again, as the
   demonstrator's `refreshRemoteNode`; Sign out, and a static page's node
   answering 401, end the session until then (`disconnectRemoteNode`). On a
   WORKBENCH node a Profile menu in the terminal toolbar chooses ACTOR,
   ISOTOPE or ISOBASE; the session ends, the terminal says `% Profile: X`
   and the next session uses that transport (`handleTransportModeChange`).
   "Authentication required" errors carry the sign-in hint for the node's
   auth mode. The node list and page links (`derivePortalNodeUrls`,
   `portalHrefForNodeUrl`, now with a page path) and the error hint
   (`withAuthHint`, from `formatErrorDisplay`) moved unchanged from
   `demonstrator.html` into `node-info.js` (identical on 784 comparisons).
   Tested with fakes and against the local nodes' announcements and admin
   probe. Differences:
   - The links go to the nodes' `/studio` pages, so they work once the nodes
     serve `/studio` (phase 7). N5 to N7 are left out until phase 8.
   - After Sign out or a 401 the terminal says that it is disconnected and
     runs nothing until Reconnect; the demonstrator resets silently and
     starts a new session with the next query. Reconnect does not greet
     again.

**Browser UI tests (8 December 2026).** `tests/wasm/studio_terminal_browser.cjs`
runs Studio in real Chrome against the local native nodes, each through
`tools/serve-studio.cjs`, with the checks `terminal_output_browser.cjs` makes on
the demonstrator: program output as a character stream, the toplevel's
answers on a fresh line, `time/1`'s green elapsed line, a 5,000-line burst
that neither blocks the page nor keeps more than 1,000 logger entries, and
Abort sent within 500 ms during endless output. As there, how soon the node
stops sending output already under way is not checked: the local N3 sent
30,000 to 50,000 more lines after Abort, for 23 to 50 seconds. It
also checks what Studio's page adds: the status bar, the node menu, the
editor's program loaded before the first query, paging with `;`, `$X`, a
changed program, and on ISOBASE that Abort is disabled and output predicates
are unknown. On the browser node it repeats the demonstrator's
portable-binding checks (`swi_wasm_portable_bindings_browser.cjs`). Like the
demonstrator's browser tests it is run by hand, with Playwright on
`NODE_PATH`; it passes all 54 checks on N1 to N4 and the browser node,
including the editor pane's views (see below). The
demonstrator's `ui_isotope_timeout.cjs` and `ui_prompt_reference.cjs` test
methods extracted from `demonstrator.html`; the same behaviour in Studio is
tested on the shared sessions and the terminal (`studio_remote_node.cjs`,
`studio_toplevel_runtime.cjs`). Two fixes came out of the run:
- The terminal now batches output as the demonstrator does (50 ms, at most
  500 lines per flush); commands, prompts and messages flush what is queued
  first. Without it the burst blocked the page for 1.5 seconds.
- `serve-studio.cjs` gives proxied requests the node's own `Origin`, since
  the nodes refuse a WebSocket from another origin.

**Terminal in the editor pane (8 December 2026).** The terminal moved out of
the side panel into the editor pane, where SXML Studio has its diagram, so
that it and the logger can be seen together. SXML Studio's Source, Split and
Diagram switch is Source, Split and Terminal; Split's menu arranges editor and
terminal side by side (the default) or stacked, with a divider between them;
the view, the arrangement and the editor's share for each are kept with the
page layout. The layout is SXML Studio's own (`body[data-view]` and
`body[data-layout]` in the copied `sxml-studio.css`). The side panel has
Logger and Settings, and is 320 px wide by default, as in SXML Studio. The
terminal starts once the editor is mounted, since it loads the editor's
program. The Chrome test checks the arrangement, the views, the divider and
the layout after a reload.

**Shared database editor (8 December 2026).** The node's shared database, the
code every actor on the node imports (docs/ARCHITECTURE.md), has its own editor
to the left of the program, outside SXML Studio's split; the Shared DB button
in the editor tabs shows and hides it, and its width is kept with the layout.
The Terminal view hides it. A SWI node serves its shared database at `/` and
fixes it when it starts, with no endpoint to change it, so there it is shown
read-only. The browser node reads `wasm/shared_db.pl`; there it can be edited,
the edit is kept in the browser (`wps.sharedDb.v1`), and before the next query
the browser node restarts with it, passed to the runtime's `sharedDatabaseUrl`
as a `blob:` URL; Revert returns to the node's own. A restart forgets the
bindings, as Restart does. The unit test of the toplevel covers the restart;
the Chrome test covers the pane on N1 to N4 and the browser node, an edit used,
kept across a reload and reverted, and the Shared DB button.

**The browser node's shared database as a document (9 December 2026).** On the
browser node the shared database pane is a document editor like the
program's, so shared code can be developed there before it moves to a remote
node. Its toolbar is the program editor's (New, Open, Save, Save as, Find),
with rename, the unsaved-changes mark and a recovery record of its own
(`wps.sharedDoc.v1`); the document actions moved from the program editor
into `document-actions.js`, which both editors use. Its Find is
`pane-search.js`: SXML Studio's `editor-search.js` stays unchanged and finds
its panel by page-wide ids, so the second editor's panel is found inside the
pane instead. Open is a menu: a file, the browser node's own shared database,
or a node's. A node's is read from its root `/`: the page's own node first,
with its credentials, then N1 to N4 as the node menu lists them, without
credentials. The deployed nodes allow any origin to read `/`; the local ones
send no CORS headers, so locally only the page's own node can be read.
Editing no longer changes what the browser node runs, and a query no longer
restarts it: Apply restarts the browser node with the document as its shared
database, after confirming, as Restart does, and the badge says whether the
document is what the node runs (running or not running). What runs is kept
between visits (`wps.sharedDb.v1`), and the browser node starts with it. The
document's name, its unsaved-changes mark, the badge and Apply sit in the
pane's part of the editor's tab strip, above the pane, so its toolbar is one
row like the program's and the two editors' text is level. On SWI nodes the
pane keeps Reload and Find, read-only. Tests: the toplevel unit test covers
Apply; the documents test covers the second editor's actions; the remote
node test covers the list of nodes; the Chrome test covers an edit that does
not run until applied, Apply, the document and what runs kept across a
reload, opening the page's node's shared database and the browser node's
own, its own Find, and the level text.

### Phase 6: remaining v1 items

Tutorials, help, welcome and tour, admin (if v1), and anything else marked v1.

**From SXML Studio's friendlier features (14 December 2026).** A comparison
with the live SXML Studio gave eight suggestions; the first two are built:

- **The Runner**, Web Prolog mode's first side tab, as SXML Studio's Runner
  with its example events. It shows the open program's opening comment (its
  `%%` heads, the first paragraph and Read more) and a button for each query
  of its `/** <examples> */` comment, with the comment above the query as its
  note. A button runs its query in the terminal, which the editor pane then
  shows. While the terminal is busy (starting, running a query or waiting for
  input) the query waits and the Runner says what for, with Cancel; while an
  answer with more to come is shown, that answer is kept and the query runs.
  The parsing is `web/vendor/wp-client/program-examples.js`, which finds the
  queries as the demonstrator's terminal examples menu does, except that a
  comment line ends a query and starts the next one's note.
- **A friendlier first screen.** A first visit, with no Web Prolog document
  kept from an earlier one, opens an example the node can run: ping-pong on
  an ACTOR node (the browser node among them), queens otherwise. The Runner
  is the side panel's default tab, and the shared database pane is closed by
  default. A kept document, or a changed layout, stays as it was.

The third and fourth followed the same day:

- **A guided tour**, as SXML Studio's: the header's Tour button, and the
  welcome screen's Take the tour, open a copy of Studio (`/studio?tour=demo`,
  with the page's node) in a frame over the page, where a card walks through
  22 steps (23 on a local Prolog Web, with the Network tab): examples,
  Open, the editor, the Runner, running its first query, the terminal's
  buttons, the views, the shared database, the Logger, the node menu, ten
  SXML steps after SXML Studio's on its Parallel example (SXML mode, the
  source, editing in the diagram with a state selected, layout with the
  Advanced layout panel and a parallel state, moving around and saving the
  diagram, the Inspector, Run and Restart, sending an event, the trace in
  the Logger, and Stop), and Settings. The copy keeps its
  storage in memory (`web/vendor/studio/js/tour-storage.js`, loaded before
  anything else), starting with the visitor's appearance settings only, so
  the visitor's documents and layout are neither shown nor changed. The steps
  and the card's placement (SXML Studio's `placeCard`) are in
  `web/vendor/studio/js/tour.js`, the card and the frame in
  `components/tour.js`, in the look of the copied `studio-tour.css`. The
  welcome screen no longer promises a tour or sends visitors to the
  demonstrator.
- **Open example and links.** The editor's Open button opens a menu, as SXML
  Studio's: Open document… and Open example, whose submenu lists the
  examples of the mode shown; arrow keys, Escape and the mouse work as
  there. An address such as `/studio#06` opens Web Prolog example 06 (`#`
  and the start of its name), `#sxml-02` SXML example 02. On arrival an
  address does not replace a document with unsaved changes (it says so
  instead); a later change of the address opens the example as Open example
  does, asking first. The address keeps no example once it is opened.
- **Examples by mode.** The Examples panel lists the examples of the mode
  shown, Web Prolog or SXML, as SXML Studio lists only its charts; the panel
  and Open example name them without extensions ("03 expert-system").
- **Input dialog.** When a program reads input, SXML Studio's dialog
  (`#input-dialog`, styled by the copied stylesheets) shows what it asked,
  the last line it wrote, and its own prompt if it set one. Send response
  (or Enter) answers as if typed at the terminal's prompt, so the terminal
  shows question and answer as before; Abort query aborts; Answer in the
  terminal, or Escape, leaves the prompt to the terminal. Settings ›
  Terminal turns the dialog off (`wps.terminal.v1`; Reset all settings
  turns it on again).
- **Status line.** The editor's status line says what the document holds
  before the cursor's position: "Web Prolog · 4 predicates · 12 clauses",
  counted as SWI-Prolog reads the program (comments, quoted text and `0'c`
  skipped; a head that is an operator's counts as a clause only), or, as
  SXML Studio's, "SXML · 9 states · 14 transitions", none while the chart
  cannot be read.
- **Settings.** A Workspace section with Show examples panel, as SXML
  Studio's, in step with the header's Examples button. The font size hint
  says what it reaches: interface text, source code, the terminal and the
  Network tab's message labels, not a statechart diagram.

- **Running a chart.** In SXML mode the chart's Runner sits above the
  terminal in the side panel, compact and folded by a click on the chart's
  name: the chart's opening comment and the queries of its
  `<!-- <examples> -->` comment as buttons, notes included, as the Web
  Prolog Runner reads a program's. Run and Stop end the diagram's toolbar,
  as SXML Studio's icon pair: Run types the chart's own spawn query (or
  `statechart_spawn(Pid, [src_text(<editor>)])`) and the diagram follows the
  chart, and becomes Restart while it does (halt, then spawn again); Stop
  halts it with `statechart_halt(Pid, _, 1)` unless it has finished. The
  chart's states show in the diagram and its trace in the Logger, so the
  toolbar does not repeat them. Zoom and Fit are icons, as there. Run says
  when the node cannot run charts (not ACTOR).

Everything from the comparison with SXML Studio is now built.

**Done when** the v1 checklist is complete.

### Phase 7: serving and deployment

See [Serving](#serving). Deploy one node first, then the rest.

**Done when** the page is reachable on the agreed nodes and the static build.

### Phase 8: non-SWI nodes

N5 (Trealla), N6 (GNU Prolog adapter) and N7 (ECLiPSe adapter) come last,
after the page works on the browser node and the SWI nodes and is deployed
there. Until then phases 5 to 7 cover only those, and the page treats a
non-SWI node like any other node of its profile. This phase adds what those
nodes need: their own routes (see [Serving](#serving)), N7's owner shell, and
any differences in their announcements, runtimes or answers.

**Done when** the page runs on N5, N6 and N7 as the demonstrator does there.

### Later

The SXML diagram, a native console, replacing the demonstrator, and possibly
[merging SXML Studio](#merging-sxml-studio-later).

#### Large shared databases (investigated 9 December 2026)

A remote node's shared database can be too large to fetch whole. Today the
node sends it at `/` as one string. It sets `Content-Length` but ignores
`Range`, doesn't compress and sends no `ETag`. The Studio fetches it at every
node switch, even with the pane hidden, and with `cache: 'no-store'`.
Measured in headless Chrome with synthetic facts, CodeMirror itself copes: 150
MB (2.1 million lines) loads in 180 ms and uses 285 MB. The limits are the
download, memory, and where edits are kept. Visitors can't list the shared
predicates either: `clause/2` works if you know a predicate's name, but the
sandbox refuses `current_predicate/1` and `predicate_property/2`.

In the Studio, needing no node changes:

1. Fetch the shared database only once the Shared DB pane is shown.
2. Read the response as a stream and stop at a limit, about 2 MB. Show that
   part read-only with "Showing the first 2 MB of N MB · Load all", taking N
   from `Content-Length`. Above about 50 MB, offer "Save to file" instead of
   "Load all".
3. Keep browser-node edits in IndexedDB. `localStorage` allows about 5 MB, and
   a larger edit is now quietly not kept. If saving fails anyway, say so.
4. Stop reading the whole text after every keystroke to see whether it
   differs from the node's own.

Upstream in `swi-prolog-node`, to propose there:

1. `ETag` and gzip on `/`. The text is fixed for the node's lifetime, so a
   reload can be answered with 304 (not modified). This changes no semantics.
2. `Range` on `/`.
3. An outline at a separate path, such as `/shared/outline`, giving each
   predicate's name/arity, number of clauses, and where its clauses lie in
   the text. With `Range`, the pane can then become a list of predicates that
   fetches a predicate's source when it is opened.
4. Or, instead of 3, let the sandbox allow `current_predicate/1` and
   `predicate_property/2` on shared predicates only. Visitors could then
   observe more, so this is a language decision; if taken, it goes in the
   spec or `DEVIATIONS.md`.

#### Shared databases of spawned actors on the browser node (checked 9 December 2026)

Spawned actors on the browser node see the shared database as they do on the
SWI nodes. Every browser Worker, the shell's and each actor's, loads it into
its own `wasm_shared_db` module and imports it into `user` before the
actor's own source. All Workers are created by the page with the same asset
settings, so actors spawned by actors get it too, and so does an edited
shared database passed as a `blob:` URL. Run through the Studio terminal on
N3, N4 and the browser node, these gave the same answers:

- the shell, a spawned actor and an actor spawned by an actor all call a
  shared predicate;
- an actor can't call a program predicate, but can with `src_predicates`;
- an actor's own clauses (`src_list`) for a shared predicate replace the
  shared ones;
- `assertz/1` on a shared predicate, in an actor or the shell, makes a local
  definition that hides the shared one;
- on the browser node, an actor calls a predicate from the edited shared
  database.

Still to keep in mind:

1. Existence errors name the actor's module on SWI nodes
   (`actor_8485595089:private_p/1`) and not on the browser node
   (`private_p/1`), where an actor runs in `user` of its own engine. This
   holds for any undefined predicate, not only shared ones.
2. The browser node runs with `sandbox(off)`, so reflection such as
   `predicate_property/2` on a shared predicate works there but is refused on
   SWI nodes. Shared code developed on the browser node to move to a remote
   node can therefore work in the browser and fail on the node. The Studio
   could warn about this, or offer to check shared code against a node's
   sandbox before moving it.
3. A SWI node loads its shared database once. The browser node fetches and
   loads it again for every spawned actor, since each Worker is a separate
   engine. This can't be observed from Prolog, but spawning slows as the
   shared database grows; see
   [Large shared databases](#large-shared-databases-investigated-9-december-2026).

#### The browser node's shared database: potential additions (9 December 2026)

Left over from the ideas behind the shared database document slice. None is
decided; each is a potential addition.

1. **Problems for the shared database.** When Apply loads the document,
   syntax and load errors go to a problems strip in the Shared DB pane, as
   the program editor's do, and the badge shows that loading failed.
2. **Check it against a profile.** Load the document as an ISOBASE, ISOTOPE
   or ACTOR node would, with that node's sandbox, to see whether it would
   load and run there before moving it. This depends on the browser runtime
   offering sandboxed or per-profile loading, which is not checked; if it
   doesn't, that is upstream work in `swi-wasm-node`. It covers point 2 of
   [the spawned actors check](#shared-databases-of-spawned-actors-on-the-browser-node-checked-9-december-2026).
3. **Compare with a node.** A diff between the document and what a node
   serves at `/`, reusing the Open menu's list of nodes.
4. **Deploy to a node.** Needs an authenticated admin endpoint upstream in
   `swi-prolog-node`, such as `PUT /`. Today a node's shared database is
   fixed for its lifetime, so this is a language decision: restart the node,
   or a generation scheme where new actors import the new version and
   running actors keep theirs. Either is observable and goes in the spec or
   `DEVIATIONS.md`. Write it up as a plan section before building it.
   The local Prolog Web ([`LOCAL_WEB_PLAN.md`](LOCAL_WEB_PLAN.md), §7)
   proposes a way around it: start a new node with the document, and
   restart a node to change its database. Its §13.4 records Erlang's two
   generations of code as precedent for the generation scheme.
5. **Several shared databases.** The pane holds one document. A list of
   recent shared databases in the Open menu would let you switch between
   them without going through files.
6. **A third badge state.** The badge says running or not running. Telling
   "edited since it was applied" apart from "a different document" would
   say how far the editor is from what runs.

#### Statechart inspection on native nodes (agenda, 14 December 2026)

**The gap.**
- **Studio follows a native chart from its ordinary traces.** It does this
  on N1–N4, and on the home node and its local nodes. The chart's actor sends
  each trace through `statechart_actor:emit_trace/1` as terminal output
  (`statechart_trace(Event)`).
- **The browser runtime sends more:** `transition_fired`, `guard_result`,
  `datamodel_snapshot`, `chart_invoked` and `macrostep_complete`, while
  inspection is on (`statechart_wasm:set_inspection_enabled/1`).
- **So two things work only on the browser node:**
  - A datamodel note shows the running chart's facts there only (commit
    `0b9effa`). On a native node it keeps showing the source.
  - The fired transitions are guessed from the event and the
    `transition` trace, as SXML Studio's `firedTransition` does. They are
    not reported.

**Proposal (upstream, swi-prolog-node).** Send the same inspection traces
from the native runtime, through the same trace channel, and only when the
client asks for them.
- **The switch:** a client option beside `statechart_trace`, on the
  ISOTOPE options and the WebSocket action, as `set_statechart_trace` is.
- **The snapshot:** as the browser's `emit_datamodel_snapshot`.
  - It is taken after each piece of executable content.
  - Only stored clauses of the chart's own datamodel are read; no rule body
    is called.
  - It is sent only when it differs from the last one.
- **Studio needs no change:** its diagram already reads these traces.
- **Tests:** the snapshot's term and when it comes match the browser's,
  as `test_statechart_inspection.pl` checks them in swi-wasm-node.
- **Cost:** with inspection off it costs nothing. With it on, each piece
  of executable content costs one `findall` over the datamodel's clauses.
  That is the reason for the switch.

**library(broadcast)?** Not for this. The traces have to reach the client
that runs the chart.
- **The client cannot listen.** A listener is node-side code, and since the
  sandbox release public code cannot `listen/2`.
- **The trace channel is already the client's.** It carries the chart's
  traces to whoever spawned the chart, which is what the note needs.

Broadcast would fit a second use: node-side observers of every chart on a
node.
- **Who:** the local web's traffic reporter and sequence diagram, or an
  operator's log.
- **How:** publish chart events as node events, for example
  `web_prolog(statechart(Pid, Event))` for configurations and snapshots,
  with the same switch as [`NODE_EVENTS_PROPOSAL.md`](NODE_EVENTS_PROPOSAL.md)
  §2. That is, they are sent only while a listener exists.
- **A further stage:** that would come after the proposal's transport
  events, and it is decided separately from the client traces above.

## Progress

| Date | Phase | Step |
|---|---|---|
| 7 Dec 2026 | 0 | Started on branch `studio-20261207`; scheduling recorded |
| 7 Dec 2026 | 1 | Checklist drafted with proposed marks |
| 7 Dec 2026 | 2 | Slice 1: query text moved to `web/vendor/wp-client/query-text.js` |
| 7 Dec 2026 | 2 | Slice 2: logger formatting moved to `web/vendor/wp-client/log-format.js` |
| 7 Dec 2026 | 2 | Slice 3: pid and answer display moved to `web/vendor/wp-client/pid-format.js`; transport lines added to `log-format.js` |
| 7 Dec 2026 | 3 | Page shell built: copied stylesheets, components, shared preferences; viewable in the static build |
| 7 Dec 2026 | 4 | Slice 1: editor with document actions, recovery, find and replace and shared highlighting |
| 7 Dec 2026 | 4 | Slice 2: examples and tutorials; catalogue moved to `web/vendor/wp-client/examples.js`; SXML source kind |
| 7 Dec 2026 | 4 | Slice 3: terminal on the browser node; error and output text moved to `web/vendor/wp-client/output-format.js` |
| 7 Dec 2026 | 4 | Slice 4: logger for the browser node; log kinds and filters moved to `log-format.js`, trace wording to `output-format.js` |
| 7 Dec 2026 | 5 | Slice 1: ACTOR nodes over `/ws`; announcements and node references moved to `web/vendor/wp-client/node-info.js` |
| 7 Dec 2026 | 5 | Slice 2: ISOTOPE nodes over HTTP; `requestJson` moved to `web/vendor/wp-client/http-request.js` |
| 8 Dec 2026 | 5 | Slice 3: ISOBASE and RELATION nodes over `/call` |
| 8 Dec 2026 | 5 | Slice 4: node menu, admin probe, sign-in, Reconnect and WORKBENCH profiles; node list and auth hint moved to `node-info.js` |
| 8 Dec 2026 | 5 | Browser UI tests against Studio on N1 to N4 and the browser node; terminal output batching; `serve-studio.cjs` rewrites `Origin` |
| 8 Dec 2026 | 5 | Terminal moved into the editor pane, in the place of SXML Studio's diagram, with Source, Split and Terminal views |
| 8 Dec 2026 | 5 | Terminal toolbar made of grouped icon buttons, centred and lined up like the editor's (Next, Stop, Abort; Clear, Restart); the terminal's state moved to the status bar, in place of "Session" |
| 8 Dec 2026 | 5 | Terminal text begins level with the editor's; editor and terminal share one scrollbar style (jquery.terminal's could not be made native) |
| 8 Dec 2026 | 5 | Terminal lines as far apart as the editor's (12px, line-height 1.6, scaled); text 8px below the toolbar, as in SXML Studio |
| 8 Dec 2026 | 5 | Shared database editor left of the program: read-only on SWI nodes; on the browser node edited, kept and used from the next query |
| 9 Dec 2026 | 5 | Browser node's shared database as a document: the program editor's toolbar, Open from a node, and Apply to restart the browser node with it |
| 9 Dec 2026 | SXML 1 | SXML mode: mode tabs with a document each, the diagram where the terminal is, Format XML, problems, Save diagram, and the terminal in the side panel |
| 9 Dec 2026 | SXML 2 | Running charts: traces from every node kind to the diagram, the followed chart's states and fired transitions lit, and a click on a transition sending its event |
| 9 Dec 2026 | SXML 3 | Editing in the diagram and the Inspector, Undo and Redo, direction, spacing and layout, and nested charts as documents |
| 14 Dec 2026 | 6 | The Runner: the program's description and its example queries as buttons; a first visit opens an example, with the Runner shown and the shared database closed |
| 14 Dec 2026 | 6 | The guided tour, in a copy of the page in a frame; Open example in the Open menu; addresses such as #06 that open an example |
| 14 Dec 2026 | 6 | Each mode's own examples, named without extensions; a dialog for a program's questions, or the terminal alone, as Settings says |
| 14 Dec 2026 | 6 | A status line that counts predicates and clauses, or states and transitions; Settings › Workspace › Show examples panel; Settings text that says what the font size reaches |
| 14 Dec 2026 | 6 | Running a chart: the chart's Runner above the terminal, and Run and Stop in the diagram's toolbar |
| 14 Dec 2026 | 6 | Ten SXML tour steps after SXML Studio's; no chart status in the diagram's toolbar; the tutorials left out of the Examples panel for now |

## Serving

- **Native SWI node.** Pages have explicit routes in `swi-prolog-node`
  (`prolog/web_prolog/node.pl`: `demonstrator`, `discovery-hub`,
  `editor_frame`), served from `WP_ASSET_ROOT`. The new page needs a `studio` route
  there, followed by a deliberate pin update here. Assets need nothing new:
  at pin `3b46067` the general prefix routes are `/img/`, `/vendor/`,
  `/examples/`, `/statecharts/` and `/wasm/`, and `/vendor/` serves any file
  under `web/vendor/` (JavaScript, CSS and fonts with proper types).
- **Until then, for development.** `node tools/serve-studio.cjs NODE-URL PORT`
  (for example `http://localhost:3052 3062`, then open
  `http://localhost:3062/studio`) serves this checkout's `web/` files on the
  same origin as a running local node and passes every other request,
  WebSocket upgrades included, to the node. The page takes that node as its
  own, with the node's cookies and without CORS, which the local nodes do not
  send. Proxied requests carry the node's own `Origin`, because the nodes
  refuse a WebSocket from another origin. It listens on 127.0.0.1 only and proxies plain `http://` nodes;
  `tools/test-serve-studio.cjs` checks it against a fake node.
- **Static build.** `tools/package_demonstrator.py` already picks up every
  `web/*.html` except `admin.html` and `discovery-hub.html`, so `studio.html`
  gets a `studio` route there automatically, and its asset rewriting already
  covers `/vendor/`.
- **N5 (Trealla), N6 (GNU Prolog adapter) and N7 (ECLiPSe adapter)** each serve
  the demonstrator through their own servers and need their own route. They
  come last, in phase 8.
- **N7 owner shell.** N7's live page is built by patching `demonstrator.html`
  (`n7_ui_assets.py` in eclipse-node). Decide separately, in phase 8, whether
  and how N7 gets the new page.

## Risks

- **Extraction breaking the demonstrator.** The single-file page has many
  interacting states (prompt correlation, ISOTOPE generations, output
  streaming). Mitigation: small steps, existing browser tests, and no
  behaviour change during phase 2.
- **Breaking N7 packaging.** See the note in phase 2.
- **Partial asset deployments.** From slice 1 on, `demonstrator.html` needs
  `web/vendor/wp-client/*.js` (`output-format.js` is made from the runtime's
  helpers, so it loads after `swi-wasm-node.js`; from phase 5 also
  `node-info.js`, made from those helpers and `examples.js`, and
  `http-request.js`), and from phase 4
  `editor_frame.html` needs `web/vendor/wp-client/web-prolog-overlay.js`. Full trees (a node's `WP_ASSET_ROOT`, the static
  build, which copies all of `web/vendor/`) include them. Release tools that
  copy a named list of files, such as eclipse-node's
  `prepare_prompt_rollout_assets.py` and `prepare_n7_prompt_release.py`, would
  ship a page whose script fails to load. Any such list must add the
  `wp-client` files. N7's live page is unaffected for now, because it is built
  from a retained copy of the page.
- **Two UIs to maintain.** Coexistence doubles UI work until the demonstrator
  is retired. The shared client core limits this to presentation.
- **Style drift from SXML Studio.** The copied CSS will diverge. If both
  studios should keep one look, or a merge becomes likely, a shared style
  package comes first; the provenance record makes the copy traceable
  meanwhile.
- **SXML Studio logic growing in its shell.** New features written into
  `app.js` raise the cost of a later merge. See the rules under
  [Merging SXML Studio later](#merging-sxml-studio-later).

## Open decisions

1. **Scheduling.** Settled 7 December 2026: alongside the distribution work
   ([DISTRIBUTION_AGENDA.md](DISTRIBUTION_AGENDA.md)). How to split time
   between them is still open.
2. **v1 scope.** Proposed in the phase 1 checklist (admin and the tutorial
   frame later); needs agreement.
3. **Which nodes get the page first**, and whether N7 is included (phase 8).
4. **Interaction reporting.** Keep `reportInteraction` as it is, or review it
   before carrying it over.
5. **A shared style package** with SXML Studio, now or later. It becomes
   necessary if the two studios are to be merged.
6. **Whether to merge SXML Studio into `/studio`.** Settled 9 December
   2026: as a second mode; see [SXML mode](#sxml-mode-decided-9-december-2026).
   The rules under [Merging SXML Studio later](#merging-sxml-studio-later)
   still apply to how it is done.
