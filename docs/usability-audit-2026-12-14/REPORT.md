# Web Prolog Studio: usability audit

**Date:** 14 December 2026
**Build audited:** `claude-lw` at `34469b2`, served at
`http://localhost:3061/studio?node=swi-wasm` (browser node, local Prolog Web)
**Scope:** the Studio page only. I made no changes to the application.

Screenshots are in [`img/`](img/). The `.png` files were captured at full
resolution with headless Chrome. The `.jpg` files are downscaled captures
from the interactive session.

---

## 1. Summary

Studio already does a lot well. The tour runs in a sandbox and cannot harm
your own work. Unsaved changes survive a reload. The diagram and the source
stay in sync and select each other. Creating a state from the diagram is
fluid, with good status hints. Datamodel notes show live facts. Errors in the
chart source are reported precisely.

The main problems are not missing features. Three issues matter most:

1. **Space and layout.** Studio shows five regions at once: header,
   Examples, editor, diagram or terminal, and the side panel. In SXML mode
   the default Split view leaves the diagram about 430 px wide, so charts
   open at 43–62 % zoom with unreadable labels. The side panel's tab strip
   is too wide for its column at every width I tested: **Settings is pushed
   off-screen**, and clicking a partly hidden tab **scrolls the whole
   workspace sideways**, hiding part of the Examples panel until you reload.
2. **The run-and-observe loop for statecharts is spread across three
   places, and much of it is hidden.**
   - **Run** sits only in the diagram toolbar, so it is missing in Source
     view.
   - Events are sent as raw Prolog (`$Pid ! play.`) from the Terminal tab.
   - The chart's state (running, finished, stopped) appears only in
     tooltips.
   - The trace lives in a fourth tab that is clipped off-screen.
   - Clicking a transition sends its event, but that is disclosed only in a
     tooltip and in one tour step.
3. **Onboarding is broad rather than task-shaped.** The welcome text talks
   only about Web Prolog. The tour has 23 steps and walks through features in
   panel order. A newcomer to statecharts sees the shared database, the
   Network tab and the node menu before the first chart (step 13). The
   examples are bare file names with no summary, difficulty or concept.

Many of the fixes are **removals or consolidations**: fewer header buttons,
one Run control, one way to open examples, a collapsible Examples panel,
and the Settings gear outside the tab strip. A prioritised plan is in
section 9.

### Top ten findings

| # | Finding | Kind | Benefit | Effort | Complexity risk |
|---|---|---|---|---|---|
| 1 | Side tab strip overflows in SXML mode; Settings off-screen; clicking a clipped tab shifts the whole layout (L1) | Observed defect | High | S | Low |
| 2 | Default Split view makes the diagram unreadable (43–62 %) (L2) | Observed | High | S | Low |
| 3 | Run/Stop only in the diagram toolbar; nothing in Source view (D1) | Observed | High | S | Low |
| 4 | Chart status (running, finished) and "stop to edit" shown only in tooltips or disabled fields (D5, D6) | Observed | High | S | Low |
| 5 | Events are sent as Prolog `$Pid ! e.`; clickable transitions are hidden (D3, D4) | Observed | High | M | Medium |
| 6 | Run is allowed with known errors, and the startup error then prints as a character list (D10) | Observed defect | High | S | Low |
| 7 | One terminal and session shared by both modes: running a chart reports "loaded 06 ping-pong.pl" (D7) | Observed | Medium | S–M | Medium |
| 8 | 23-step feature tour; statecharts start at step 13; cards cover their targets (O2) | Observed | High | M | Low |
| 9 | Examples have no summaries, levels or concepts; the learning path is invisible (O3) | Observed | High | M | Low |
| 10 | Zoom changes after every diagram edit (110 → 98 → 89 %) (L3) | Observed | Medium | S | Low |

**Effort:** S = hours to a day, M = days, L = a week or more.
**Complexity risk:** the risk that the fix adds new controls or concepts.

---

## 2. Method

- **Tools.** I used the Claude desktop app's built-in browser for the
  interactive sessions, and Playwright with headless Chrome for reproducible
  full-resolution screenshots. The Playwright MCP server was not available
  in this session, so a local Playwright script did that job. Most testing
  was at 1440×900; I also tested 1280×800, 1024×768 and 390×844 (phone).
- **Order.** I used the application first, without reading code or
  documentation, as a new user would. Afterwards I read
  `docs/STUDIO_GUIDE.md`, `docs/EDITOR_UI_PLAN.md` (layout and SXML-mode
  decisions) and the relevant components (`editor.js`, `diagram.js`,
  `terminal.js`, `toplevel.js`, `preferences.js`, `output-format.js`, the
  side-panel CSS) to confirm causes and intent.
- **Framework.** I used a cognitive walkthrough for each task: would the user
  try the right action, see the control, connect it with the goal, and
  understand the feedback? I then mapped findings to Nielsen's ten
  heuristics (section 8).
- **Labels.** Each finding is marked **Observed** (seen and reproduced),
  **Inferred** (a likely consequence of an observation), or **Preference**
  (a design opinion; see section 10).

### Personas

- **Nadia, a novice learning statecharts.** She knows a little programming,
  no Prolog, and has heard of Harel statecharts. Her goals are to understand
  states, events, hierarchy, history and parallel regions; to see a chart
  react; and to make a small change.
