# A guide to Trinity Studio

Trinity Studio lets you edit and run Web Prolog programs and SXML
statecharts. Open `/studio` on your local home node to run queries there.
Open `/studio?node=swi-wasm` to run them in your browser.

## The page at a glance

Choose **Web Prolog** or **Statechart** in the centre of the header.
The node menu, colour controls and **Help** are on the right.

Choose **Discovery Hub** to browse the public register and globe.
Studio loads the public site when you first select this tab. Choose
**Open separately** to open the Hub in a new browser tab. Browsing the
register leaves your execution node unchanged. Return to either editor
to continue your session. Your Hub filters stay in place until reload.

**Undo** and **Redo** come first in the source toolbar and move with the
file commands to the Chart toolbar in Chart-only view. XML and Chart
share one history. The editable Shared DB has its own Undo and Redo.
The pane controls sit just to the left of the Terminal divider.
Each mode keeps its own document. A star beside a name marks unsaved
changes. A green dot above the Terminal indicates a running chart.

The heading above the **Terminal** shows when you can enter a query,
request another answer or respond to an input prompt. While Studio follows
a chart, the second line shows its live state and actor PID, even when
you inspect a past step. The prompt can be ready while the actor runs.

The **Terminal** stays beside the editors in both modes. The same session
and its output stay in view when you change modes or open another side
tab. Drag the vertical divider to resize the Terminal, or focus the
divider and use the arrow keys. Studio remembers a width for each mode.

The **side panel** initially shows **Logger**. **Settings** and **Logger** are available
in both modes. On a local Prolog Web, **Network** shows nodes and messages.
On a standalone browser node, **Messages** shows the local actors.
Try opening the ping-pong example and running `ping_pong.` from **?-**.
Select an actor heading to isolate its messages, then **Show all lifelines**
to return to the full diagram. In a narrow panel only the selected tab shows its label.
Hover over an icon to read its name.

The **status bar** shows the runtime, the node and the connection in use.

**On a first visit** you can choose how to begin.
- **Try Web Prolog** opens **Queens**. Choose the query in **?-** and try **Next**.
- **Learn statecharts** opens **Pause and resume**. Choose `statechart_spawn`
  from **?-**, find **s1**, then send `play` to move to **s2**.
- **Choose a guided tour** opens Help.
- **Start using** opens your current workspace directly.

The welcome screen appears on the first visit. Choose **Settings → Welcome
→ Show now** to reopen it. Turn on **Show welcome screen on startup** to
see it every time you open Studio. The terminal greeting is independent.

## Nodes

Every query runs on a node. Studio works with three kinds of node, chosen
by what the node announces.