- **Erik, an experienced SXML developer.** He knows SCXML or SXML and some
  Prolog. His goals are to write a chart from scratch with a datamodel and
  guards, run and debug it, read its trace, and work fast from the keyboard.

---

## 3. Persona walkthroughs

### Nadia, the novice

| Task | Outcome | Main obstacles |
|---|---|---|
| N1 Find a statechart to learn from | ⚠️ Succeeded after hesitation | The landing page is Web Prolog (ping-pong.pl) and the welcome text does not mention statecharts. The SXML tab is a small text tab, and its tooltip says only "a statechart and its diagram". |
| N2 Understand the first example (01 pause-and-resume) | ⚠️ Partly | The diagram opens at 53 % with tiny labels (img/03). The good explanatory comment is in the source, and the side panel shows one line of it behind **Read more**. |
| N3 Run it and make it react | ✅ with effort | **Run** (▷) is found in the diagram toolbar. Events are buttons reading `$Pid ! play.`, which is opaque Prolog. The active states light up, which helps a lot (img/05). |
| N4 See *why* it reacted (history) | ⚠️ | The Logger is the fourth side tab, clipped at the panel edge. Its cards are newest-first, mixed with JSON API traffic, and not linked to the diagram. |
| N5 Add a state | ✅ | Selecting a state shows a mini toolbar. "Transition to a new state" plus inline naming worked well. The status-bar hint ("name the event, then double-click s0 to rename it") is excellent but small and far from the canvas. Zoom changed with each edit. |
| N6 Edit while the chart runs | ❌ Confusing | Inspector fields are silently disabled and the layout tools greyed out, with no visible reason (img/06). |
| N7 Make a mistake and recover | ⚠️ | Problems strip: "Transition target "nowhere" does not exist" ✓. **Run** stays enabled; running prints `Statechart startup error: [s,x,m,l,'_',s,c,h,…]` (img/09). |
| N8 Keep the work | ⚠️ | **Save** downloads a file and clears the "unsaved" marker. Nothing marks it as a download, and there is no list of her documents in Studio. |

### Erik, the expert

| Task | Outcome | Main obstacles |
|---|---|---|
| E1 New chart from scratch in XML | ✅ | **New** gives a template. With no syntax colouring (the default is *None*), long XML is harder to scan. **Format XML** works. |
| E2 Run from Source view | ❌ | Source view has no Run or Stop (img/07). He must switch view or type `statechart_spawn(Pid,[src_text(<editor>)])`. |
| E3 Send events, including guarded ones | ✅ | Clicking a transition sends its event (discovered via a tooltip). A failed guard shows "Unmatched event: push" in the status bar only (img/15). Every send prints `true.` in the terminal. |
| E4 Inspect the datamodel live | ✅ | Live facts in the datamodel note (gcd: four `int(5)` facts) are a strong feature. There is no history of how they changed. |
| E5 Read and filter the trace | ⚠️ | Unchecking Info and API traffic gives the trace only (img/08b). Each step is a separate card, with no grouping by macrostep, no chart or Pid column, and no link to states. |
| E6 Debug a computation step by step (gcd) | ❌ | The run completes instantly. There is no step mode or replay, and the trace is the only record. |
| E7 Tune the layout and export | ✅ | Direction, spacing and Advanced layout work. These are four icon buttons whose icons look alike. |
| E8 Keyboard-only editing | ⚠️ | The guide lists keys (t, 0, +, −, Escape), but the UI never shows them. Tab from the canvas jumps to "Resize side panel": states cannot be reached by keyboard. |
| E9 Change the side panel | ❌ | **Settings** is off-screen in SXML mode at 1024, 1280 and 1440 px. |

---

## 4. Findings: layout and information architecture

### L1 The side tab strip overflows, and clicking a clipped tab shifts the workspace (Observed, defect)

![Side tabs clipped](img/04-side-tabs-clipped.png)

- **What happens.** In SXML mode the side panel has four text tabs plus the
  gear. The strip needs about 421 px but the column is 320 px.
- **Measured right edges.** Settings ends at 1541 px in a 1440 px viewport,
  1381 px at 1280, and 1125 px at 1024. The gear is never visible.
- **Clicking a partly visible tab** (Logger, or Network at narrower widths)
  scrolls the `main.studio` container, which has `overflow: hidden`, by
  about 141 px. The Examples panel is cut off (img/08, img/16). There is no
  scrollbar and no way back short of a reload.
- **Cause.** `.side-tabs` has no overflow handling, and focusing or
  scrolling a tab into view scrolls its overflow-hidden ancestor.
- **Why it matters.** Settings becomes unreachable in one mode. The sudden
  shift of the whole layout breaks spatial memory (heuristics 1 and 4).
- **Proposal.** Pick one:
  - Move **Settings** out of the tab strip to the header, where it belongs
    as an app-level preference, beside Tour.
  - Or make the side tabs icon-only below a width, with labels in
    tooltips.
  - Or add an overflow menu.

  Also add `overflow: clip` (or `contain: paint`) on the side panel, so a
  focused tab can never scroll `main`.
- **Rating.** Benefit High · Effort S · Risk Low.

### L2 The default SXML Split view makes the diagram unreadable (Observed)

![Split default](img/03-sxml-split-default.png)

- **What happens.** At 1440 px the columns are Examples 245 px, source
  about 435 px, diagram about 435 px, and side panel 320 px. Example charts
  open at 53 % (pause-and-resume), 62 % (pingpong) and 43 % after adding one
  state (img/14), with 4–6 px labels.
- **The selection toolbar does not scale with zoom,** so at 43 % it covers
  most of the chart.
- **At 1024 px** the diagram is about 250 px wide (img/11).
- **In Diagram view** the same chart is clear at 110 % (img/05).
- **Why it matters.** For a novice the diagram *is* the lesson; for an
  expert it is the overview. A default that shows it at postage-stamp size
  wastes the most valuable view (heuristic 8).
- **Proposals, in order of preference:**
  1. Open SXML documents in **Diagram** view by default, with the source one
     click away.
  2. Or default the SXML split to **stacked** (diagram above, source below),
     which gives the diagram the full width.
  3. Collapse the Examples panel automatically after an example is opened
     (see L4).
  4. Set a minimum fit zoom of about 80 %, and let the canvas scroll rather
     than shrinking the chart.
- **Rating.** Benefit High · Effort S · Risk Low.

### L3 The diagram re-fits and changes zoom after every edit (Observed)

- **What happens.** Adding a state, then naming the event, then renaming
  the state changed zoom from 110 % to 98 % to 89 %. The chart's position
  shifts each time.
- **Why it matters.** Direct manipulation relies on things staying where
  you put them; each re-fit makes the user find the chart again.
- **Proposal.** Keep the current scale and translation after an edit. Refit
  only when the chart would overflow the canvas, or when the user presses
  **Fit**. If a refit is needed, animate it.
- **Rating.** Benefit Medium · Effort S · Risk Low.

### L4 Five permanent regions compete for attention (Observed; the remedy is partly preference)

- **What happens.** The header, Examples panel, editor, diagram or terminal,
  side panel and status bar are all permanent. The Examples panel takes
  17 % of a 1440 px screen but is used once per session.
- **There are four ways to open an example:** the panel, **Open → Open
  example**, the header panel toggle, and the `#NN` address.
- **Proposal.**
  - Collapse Examples after a choice, with a strip that names the open
    example and opens the list again.
  - Or move examples into a launcher, such as a dialog or a start page in
    the empty editor.
  - Drop one of the in-app routes, preferably the **Open example**
    submenu, which duplicates the panel.
- **Rating.** Benefit Medium · Effort S–M · Risk Low.

### L5 Header buttons that are rarely used (Preference, informed by observation)

- **The header holds:** the panel toggle, node menu, Demonstrator link, a
  three-button colour-mode group, and Tour.
- **Colour mode** is a set-once preference that takes three buttons in the
  most prominent bar. **Demonstrator** sends users to a second app with
  overlapping features.
- **Proposal.** Fold colour mode into Settings, or make it one cycling
  button. Move **Demonstrator** into the node menu or a Help menu. That
  frees the header for global state, such as the node and its connection.
- **Rating.** Benefit Low–Medium · Effort S · Risk Low.

---

## 5. Findings: execution, visualisation and debugging

### D1 Run and Stop exist only in the diagram toolbar (Observed)

![Source view without Run](img/07-sxml-source-view.png)

- **What happens.** In Source view there is no way to run the chart except
  the first example-query button. That button exists only if the chart's
  `<examples>` comment contains a spawn query, and Erik's new chart had none.
- **Why it matters.** Running is the primary action of the mode, and it
  should not depend on the view (heuristic 4).
- **Proposal.** Move **Run / Restart / Stop** to the editor tab strip,
  beside the view switch, so they are visible in Source, Split and Diagram
  views alike.
- **Rating.** Benefit High · Effort S · Risk Low (it moves a control rather
  than adding one).

### D2 Two ways to run a chart, one of them teaching internals (Observed)

- **What happens.** Each example's first query button is
  `statechart_spawn(Pid, [src_text(<editor>)])`, which does the same as
  **Run**.
- **Why it matters.** It is useful for an expert learning the API, but for
  Nadia it is noise. Pressing both also spawns two charts, of which only
  one is followed.
- **Proposal.** When the document is a chart, leave spawn and halt queries
  out of the button list, since Run and Stop cover them. Keep them in the
  source comment for experts who read it.
- **Rating.** Benefit Medium · Effort S · Risk Low.

### D3 Events are sent as Prolog messages (Observed)

- **What happens.** The buttons read `$Pid ! play.`, `$Pid ! integers([25,
  10, 15, 30]).` and so on. A novice has to decode `$Pid`, `!` and the full
  stop before seeing "send play".
- **What the chart already offers.** Studio knows the chart's events. It
  already sends them on a transition click, and asks for a concrete event
  when the pattern has variables.
- **Proposal.** While a chart runs, show an **Events** palette in the run
  area. It would hold one chip per event name in the chart, with chips that
  are enabled in the current configuration emphasised and the others
  dimmed. The example events from the comment would be offered as presets,
  for example `integers([25,10,15,30])`. The raw `$Pid ! …` text could be a
  tooltip, or shown on demand, for those learning Web Prolog.
- **Rating.** Benefit High · Effort M · Risk Medium. It adds a control, so
  remove the duplicated event buttons when it lands.

### D4 Clickable transitions are a hidden affordance (Observed)

- **What happens.** "Click a transition to send its event" appears in the
  **Restart** button's tooltip and in tour step 20, and nowhere else. There
  is no hover cursor change or highlight hinting that labels are buttons
  while running.