**The browser node.** It runs SWI-Prolog compiled to WebAssembly in a Web
Worker of the page, with no server.
- It is an ACTOR node, so every example runs on it.
- Its actors are Workers of their own.
- Its shared database can be edited (see
  [The shared database](#the-shared-database)).
- On it, a chart's datamodel notes show the chart's live facts (see
  [Running a chart](#running-a-chart)).

**Remote nodes**, by profile:
- **ACTOR** nodes (N3, N4) are reached over a WebSocket. A session there is
  a stateful toplevel actor.
- **ISOTOPE** nodes (N2) are reached over HTTP. A session there is a
  semi-stateful toplevel that the node keeps between requests.
- **ISOBASE** nodes (N1), and relation-only nodes such as the Discovery Hub
  (N0), take stateless `/call` requests. The program goes with every
  request.
- On a WORKBENCH node, choose **Settings → WORKBENCH execution**.
  ACTOR is the default and supports statecharts. Choose ISOTOPE for
  an HTTP session or ISOBASE for independent requests. Studio remembers
  the choice for this site. Changing modes starts a new session after
  confirmation and keeps your editor text. Resetting Settings restores
  ACTOR. The node still advertises WORKBENCH.

**The node menu.** It says what the node announces:
- its profile and its authentication;
- what it serves.

It also has:
- **links to Studio on other nodes:** the browser node, the Discovery Hub
  and N1–N4. Node links open a separate tab. Your current session and
  its chart stay in the original tab;
- **the admin console,** for an admin;
- **Sign in and Sign out** on a page served apart from the node.
- **Reconnect** on remote nodes, including a node serving Studio itself.
  This starts a new session. Unsaved editor text and your query draft stay
  in place. Earlier bindings and outstanding requests do not carry over.

If an ACTOR connection drops, the Terminal shows **Disconnected**.
A query might already have taken effect on the node. Studio does not
resend it automatically. Check the node before repeating a command that
spawns an actor or changes data. If Reconnect fails, check the node and
your sign-in, then choose **Reconnect** again.

**On a local Prolog Web,** the menu lists the local hub's nodes instead,
each with its status, port and profile. The menu asks the hub again each
time it opens. With the launcher's admin token it can start a new node.
The network itself is the **Network** side tab's.

## Opening files and examples

Click the folder icon (**Open**) in the header. Choose **Open local file…**
for a file on your computer. Choose **Open example** to see the examples
for the current mode. You can also use the arrow keys to navigate the
menu, Enter to select an item and Escape to go back.

See [Examples to try](STUDIO_EXAMPLES.md) for a task and an expected
result for each program and chart. For a first run, try **01 queens**
in Prolog or **01 pause-and-resume** in Statechart. Open **?-** in the
Terminal and choose the first query to run it.
By default, Studio asks before replacing unsaved work.

A link ending in `#06` opens the ping-pong program. A link ending in
`#sxml-01` opens the first statechart. A link leaves unsaved work alone.

On a first visit with an empty editor, Studio opens ping-pong on an ACTOR
node and queens on the others.

### Automatic example updates

When you return to Studio, it checks the example restored in each
editor the first time you open that mode. If the bundled copy has
changed and yours is untouched, Studio loads the new version and shows
**Updated example** followed by its name. If the download fails, you
can keep working with the restored copy. Studio tries again on your
next visit.

Studio keeps unsaved edits, including changes you make while the update
downloads. Opening a local file, saving an example to a file or renaming
it gives you an independent document. Studio leaves those documents alone.

If you want the latest example as well as your edits, save your work
to a file first. Then choose **Open → Open example** and select the
example again. Each browser keeps its own recovery copy for each site,
so the document you see on n3 can differ from the one on n4.

## Writing a program

**The editor** holds one Web Prolog document and one SXML document, one per
mode. Each has its own undo history. Long lines stay on one line. Use the horizontal scrollbar when a line
extends beyond the editor, including in Shared DB.

**Keyboard focus.** Tab indents while you edit. Press Escape to move focus
to the scrolling area, then Tab or Shift+Tab to leave the editor. Enter
returns to editing. Tab and Shift+Tab move directly out of the Terminal.

- The code colouring is Web Prolog's: its built-in predicates are
  highlighted. It is on until Settings turns it off.
- **Find and replace** searches the document.

Use **New** in the editor toolbar to start a document. Click its name in the tab
strip to rename it. **Save to file** writes to your computer or downloads
a copy if the browser cannot write directly to the file. **Save to file
as…** saves a copy under another name. **Undo** and **Redo** are in the
editor toolbar. New statecharts use **.xml**, matching the bundled examples.
Studio still opens **.sxml** files and keeps their existing names.

After a direct save, the line below the editor shows **Saved to file**.
**Download started** means the browser took over. Check its downloads
for the file. If you open another document while you have unsaved edits,
**Keep editing** or Escape cancels the change.

Studio keeps a recovery copy of each document in this browser, including
unsaved changes, and restores it on reload. **Recovered unsaved changes**
appears when you first view a restored draft. Save to a file to keep a copy
outside the browser.

## Example queries

Open **Queries** (`?-`) on the Terminal toolbar. The menu lists the example
queries for the current program or chart. Use the arrow keys to browse,
Enter to run a query and Escape to close the menu. The Terminal receives
focus when you run a query.

Click a query to run it from the beginning. If more answers are available,
**Next** continues the current query. Clicking the query again keeps the
answer on screen and starts a fresh search. If the Terminal is busy, the
query waits until it is ready. Click **Cancel** to remove a waiting query.

To add a query to the menu, include it in a comment like this one
in your program.

```prolog
/** <examples>

?- queens(8, Qs).

*/
```

## The terminal

The terminal runs queries on the node. It works like a Prolog toplevel.

**Running a query:**
- **The program goes first.** Before a query, the terminal loads the
  editor's program into a fresh session if the program has changed. A
  change counts from the next query on. **Next** continues with the
  program that was loaded when the current query began.
- **If loading fails** on the browser node or a native ACTOR node, the query does
  not run. Click a problem with a line number to go to that line in the
  Web Prolog editor. Fix the source and press Enter in the Terminal to
  retry the retained query, or select it again from **Queries**.
- **Typing a query:** type it at the `?-` prompt and end it with a full
  stop. The terminal shows the answer and what the program printed.
- **Correcting a query.** If the full stop is missing or the node reports a
  query syntax error, edit the retained goal at the prompt and press Enter.
  A browser query syntax error can end the Prolog session. Studio replaces
  that session and reports when it has cleared earlier bindings. Linked
  actors can exit with the session. Check the Logger for the chart PID
  before starting another copy.
- **More answers:** when an answer has more to come, `;` or space asks for
  the next one, and Enter stops. **Next** continues the current search.
  Choosing a query from **?-** keeps the displayed answer and starts
  a new search, even if you choose the same query again.
- **Earlier bindings:** `$X` refers to the binding of `X` in an earlier
  answer, as in SWI-Prolog. `Pid = …` followed by `$Pid ! hello.` is the
  common case.
- **Charts:** in a query, `src_text(<editor>)` stands for the SXML editor's
  text. That is how a chart is spawned from what you are editing.

**Input.** Answer `read/1` directly in the Terminal in either mode.
Type a Prolog term such as `yes.` at the `|:` prompt, including the final
full stop, and press Enter. **Abort** cancels the running query even
when it is waiting for input. Abort discards a partially typed response.

**Actor failures.** A PID from `spawn/3` means the actor was created.
Its goal can still fail. With `monitor(true)`, the spawning actor receives a
`down` message when the child exits. If you spawned it from the Terminal,
**Flush** prints and removes pending messages, including any exit reason.
Use `receive/1` instead if you need to keep other messages in the mailbox.

**Long-running queries.** After a short delay, the Terminal reminds you
how to cancel a query. This can happen during a calculation or while
waiting for a message. The reminder does not indicate a timeout.

**Terminal controls**

If the panel is narrow, widen it to reveal **Flush**, **Clear** and the
session controls. The four query buttons stay visible.

- **H** recalls one of the last 50 distinct queries for editing. Replies to
  `read/1` stay out of this list.
- **Run** submits the query at the prompt. It becomes available
  as soon as you type or recall a query.
- **Flush** (the toilet icon) runs `flush.` on an ACTOR node.
- **Next** asks for the next answer;
- **Stop** ends the search and keeps the answer shown;
- **Abort** ends a running query. On a stateless node it cancels the HTTP
  request. The server may continue computing.
- **Clear** empties the terminal;
- **New session**, on a remote node, starts afresh, forgetting the
  session's bindings;
- **Restart browser node**, on the browser node, does that and also stops
  its actors, a running chart among them.

## The shared database

Every query and every actor on a node can use the clauses of the node's
shared database. **Shared DB**, at the right of the editor's tab strip, shows
it in a pane to the left of the program.

**On a remote node** it is shown read-only, as the node serves it at its
root, with Reload and Find. A node's shared database is fixed for as long
as the node runs.

**On the browser node** it is a document like the program, with New, Open,
Save, Save as, Find, rename and recovery.
- **Editing changes nothing yet.** **Apply** restarts the browser node with
  the document as its shared database. A badge says whether the document is
  what the node runs.
- **The Open menu** can also start a document from the browser node's own
  shared database, or from another node's.
- **It survives a reload:** the browser node starts with what was applied
  last.
- **On a local Prolog Web,** opened with the admin token, the pane also
  offers **Start a node with this database**. It starts a new local node
  with the document, or restarts an existing one with it.

## The Logger

The Logger shows the messages between the page and the node, newest first:
- queries and their answers;
- program output;
- errors and timings;
- on ACTOR nodes, the trace of running statecharts.

The Logger starts with **Info** and, where available, **SXML trace**.
While Studio follows a running statechart, only **SXML trace** is selected
by default. You can change filters for that run. When tracking ends, the
Logger restores your previous selection.

Turn on **API traffic** to inspect the protocol messages behind those
entries, including earlier messages still in the log. Studio remembers
your filter choices. The eraser clears the log, including hidden entries.

**Filters** choose what is shown:
- **Info**;
- **API traffic**: the protocol's own messages;
- **SXML trace**, on nodes that run statecharts: the events a chart
  received, the transitions they fired, and the states it is in.

## Statecharts in Statechart mode

**XML** and **Chart** are two editors for the same SXML document. They
share an undo history. Choose either editor or **Both** in the tab strip.
On first use Studio shows both editors side by side at widths of 1,500
CSS pixels or more. At smaller widths it starts with Chart. You can
change that choice at any time.

When both editors are visible, click **Both** again to choose **Side by
side** or **Stacked**. Drag their divider to adjust the proportions.
The Terminal stays to the right in every view. Studio remembers your
choice and the sizes of the panes.

### Editing the source

**Edit the XML, and the diagram follows.**
- **Problems** are listed under the editor, each with its line. While the
  XML cannot be read, the diagram keeps its last drawing, faded.
- **Format XML** tidies the indentation, and leaves the Prolog inside
  actions as written.
- **The source and the diagram select each other:** the cursor in the source
  selects the state or transition it is in, and a selection in the diagram is
  marked in the source's gutter.

### Editing in the diagram

**Selecting.** A click selects a state or a transition and shows it in the
Inspector.

**A selected state has a small toolbar,** from left to right:
- **add a child state;**
- **a transition to a new state;**
- **connect:** a transition to a state you then click;
- **delete the state.**

**More edits:**
- **Double-click a state's name** to rename it on the canvas.
- **Double-click a transition's label** to edit its event.
- **Double-click the chart's background** to add a state, or **inside a
  state's empty area** to add a child state there.
- **Double-click an inline chart** to open it.

**Keyboard navigation**

Tab from **Fit** into the diagram. A focus outline and a short key guide
appear. The diagram, XML source and Inspector share the selection.

- **Up / Down** visit states, actions and transitions. Each state's items
  follow it. **Left / Right** move between states in document order.
- **Home / End** select the first or last item.
- **Enter** moves focus into the Inspector. **Escape** closes it and returns focus
  to the diagram. Tab from a selected state to reach its editing tools.
- During a run, **Enter** on an event transition sends the event. Moving
  the selection alone sends nothing. Active states are included in the
  accessible names.
- **Delete** or Backspace deletes the selection;
- **t** turns the connect tool on and off. Select a source state, press
  Enter, select a target state and press Enter again;
- With the Inspector closed, **Escape** selects the whole chart;
- **0** fits the chart to the view;
- **+** and **−** zoom;
- **Ctrl** or **Command + Z** undoes, and with Shift (or Ctrl + Y) redoes.

**Every edit is written back to the source as one undoable change.** The
rest of the source keeps its formatting. Undo and Redo work on edits made
either way.

**Inline charts.** An inline chart, one spawned from a state, opens as a
document of its own, shown as `↳ name.xml`, with a way back to its parent.
Its edits are written back into the parent. Save, Open, New and rename act
on the parent.

### The Inspector

While editing, select a state or transition on the canvas or with the
arrow keys. The Inspector slides over the bottom of the Chart. Selecting
another item updates the same panel. The diagram keeps its zoom and moves
up only if needed to show the selection.

Drag the top edge to resize the Inspector, or focus the handle and use
Up and Down. Hold Shift for larger changes. It keeps that height when you
reopen it. Press **Escape** or click **×** to close it and keep the
selection. Click empty canvas to close it and select the whole chart.
With the diagram focused, press **I** to toggle the Inspector for the
current selection, including the whole chart. Opening or creating another chart
closes the Inspector before the new chart appears. Cancelling leaves the
Inspector open. Studio skips the animation if you prefer reduced motion.

During a run, use the sliders to inspect properties. Clicking an event
transition sends the event.

**For a state:**
- its ID and type;
- whether it is the initial state of its parent;
- its child states;
- its entry and exit actions;
- its transitions, with their priority order;
- its deferred events;
- its datamodel;
- the actors it spawns.

The **Subchart tools** move a state to another parent, duplicate a subtree,
and collapse or expand its children.

**For a transition:**
- its event pattern, or **After** with a delay in seconds, or eventless;
- its guard condition;
- its target;
- its actions;
- **Higher priority** and **Lower priority**.

The diagram and the source follow every change.

### Layout, navigation and export

**The layout is automatic,** by ELK. The diagram's toolbar tunes it:
- **Direction**: left to right, or top down;
- **horizontal and vertical spacing;**
- **Advanced layout** has settings for the whole diagram. Drag the dotted title or focus it and use the arrow keys to move the panel. With a parallel
  state selected, it also chooses how the regions are arranged: stacked,
  side by side, or following the chart.

These choices are kept in a `<layout>` comment at the end of the source.
They change the drawing only, never what the chart does.

**Moving around:**
- drag the background, or hold Space and drag anywhere;
- the zoom buttons zoom;
- **Fit** brings the whole chart back into view.

Studio fits the whole chart when you open it or resize its pane.
Compact charts sit a little higher to leave room for the Inspector.
If you zoom or pan, Studio keeps your view across resizes. Choose **Fit**
or press **0** with the diagram focused to resume automatic fitting.

**Save diagram** saves the drawing as SVG, for a vector image, or as PNG,
for viewing and sharing, optionally with a transparent background.

### Running a chart

**Prolog for queries** below the workspace names the Prolog document the
Terminal uses in Statechart mode. Switching modes keeps the same session.
Before a new query, including a chart spawn, Studio loads any changed
Prolog program. A syntax error there can prevent a chart from starting.

Choose `statechart_spawn` from **Queries** (`?-`) in any Statechart view. Once the chart
is free of errors, Studio can run its own spawn query or the default
`statechart_spawn(Pid, [src_text(<editor>)])`. The diagram lights up
the active states and marks transitions fired by the last event.
The Terminal heading shows the innermost active states and the actor PID.

A top-level final state ends the run and immediately restores editing.
Its green marker stays visible until you click a state, start editing
or try to save the chart. A final state inside another state can leave
the chart running.

When you type a `statechart_spawn` query using `src_text(<editor>)`,
Studio checks the current XML and chart definition before sending the
query. A chart error leaves the query at the prompt. Select the problem
in the editor, correct the source, then press Enter in the Terminal.

**While the chart runs**

- The diagram and Inspector are read-only. Layout controls stay visible
  but disabled. You can still zoom, pan and edit the XML.
- At the query prompt, the Terminal's **Abort** button becomes **Halt chart**.
  Its tooltip includes the actor PID. During a query, even while waiting
  for input, **Abort** cancels the query and leaves the chart running.
  **Next** and **Stop** are for a query with more answers.
- To end a run early, choose **Halt chart**. Studio keeps tracking the chart
  until the halt succeeds or the node reports an exit. A simple typed
  `statechart_halt($Pid, Reply, 1).` with a concrete PID or a bound `$Pid`
  is also recognised. Studio cannot infer the effect of an arbitrary
  compound goal from its success.

### Sending events

Click a transition to send its event. If the event has variables, Studio
asks you for a concrete event first. You can keep **Logger** or **Network**
open to watch the result. The Terminal heading shows the active states.

Open **Queries** (`?-`) on the Terminal toolbar. The menu shows the first line
of each query. Hover to see the whole query. Choose a query such as
`$Pid ! play.` to send an event or `statechart_halt($Pid, Reply, 1).`
to halt the chart and see its reply. Event commands are enabled while
Studio follows a running chart and the Terminal is ready. They target
that chart even if another query has changed the value of `Pid`. A query you type yourself, such as
`$Pid ! e.`, uses the current Terminal binding of `Pid`.

### Reviewing a run

Open **Logger** and select **SXML trace**. Step 0 shows initialization.
Each external event starts a new numbered step (a *macrostep*), including
the internal events and transitions it triggers. Newest lines appear first.

While following a chart, select an **In** line to highlight the reported
configuration or a **To** line to locate the transition. A transition can
precede its resulting configuration. The diagram shows the last configuration
reported at that point. On native nodes Studio infers the transition from
the source, targets and event. If several still match, it selects the source.

During review, clicking a transition only selects it. The actor keeps running,
and the strip above the canvas compares the selected step with the live state.
The **?-** menu identifies the live actor. Sending an event from that menu
reveals the result in the Logger while the diagram stays on the selected step.
**Latest trace** jumps to the newest entries without changing the diagram.
**Return to live** restores both the latest highlights and the newest trace. Clearing the log also
ends review. Review does not rewind the actor or its datamodel.

With the diagram focused, press **/** to search for
states, transitions and actions. Type part of a name or event and press
Enter to select the first match, or choose any result. This works during
editing and execution without sending events.

**Datamodel notes.** On the browser node, a chart's datamodel notes show its
facts as they are while it runs, with the ones that just changed marked.
After Halt they show the source again. Native nodes don't report the facts
yet, so there the notes keep showing the source.

### When tracking ends

Changing the chart definition, opening a different chart or following
another actor can leave the previous actor running. Studio stops highlighting
the old chart and keeps its PID above the Terminal. **Halt** in that notice
targets only that PID, even after you start a new chart. **×** dismisses
the notice without sending a message. The notice is a reminder, not a
liveness check.

A new spawn starts a separate actor. Restoring the old XML does not
reconnect the diagram. If you want to replace a chart, halt it first.
The list belongs to this session. A disconnect or restart clears it and
does not confirm that a remote actor has terminated.

## Terminal I/O in the Network diagram

Choose **Network → Actors** and turn on **I/O** to see which actor
wrote each line in the Terminal. Turn **I/O** off to follow just the
actor exchanges. The Terminal keeps printing either way. Studio remembers
this setting in your browser.

Try **Open → Open example → 26 distributed-ping-pong** on SWI-WASM,
n3 or n4. Choose `distributed_ping_pong.` from **?-**. Follow the first
round in the diagram.

1. Ping sends `ping(1)` to Pong on the other node.
2. Pong writes `Pong received ping 1.` An arrow carries that text from
   Pong’s lifeline to **Studio**.
3. Pong sends `pong(1)` back. Ping’s arrow to **Studio** reads
   `Ping received pong 1.`

With SWI-WASM, a solid arrow shows each remote write and a dashed
`browser_io_reply` arrow returns to the writer. On a native node,
a dotted arrow shows the output notice. Select an arrow to inspect
its text if the label is shortened. The diagram omits what you type
in response to a prompt.

After five rounds, the Terminal shows ten lines from the players and
`Match complete after 5 rounds.` If you see only the final line, check
whether the editor has restored an older draft. See
[Automatic example updates](#automatic-example-updates).

## The local Prolog Web

When Studio runs on the home node of a local Prolog Web, it shows the local
nodes as well.

**The Network tab** lists the local hub's nodes, each with its port, name,
profile and status. Choosing a node shows what the hub knows of it, with
actions:
- insert its address at the terminal's cursor;
- on the browser node, open its shared database in the shared database
  pane;
- open Studio on it.

When **Nodes** has no traffic but local actors have exchanged messages,
choose **View … actor entries** to see those exchanges.
Choosing **Actors** folds **Find nodes** to give the diagram more room.
Select **Find nodes** to reopen it.

**Find nodes** builds a discovery query from filters, such as a profile or
a predicate a node serves.
- The matching nodes are marked in the list.
- **Run in terminal** runs the query as an `rpc/2` to the hub, so the answers
  are ordinary bindings you can go on with.

**The sequence diagram** draws the messages between the local nodes and the
browser nodes as they happen: a lifeline for each endpoint, an arrow for
each message.
- **The arrow's style says what kind of message it is:**
  - a request is violet and solid;
  - a reply is green and dashed;
  - a notice, such as `down` or output, is blue and dotted.
- **Pauses** of more than 200 ms are marked.
- **Filters** hide the handshakes and the terminal I/O.
- **Lifelines:**
  - **choose:** a click on a heading shows only the messages to and from
    that lifeline;
  - **hide:** its × removes it;
  - **move:** drag its heading.
- **On the browser node** the diagram also draws the page's own actors.

### Inspecting actor messages

Open **Messages**, or choose **Network → Actors** on a local Prolog Web.
Run `ping_pong.` from the ping-pong example. Select an arrow to see the
reported message, time, sender and recipient. Select an × at the end of a
lifeline to see the exit reason. An exit signal requests termination.
An actor exit records that the actor actually stopped.

**Find message or PID** searches visible events by message, event kind,
actor name or PID. The first match is selected without hiding the rest of
the exchange. Use Enter and Shift+Enter to move between matches. With an
empty search, the arrows visit every event. Shift+Enter from no selection
jumps to the newest one. Escape closes the details and clears the search.

A **Send** records a send attempt. It cannot tell you whether `receive/1`
matched the message. Studio flags sends to a PID after its recorded exit
when both events are still in the diagram's history. The diagram retains
the latest 500 events. Message text may be abbreviated by the reporting node.

**Logger ↗** searches the current Logger filters for text containing the
selected PID. You can enable **API traffic** to include protocol entries.
A PID can occur in unrelated entries, and some messages omit it. Use
**Clear search** to restore the full filtered log. Returning to Messages
preserves the selection while the event remains visible.

**With the launcher's admin token** (`/studio?token=…`, a link from the hub
page):
- the tab starts a new node in one click;
- it stops, starts and restarts nodes;
- it shows a node's log.

Studio takes the token out of the address bar and keeps it for that tab
only.

## Settings

### Prolog language

Choose **Settings → Prolog language**. The default, **Portable Web Prolog**,
reads `"ab"` as the list `[a,b]`. **Native SWI-Prolog** reads it as a
string. The owl links to the SWI-Prolog homepage. In Portable mode,
the Trinity logo links to the Trinity homepage.
Try `X = "ab", string(X).` in each mode. A quoted DCG terminal matches
character atoms in Portable and integer codes in SWI-Prolog. Both modes
keep Web Prolog actors and the node’s existing permissions.

Confirming the change starts a fresh terminal session. Studio keeps the
editor text and ends the previous session, including running queries and
session actors. Cancel to continue where you were. Studio remembers the
choice in this browser for all documents. If a node offers only one
language, Studio selects it and locks the menu for that node. Your saved
preference returns when you connect to a node that supports it. Older
nodes without a language announcement use Portable. Browser-local
SWI-WASM offers both languages independently of the hosting node.

### Browser execution

**Settings → Browser execution** controls the browser node only.
Both options support both Prolog languages.

- **Web Worker** is the default. It runs the terminal away from
  the page thread so the interface stays responsive.
- **Main thread** gives Prolog direct access to the page through
  the DOM library. Use it only with trusted programs. Long queries
  can delay typing and other page interactions.

Switching while connected to the browser node starts a new session
after confirmation. The editor keeps its text. On a server node
the choice takes effect next time you select the browser node.
Studio remembers the choice in this browser.

In Main thread mode Studio reconsults the editor file before the
next query after an edit. Clauses removed from the file disappear.
Facts asserted separately at run time can survive a reconsult.
Reconnect to start with a fresh engine.

### Typography

**UI typography** adjusts the size (90–150%) and weight of the interface.
**Code typography** controls the font family, size (10–24 px) and weight
of Web Prolog and SXML source, the shared database, the terminal and
Network messages. **Reset fonts** restores both groups of defaults.

### Editor

Both source tabs and the shared database use the same preferences.

- **Show line numbers** starts on. **Highlight current line** starts off.
- **Wrap long lines** starts off. Wrapping affects the display only.
- **Show right margin guide** draws a line after the chosen number
  of columns. It starts off with **Margin column** set to 65.
- **Tab width** sets the width of tab stops and indentation. It
  starts at four spaces. Changing it leaves existing text intact.
- **Confirm before replacing unsaved edits** starts on. If you turn
  it off, opening another file or example or creating a new document
  can discard unsaved changes without warning.

**Web Prolog code colouring** and **SXML code colouring** are shared
with the demonstrator. Choose Built-in and XML respectively to enable
them, or None to turn either one off.

### Terminal

These settings apply to new output without restarting the session.

- **Show exception terms** shows the Prolog exception with its context
  abbreviated when the node supplies it. The default is a short diagnostic.
- **Hide local node in PIDs** shortens local identifiers in the terminal
  and Logger. Turn it off to see the node address during distributed work.
- **Show welcome message** controls the greeting at terminal startup.
- **Show system information** controls routine notices about loading
  source, replacing sessions and changing profiles. Errors stay visible.
- **Extra newline after query** leaves a blank line after a completed query.
- **Convert URLs to links** makes URLs clickable in commands and output.
- **Highlight Web Prolog predicates** emphasises calls such as `spawn/3`
  and `receive/1` independently of editor colouring.

Exception terms and extra spacing start off. The other five options start on.

### Defaults

**Reset all settings** restores Portable Web Prolog, Web Worker, font and
editor defaults, terminal preferences, panel layout and the first-visit
welcome screen. It keeps your documents, colour mode and code colouring.

All preferences are kept in this browser.

## Help and guided tours

Choose **Help** (the question mark in the header) to open this guide,
the [Examples guide](STUDIO_EXAMPLES.md), keyboard shortcuts or a guided
tour. Press **?** outside an editor or text field for the shortcut list.

Each tour runs in a temporary copy of Studio. Your programs and unsaved
changes stay in the original window. Use **Back** to revisit a step.
**Finish**, **Skip tour** or **Escape** returns you to your workspace.

- **Running a Prolog program** finds two solutions to Queens and uses
  Stop to finish the search. Try a four-row board afterwards.
- **Working with actors** follows messages between Ping and Pong,
  then starts a counter, asks for two counts and ends the actor.
  On a local Prolog Web the final step shows Network.
- **Editing and running a statechart** opens the Inspector and starts
  Pause and resume. Predict where each event will take the actor, then
  check the highlights and SXML trace. **Skip events** halts the chart
  and takes you to the last step.

When the chosen node cannot run actors, tours use the browser node.