- **Proposal.** While running, transitions that can fire get a pointer
  cursor, a hover glow and a small ▶ on the label. Add a one-line hint the
  first time a chart runs: "Click a transition to send its event".
- **Rating.** Benefit High · Effort S · Risk Low.

### D5 Editing is silently disabled while running (Observed)

![Inspector while running](img/06-inspector-while-running.jpg)

- **What happens.** While the chart runs, the Inspector's inputs are
  `disabled` but look almost normal, and the layout buttons are greyed out.
  Nothing says why. Double-clicking a state does nothing.
- **Proposal.** Show a slim banner over the diagram and the Inspector:
  "Chart running — editing is paused. **Stop** to edit." The Stop button
  goes in the banner.
- **Rating.** Benefit High · Effort S · Risk Low.

### D6 Chart state is invisible except in tooltips (Observed)

- **What happens.** "Stop chart: it has finished · stop following it" is
  the only place that says the gcd chart reached its final state. The
  status bar says "Ready", which describes the terminal. Nothing shows the
  current configuration as text.
- **Proposal.** Add a run-status chip beside Run, with these states:
  - **Running · in [game, play, s2]**;
  - **Finished**;
  - **Stopped**;
  - **Not following (source changed)**.

  This is the single most useful piece of system status in SXML mode.
- **Rating.** Benefit High · Effort S · Risk Low.

### D7 One terminal and session for two documents (Observed; the mental model is Inferred)

- **What happens.** Running a chart printed `% Spawned new session and
  loaded 06 ping-pong.pl`: the Web Prolog program from the other tab is
  loaded into the chart's session.
  - The terminal keeps history across both modes and across documents.
    Output from ping-pong.pl, from pause-and-resume and from the gcd chart
    is interleaved in one scrollback (img/05).
  - Program output such as `Ping`/`Pong` appears after the next `?-`
    prompt.
  - Every event send adds `?- … ! e. true.`
- **Why it matters.** Users cannot tell which code their chart runs
  against. Nadia does not know what ping-pong.pl is doing there.
- **Proposals.**
  1. Make the coupling explicit with a line in the run area: "Chart actions
     can call predicates from **06 ping-pong.pl** · [use none]".
  2. Or default to an empty program for chart runs.
  3. Offer "Clear terminal when opening another document" in Settings.
  4. Suppress echoing `true.` for event sends made from buttons or the
     diagram, since the diagram and trace already show the effect.
- **Rating.** Benefit Medium · Effort S–M · Risk Medium. Option 1 changes
  wording only; option 2 changes behaviour.

### D8 The Logger is a protocol log, not a statechart debugger (Observed)

![Logger trace](img/08b-logger-trace.png)

- **What happens.**
  - The Logger is newest-first.
  - Each trace step is a separate card about 35 px tall that holds one
    line.
  - `macrostep_complete` entries separate steps, but nothing groups them.
  - Entries name the node (`swi-wasm`) but not the chart, so two charts'
    traces would mix.
  - Variables appear as `_63392`.
  - Entries are not linked to the diagram.
- **Proposal, for experts.** Add a statechart-aware **Trace** view in the
  run area:
  - one row per macrostep: event, then transitions, then the resulting
    configuration;
  - oldest-first, auto-scrolling;
  - filtered to the followed chart;
  - clicking a row highlights that configuration on the diagram, which is
    replay without re-execution.

  Keep the Logger as the raw protocol view.
- **Proposal, for novices.** Show the same rows in plain language:
  "**pause** → left *play*, entered *interrupted*".
- **Rating.** Benefit High · Effort M · Risk Medium. This is a new view; if
  it lands, consider removing the SXML-trace filter from the Logger.

### D9 No stepping or time travel (Observed absence; the value is Inferred)

- **What happens.** Eventless chains such as gcd complete instantly, and
  only the trace shows what happened.
- **Proposal, later.** Use the replay above (D8) first, since it needs no
  runtime changes. A real "step one microstep" mode would need runtime
  support, which belongs upstream, and should be weighed against
  complexity.
- **Rating.** Benefit Medium (experts) · Effort L · Risk High.

### D10 Run is allowed with reported errors, and the error is unreadable (Observed, defect)

![Startup error as char list](img/09-startup-error-char-list.jpg)

- **What happens.**
  - The problems strip showed "Transition target "nowhere" does not
    exist", yet **Run** was enabled.
  - Running printed `Statechart startup error:
    [s,x,m,l,'_',s,c,h,e,m,a,:,v,a,l,i,d,a,t,e,…]`.
  - `output-format.js` expects a quoted string and receives a character
    list from the browser node.
  - `diagram.js` blocks Run only when the XML cannot be read (`stale`),
    not for schema errors.
- **Proposal.** While the problems strip has errors, disable Run, with the
  tooltip "Fix 1 problem to run" and a click that focuses the first
  problem. Fix the formatting so a code or character list is turned into
  text; the root cause may be upstream in `swi-wasm-node`.
- **Rating.** Benefit High · Effort S · Risk Low.

### D11 The Inspector is cramped for Prolog actions (Observed)

- **What happens.** A transition's **Actions** is a one-line field with
  horizontal scrolling (`retract(coins(N)), N1 is N+1, assert…`). Guard
  and action labels in the diagram are cut off with "…".
- **Proposal.**
  - Make Actions an auto-growing multi-line field in a monospace font,
    with the same Prolog colouring as the editor.
  - In the diagram, show the full label on hover.
  - Add an "open in source" link that jumps to the element.
- **Rating.** Benefit Medium · Effort S · Risk Low.

---

## 6. Findings: terminology, consistency and feedback

| ID | Observation | Why it matters | Proposal | Benefit / Effort / Risk |
|---|---|---|---|---|
| T1 | The terminal's **Restart** tooltip on the browser node says "Restart the browser node", and a confirm dialog warns that actors stop. The tour and guide say it "starts a new session, forgetting its bindings". | The same icon does very different things on different nodes; on the browser node it also kills a running chart. | Use one meaning per label: "New session" versus "Restart browser node". Use a different icon for the destructive one, and say in the tour that it stops charts. | H / S / Low |
| T2 | The empty-chart template writes `<!-- <example events>`. The empty-state hint says `<!-- <examples> -->`. The panel heading says **Example queries**, and the tour says **Send events**. | Four names for one thing. | Choose **Example events** in SXML mode and **Example queries** in Web Prolog mode, and accept both tags silently. | M / S / Low |
| T3 | `untitled.sxml` but `01 pause-and-resume.xml`. | Which extension should a user save as? | Use one extension, and say which one in the Save dialog. | L / S / Low |
| T4 | Web Prolog mode has a **Runner** tab. In SXML mode the Runner's content (description and example buttons) is the top of the **Terminal** tab. | The same content lives in different places per mode. | One **Run** area in both modes (see section 11, Option A). | M / M / Low |
| T5 | **Save** downloads a file and clears the ✱ marker. Studio does not show this as a download, and there is no list of saved documents. | Users believe the work is saved in Studio. Recovery after a reload works but is invisible until needed. | Label it **Download** (⌘S), or add a browser-local "My documents" list. Show "Download started" more visibly. | M / S (label) or M (list) / Low |
| T6 | **Split** always opens a menu (side by side or stacked) instead of switching, so two clicks are needed. In the screenshot script, a single click on Split left Source view active (img/13, img/08). | Inconsistent with the Source and Diagram buttons beside it. | One click switches to Split with the last-used arrangement; a small ▾ opens the menu. | M / S / Low |
| T7 | The diagram toolbar has 11 icon-only buttons; direction, horizontal spacing and vertical spacing use near-identical glyphs. | Recognition fails; users must hover each button (heuristic 6). | Group them under one **Layout ▾** menu with labelled items. Keep Fit, zoom and Run as icons. | M / S / Low |
| T8 | Feedback for diagram actions appears only in the bottom status line: "Unmatched event: push", "New state s0 added · name the event…", "Renamed s0 → bonus · references updated". It stays there until replaced, even after Stop. | Good messages, but placed far from the focus of attention, and stale. | Show a brief toast near the canvas, or flash the event chip red for "unmatched", and clear stale messages. | M / S / Low |
| T9 | Discarding changes and restarting the node use native `confirm()` dialogs. | Unstyled, blocking, and unclear about which option is safe. | Use an in-app dialog with explicit verbs: **Discard and open** / **Keep editing**. | L / S / Low |

---

## 7. Findings: onboarding, examples and the tour

### O1 The welcome dialog speaks only to Web Prolog (Observed)

![Welcome](img/01-welcome.png)

- **What happens.** "Write Web Prolog programs and run them on the browser
  node or on remote nodes, with a terminal, examples and a protocol
  logger." Statecharts are not mentioned.
- The dialog came back on a later visit, a reload, because the box was not
  ticked.
- **Proposal.**
  - Offer two clear entry points: **Learn statecharts** and **Write Web
    Prolog**. Each opens the right mode and example, with a short tour.
  - Show the dialog once by default, not until it is opted out.
- **Rating.** Benefit High · Effort S · Risk Low.

### O2 The tour is a tour of the furniture (Observed)

![Tour step 15](img/10-tour-step-15.png)

- **Structure.** The 23 steps follow the panels, not tasks:
  - steps 1–12: Web Prolog, the shared database, Logger, Network and the
    node menu;
  - steps 13–22: SXML;
  - step 23: Settings.
- **Content.** Most steps describe three or four controls each, using icons
  inline in the text. The tour presses the buttons itself, so the user
  never acts.
- **Placement.** Cards often cover what they describe: step 3 covers the
  toolbar, and step 15 covers the chart it explains.
- **Done well.** Running in an iframe copy is excellent; it is safe to
  explore.
- **Proposal.**
  - Replace the one long tour with three short, task-based tours of 4–6
    steps, started from where they apply:
    1. **Your first statechart**: open, run, send an event by clicking a
       transition, watch the history.
    2. **Edit a chart**: add a state, name an event, see the source follow.
    3. **Web Prolog basics**: example query, terminal, more answers.
  - Ask the user to perform each step ("Click **pause**"), and advance on
    success.
  - Leave the shared database, Network and node menu to contextual help
    (an ⓘ in those panels).
  - Place cards beside their target, never over it.
- **Rating.** Benefit High · Effort M · Risk Low. This replaces existing
  content rather than adding to it.

### O3 Examples carry no learning path (Observed)

- **What happens.**
  - The examples are a flat list of names: "02 spaghetti", "03 emotions",
    "08 closure", "11 boxshop-1"…
  - The numbering suggests an order, but nothing says what each example
    teaches or how hard it is.
  - Their explanatory comments are good, but they live in the source, and
    the side panel shows the first line, with **Read more**.
  - The guide notes that the tutorials are not in Studio yet.
- **Proposal.**
  - Give each example in the list a one-line summary and concept tags
    (*history*, *parallel*, *deferred events*, *datamodel*, *actors*).
    Group them as **Basics → Hierarchy → Concurrency → Data → Actors**.
  - When an example opens, show its full description in the run area
    rather than one line.
  - Link the related tutorial when one exists.
- **Rating.** Benefit High · Effort M · Risk Low.

### O4 Code colouring is off by default, contrary to the guide (Observed)

![Settings in the tour](img/17-tour-settings-colouring-none.jpg)

- **What happens.** `normalizeCodeColoring` and `normalizeSxmlColoring`
  default to `none`. `STUDIO_GUIDE.md` says the colouring is Web Prolog's
  and that "Settings can turn it off". Both editors show monochrome text.
- **Proposal.** Default to `prolog` and `xml`. This preference is shared
  with the demonstrator, so check its default there too.
- **Rating.** Benefit Medium · Effort S · Risk Low.

---

## 8. Accessibility, responsiveness and a heuristic scorecard

### Accessibility (Observed)

**Good:**
- `lang="en"`, and header, main, aside and footer landmarks.
- Tabs use `role=tab` with `aria-selected`.
- No unnamed buttons.
- Polite live regions for status.
- A visible focus ring.
- A labelled split menu with arrow-key support.

**Problems:**

- **A1 The diagram is not keyboard-operable.**
  - The SVG is a single focusable `role=img`.
  - Tab from the canvas goes straight to "Resize side panel".
  - States and transitions cannot be focused, so keyboard and screen-reader
    users can reach the Inspector only for the whole chart.
  - *Proposal:* an **Outline** view, a tree of states and transitions
    synchronised with the selection. It also serves experts as a navigator
    for large charts. Add arrow-key movement between states.
  - Benefit Medium–High · Effort M · Risk Low.
- **A2 Muted 11–12 px text is just below AA contrast** (4.35–4.42:1). This
  covers tab labels, header button labels, toolbar captions and Logger
  timestamps. Darken `--muted` slightly. Benefit Low · Effort S.
- **A3 Small default type.** Most of the chrome is 11–13 px. There is a
  scale setting, but it is hidden in Settings, which is off-screen in SXML
  mode (L1).
- **A4 Shortcuts are documented but not discoverable** (t, 0, +, −,
  Escape, Delete). *Proposal:* add them to the tooltips ("Fit (0)") and to
  a "?" shortcut sheet.

### Responsiveness (Observed)

- **1280 and 1024 px.** The header and tab-strip buttons collapse to icons,
  which is sensible. The side panel keeps 320 px while the diagram shrinks
  to 81 % or less (img/11). L1 persists.
- **390 px (phone).**
  - The SXML mode tab loses its label, leaving a blank pill beside "PL"
    (img/12).
  - The side panel (terminal and Inspector) has no visible entry point.
  - The diagram toolbar wraps into four rows.

  *Proposal:* declare phone width view-only (diagram and source, read-only)
  and say so, rather than half-supporting editing. Fix the missing label.

### Scorecard against Nielsen's ten heuristics

| Heuristic | Rating | Main evidence |
|---|---|---|
| 1 Visibility of system status | ⚠️ Weak | Chart status only in tooltips (D6); "Ready" in the status bar refers to the terminal; layout shift (L1) |
| 2 Match with the real world | ⚠️ Mixed | Statechart concepts are drawn well, but events are sent as Prolog messages (D3); Save is really a download (T5) |
| 3 User control and freedom | ✅ Good | Tour sandbox, unsaved-change recovery, undo across diagram and source edits, confirm before discard |
| 4 Consistency and standards | ⚠️ Weak | Restart semantics (T1), example-comment tags (T2), extensions (T3), Runner versus Terminal (T4), Split opens a menu (T6) |
| 5 Error prevention | ⚠️ | Run allowed with errors (D10); editing while running is blocked without explanation (D5) |
| 6 Recognition rather than recall | ⚠️ Weak | Icon-only toolbars (T7), hidden transition-click (D4), shortcuts not shown (A4) |
| 7 Flexibility and efficiency | ✅/⚠️ | Keyboard shortcuts and direct manipulation exist; there is no Run in Source view (D1) and no keyboard path into the diagram (A1) |
| 8 Aesthetic and minimalist design | ⚠️ | Clean visual style, but five permanent regions and duplicated routes (L4, L5, D2) |
| 9 Help users recover from errors | ⚠️ | Precise problems strip ✓; startup error as a character list ✗ (D10); "Unmatched event" is shown far from the action (T8) |
| 10 Help and documentation | ⚠️ | A thorough guide and tour, but organised by feature rather than task (O2); examples have no summaries (O3) |

---

## 9. Prioritised improvement plan

The ordering weighs benefit against effort and against the risk of adding
complexity. Items marked **(−)** remove or consolidate controls.

### Phase 1: quick wins (each S effort, low risk)

1. **Fix the side panel overflow (L1).** Move Settings to the header **(−)**,
   and clip the side panel so `main` can never scroll.
2. **Make the diagram readable by default (L2).** Open SXML in Diagram view,
   or a stacked split, and set a minimum fit zoom.
3. **Keep zoom and position stable across edits (L3).**
4. **Put Run / Restart / Stop in the editor tab strip (D1)**, together with
   a **run-status chip** (D6).
5. **Add a "Chart running — Stop to edit" banner (D5).**
6. **Disable Run while there are errors, and fix the character-list
   message (D10).**
7. **Hint that transitions are clickable** (cursor, hover, first-run tip)
   (D4).
8. **Tidy terminology:** Restart (T1), example tags (T2), extension (T3),
   Save versus Download (T5), and Split as one click (T6).
9. **Turn code colouring on by default (O4).**
10. **Show the welcome dialog once, with two doors:** Learn statecharts and
    Write Web Prolog (O1).
11. **Remove duplicated routes (−):** the Open example submenu (L4), spawn
    and halt from the event buttons (D2), Shared DB from the node menu or
    the tab strip, and Network from the node menu or the side tabs.

#### Phase 1 as built (14 December 2026)

Items 1–11 are in place, with these choices:

- **1.** Settings stays in the side panel, because SXML Studio's CSS needs
  `#tab-settings` there. Instead, in a panel narrower than 460 px only the
  chosen tab keeps its label; the others show their icons, with titles.
  `.studio` is clipped, so the workspace cannot scroll sideways.
- **2.** SXML mode has a view and arrangement of its own (`chartView`,
  `chartSplit`), stacked by default. Automatic fits stop at 70%; a chart
  too large for that shows from its top left corner. **Fit** and the 0 key
  still fit the whole chart.
- **3.** An edit of the same chart (at least half its state ids kept) keeps
  the zoom and position. It refits only when the edit takes the drawing out
  of view and the user has not moved it.
- **4–5.** Run (with its label), Stop and a Running / Finished chip that
  names the innermost active states now sit in the tab strip. A banner over
  the diagram and a note in the Inspector carry a Stop link.
- **6.** Run is disabled while the model reports an error-severity problem;
  its title gives the count. Startup errors written as a character list now
  read as text.
- **7.** The banner says "Click a transition to send its event". Transition
  labels get a tinted background while a chart runs.
- **8.**
  - Restart: the terminal says **New session** on a remote node and
    **Restart browser node** on the browser node.
  - Example tags: the chart Runner is headed **Example events** and now
    also reads `<!-- <example events> -->`, the tag a new chart is given.
    Before, it read only `<examples>`.
  - Save is **Save to file**, not "Download", because in Chrome it really
    writes a file through the file picker.
  - Split switches on the first click; a second click opens its menu.
  - **T3 (.sxml versus .xml) is left open:** the examples are shared with
    the demonstrator.
- **9.** Studio has colouring on unless it is set to `none`. The
  demonstrator, which shares the keys, keeps its own default.
- **10.** The welcome offers **Learn statecharts** (opens example 01 in SXML
  mode), **Write Web Prolog** and **Take the tour**. Any way out of it marks
  it seen; the checkbox is gone.
- **11.**
  - The Open menu is gone: Open opens a file, and examples come from the
    Examples panel.
  - The chart Runner leaves out spawn and halt queries, since Run uses the
    chart's own spawn query.
  - The node menu no longer has Shared DB or Show the network.

### Phase 2: workflow improvements (M effort)

12. **A run area for charts (D3, D7, D8):** status, current configuration,
    an **Events** palette and a macrostep **Trace** with click-to-replay,
    replacing the event buttons and the need for the Logger's SXML filter
    **(−)**.
13. **Task-based mini-tours** replacing the 23-step tour (O2) **(−)**.
14. **Example cards** with summaries, concept tags and grouping; the
    Examples panel collapses after a choice (O3, L4).
15. **Group the layout tools under one menu (T7) (−),** with labelled
    tooltips and shortcuts (A4).
16. **Make the program–chart coupling explicit (D7).**
17. **An auto-growing Prolog field for actions, and full labels on hover
    (D11).**

### Phase 3: structural (L effort, decide deliberately)

18. **An Outline view of the chart (A1),** for keyboard use, accessibility
    and navigating large charts.
19. **Reorganise the layout** around one of the alternatives in section 11.
20. **Step and replay debugging with runtime support (D9).** This belongs
    upstream and is worth it only if experts ask for it after D8.
21. **A clear stance on mobile:** view-only.

### Classification summary

| Item | Benefit | Effort | Complexity risk |
|---|---|---|---|
| 1 Side panel overflow | High | S | Low (removes) |
| 2 Readable diagram default | High | S | Low |
| 3 Stable zoom | Medium | S | Low |
| 4 Run controls + status chip | High | S | Low |
| 5 Running banner | High | S | Low |
| 6 Run guard + error text | High | S | Low |
| 7 Clickable-transition hint | High | S | Low |
| 8 Terminology | Medium | S | Low |
| 9 Colouring default | Medium | S | Low |
| 10 Welcome doors | High | S | Low |
| 11 Remove duplicates | Medium | S | Negative (simplifies) |
| 12 Run area for charts | High | M | Medium |
| 13 Mini-tours | High | M | Low (replaces) |
| 14 Example cards | High | M | Low |
| 15 Layout menu | Medium | S | Negative (simplifies) |
| 16 Program–chart coupling | Medium | S–M | Medium |
| 17 Actions field | Medium | S | Low |
| 18 Outline view | Medium–High | M–L | Low–Medium |
| 19 Layout reorganisation | High | L | Medium |
| 20 Step debugging | Medium | L | High |
| 21 Mobile stance | Low | S | Low |

---

## 10. Observed problems compared with design preferences

**Observed, and reproducible by anyone:**
- L1, L2, L3;
- D1, D4, D5, D6, D7, D10;
- T1, T2, T3, T5, T6;
- O1, O4;
- A1, A2;
- the mobile label.

**Inferred from observation.** These are likely, but should be confirmed
with real users:
- that novices struggle with `$Pid ! e` syntax (D3);
- that the feature tour does not build a mental model (O2);
- that the shared terminal confuses users (D7).

**Preferences.** These are reasonable people's choices:
- where colour mode and the Demonstrator link belong (L5);
- whether the Examples panel collapses or moves to a launcher (L4);
- grouping the layout tools (T7);
- the choice among the layout alternatives below.

**Not tested:**
- remote nodes (N1–N4) and sign-in;
- the shared database Apply flow in depth;
- inline subcharts;
- the Network sequence diagram under load;
- screen readers;
- dark mode contrast;
- real users. This is an expert review, not a user study. A five-user test
  of tasks N1–N7 would confirm the inferred items cheaply.

---

## 11. Alternative organisations of the interface

### Option A: a mode-specific workbench (recommended)

Keep the two modes, but give each the layout its main task needs.

```
┌ header: brand · node ▾ · [Learn | Build] · Tour · ⚙ ────────────────────┐
│ [Web Prolog | SXML]  doc name ✱   [Source|Split|Diagram]  ▷ Run ■ ● Running · s2 │
├──────────────────────────────────────────┬─────────────────────────────┤
│                                          │ Inspector  |  Run           │
│               Diagram (large)            │  ─ Events: [play][pause]…   │
│                                          │  ─ State: game › play › s2  │
│   source as a collapsible drawer         │  ─ Datamodel                │
│                                          │  ─ Trace (macrosteps)       │
├──────────────────────────────────────────┴─────────────────────────────┤
│ ▸ Terminal · Logger (bottom drawer, shared, collapsed by default in SXML) │
└──────────────────────────────────────────────────────────────────────────┘
```

- **Run controls** sit in the document bar (D1).
- **The side panel has two tabs** in SXML mode: Inspector and Run. That
  fixes L1 by construction.
- **Terminal and Logger move to a bottom drawer** shared by both modes,
  where experts expect a console. Novices rarely need it open.
- **Examples become a launcher,** reached from the empty state or from the
  document name's menu.

### Option B: an activity bar (an IDE convention)

- A narrow vertical icon rail on the left, with Examples, Shared DB,
  Network, Outline and Settings, opens one switchable side panel.
- The centre holds the editor or diagram.
- The bottom panel holds Terminal and Logger.
- **For:** it scales well as features grow, and experts know it.
- **Against:** it is more IDE-like, which suits Erik better than Nadia.

### Option C: Learn and Build as separate stances

- **Learn:** a narrative column with the example's explanation and tasks
  ("Send **pause**. Which state is lit? Now send **resume**…") beside a
  large diagram. No source by default; events as buttons.
- **Build:** today's full Studio.
- **For:** it addresses the novice persona directly, and could host the
  missing tutorials (O3).
- **Against:** two experiences to maintain. It is best built only if
  teaching is a primary goal.

**Recommendation.** Start with phase 1, which is compatible with all three
options. Then move towards Option A: it keeps today's concepts, removes
more than it adds, and puts the statechart loop (*edit, run, send, observe*)
in one place. Consider Option C's narrative panel as a later addition to
Option A's Run tab, rather than as a separate mode.

---

## Appendix: screenshots

| File | Shows |
|---|---|
| `01-welcome.png` | The first-visit welcome dialog (Web Prolog only) |
| `02-web-prolog-mode.png` | Default Web Prolog mode at 1440×900 |
| `03-sxml-split-default.png` | An SXML example in the default Split view (53 %) |
| `04-side-tabs-clipped.png` | Logger clipped and Settings off-screen |
| `05-diagram-running.png` | A running chart in Diagram view; the terminal reports loading ping-pong.pl |
| `06-inspector-while-running.jpg` | Inspector disabled while running, with no explanation |
| `07-sxml-source-view.png` | Source view with no Run control |
| `08-logger-shifts-layout.png` | After clicking Logger: the workspace has shifted, Examples are cut off, and Split did not switch on one click |
| `08b-logger-trace.png` | Logger cards with JSON API traffic |
| `09-startup-error-char-list.jpg` | Run allowed with an error; the error printed as a character list |
| `10-tour-step-15.png` | A tour card covering the diagram it explains |
| `11-1024-sxml-split.png` | 1024×768: diagram about 250 px wide |
| `12-mobile-sxml.png` | 390 px: blank SXML tab label, no side panel |
| `13-split-opens-menu.jpg` | Split opens a menu instead of switching |
| `14-split-diagram-43pct.jpg` | 43 % diagram with an unscaled selection toolbar |
| `15-turnstile-unmatched-event.jpg` | "Unmatched event" shown only in the status bar |
| `16-network-tab-shift.jpg` | The same layout shift after clicking Network |
| `17-tour-settings-colouring-none.jpg` | Settings: code colouring defaults to None |
