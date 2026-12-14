/* Web Prolog Studio's guided tour: its steps and where its card goes. The
   tour, its look (the copied studio-tour.css) and placeCard follow SXML
   Studio's js/studio-tour.js; the steps are Web Prolog Studio's own. A step
   says what to highlight (target, also, fallback) and how to arrange the page
   first (examples, view, side, shared, mode); run: true runs the open
   program's first example query. The SXML steps follow SXML Studio's on its
   Parallel example: chart opens the SXML example whose name starts so,
   select selects the diagram's first state of a kind ('state', one without
   children, or 'parallel'), menu opens a diagram toolbar panel, and
   runChart, sendEvent and stopChart run the chart, send it its first
   example event and stop it. In a step's text, {name} is the icon of that
   name. */
(function(root) {
  'use strict';
  var steps = [
    {title: 'Welcome to Web Prolog Studio', examples: true, view: 'split', side: 'runner',
      text: 'This tour uses a temporary copy of Studio, with an example open, to show its main features. Your own programs, including unsaved changes, stay untouched. Finish or skip to return to them.'},
    {title: 'Browse the examples', target: '#examples-panel', examples: true,
      text: 'The Examples panel lists the examples of the mode you are in, Web Prolog or SXML; one click opens one in the editor. {panel-left} Examples at the top, or Show examples panel in {settings} Settings, shows or hides the panel.'},
    {title: 'Open, create and save', target: '.source-toolbar [aria-label="Document actions"]', examples: false, view: 'split',
      text: '{folder} Open opens a document of your own, or an example from its Open example menu. {file-new} New starts an empty program, {download} Save saves it and {copy} Save as saves a copy. Unsaved work is recovered after a reload. An address ending in #06 opens example 06.'},
    {title: 'Write the program', target: '.source-pane .code-wrap', view: 'split',
      text: 'Write Web Prolog here. Before each query the terminal loads the program, so a change counts from the next query on. {search} Find and replace searches the program.'},
    {title: 'Read about it in the Runner', target: '#side-runner-panel', view: 'split', side: 'runner',
      text: 'The Runner describes the program, from its opening comment, and has a button for each of its example queries, the queries written as ?- Goal. in its /** <examples> */ comment.'},
    {title: 'Run an example query', target: '#terminal', also: '.wps-runner-list li:first-child .wps-runner-query', view: 'split', side: 'runner', run: true,
      text: 'The tour has pressed the Runner\'s first button. The query runs in the terminal, which shows its answer and what the program prints. You can type queries at the ?- prompt too; end them with a full stop. When an answer has more to come, ; asks for the next.'},
    {title: 'Control the terminal', target: '.wps-terminal-toolbar', view: 'split',
      text: '{next} Next asks for the next answer, {stop} Stop keeps the answer shown, and {abort} Abort ends a running query. {clear} Clear empties the terminal and {restart} Restart starts a new session, forgetting its bindings.'},
    {title: 'Choose your view', target: '.view-switch[aria-label="View"]', view: 'source',
      text: '{code} Source shows the editor alone and {terminal} Terminal the terminal alone. {split} Split shows both; its menu puts them side by side or one above the other.'},
    {title: 'The shared database', target: '#shared-db', also: '#toggle-shared', view: 'split', shared: true,
      text: 'Every query and every actor on the node can use the clauses of its shared database. On a remote node it is shown read-only. On the browser node you can edit it and Apply it, which restarts the browser node with it. {database} Shared DB shows or hides it.'},
    {title: 'Follow the messages', target: '#logger', view: 'split', shared: false, side: 'logger',
      text: 'The Logger shows the messages between this page and the node: queries, answers, output and more. Its filters choose which kinds are shown.'},
    {title: 'See the network', target: '#side-network-panel', view: 'split', side: 'network', localWeb: true,
      text: 'On a local Prolog Web, the Network tab shows its nodes, what they offer, and the messages between them as they happen.'},
    {title: 'Choose the node', target: '#node-menu', view: 'split', side: 'runner',
      text: 'The node the terminal runs on. Its menu says what the node offers and links to Studio on other nodes. The browser node runs SWI-Prolog in this page, with no server.'},
    {title: 'Statecharts in SXML mode', target: '.wps-mode-tabs', also: '#chart', mode: 'statechart', chart: '06', view: 'split', side: 'terminal',
      text: 'The SXML tab holds a statechart document of its own, with its diagram where the terminal was and the terminal in the side panel. The tour has opened the Parallel example. The Web Prolog tab brings the program back.'},
    {title: 'Edit the SXML source', target: '.source-pane .CodeMirror', mode: 'statechart', view: 'split', side: 'terminal',
      text: 'Edit the XML here and the diagram follows. Problems appear below the editor. {search} Find and replace searches the source; {format} Format XML tidies its indentation.'},
    {title: 'Work directly in the diagram', target: '#chart .state-bar:not([hidden])', also: '#chart g.state.selected', fallback: '#chart',
      mode: 'statechart', view: 'diagram', side: 'inspector', select: 'state',
      text: 'A state is selected. From left to right, its toolbar lets you {plus} add a child state, {transition} create a transition to a new state, {connect} connect to an existing state, or {trash} delete the state. Double-click a state\'s name or a transition\'s label to edit it. The source follows every change, and {undo} Undo takes it back.'},
    {title: 'Let the layout do the work', target: '#layout-popover', also: '.wps-diagram-layout', mode: 'statechart', view: 'diagram', side: 'inspector',
      select: 'parallel', menu: 'layout',
      text: '{flow-down} Direction and {hspace} {vspace} spacing tune the whole layout. {extras} Advanced layout, shown here, has settings for the whole diagram and, with a parallel state selected, the arrangement of its regions: stacked, side by side or following the chart. These change the diagram only, not what the chart does.'},
    {title: 'Move around the chart', target: '.wps-diagram .chart-toolbar [aria-label="Zoom"]', also: '.wps-diagram-export', mode: 'statechart', view: 'diagram', side: 'inspector',
      text: 'Drag the background to move the chart, or hold Space and drag anywhere. {minus} and {plus} zoom, and {fit} Fit brings the whole chart back into view. {download} Save diagram saves it as SVG for a vector image or PNG for viewing and sharing, with an optional transparent background.'},
    {title: 'Inspect and edit a selection', target: '#inspector', mode: 'statechart', view: 'diagram', side: 'inspector', select: 'state',
      text: 'The Inspector shows the selected state or transition. Edit its properties, actions and transitions here; the diagram and the source follow.'},
    {title: 'Run, restart and stop', target: '.wps-diagram .chart-toolbar [aria-label="Run controls"]', mode: 'statechart', view: 'split', side: 'terminal', runChart: true,
      text: '{play} Run spawns the chart in the terminal and lights its active states. The tour has run it, so the same button is now {restart} Restart, which halts the chart and starts afresh. {stop} Stop ends the run. While the chart runs, the diagram cannot be edited.'},
    {title: 'Send events', target: '#chart-runner', also: '#chart', mode: 'statechart', view: 'split', side: 'terminal', runChart: true, sendEvent: true,
      text: 'The chart\'s example queries, from the comment at the end of its source, are buttons above the terminal. The tour has sent the event e, and both regions moved on. A click on a transition in the diagram sends its event too, and the terminal takes any query.'},
    {title: 'Follow the trace', target: '#logger', mode: 'statechart', view: 'split', side: 'logger', runChart: true, sendEvent: true,
      text: 'With SXML trace among its filters, the Logger shows the chart\'s trace: the events it received, the transitions they fired and the states it is in.'},
    {title: 'Stop the chart', target: '.wps-diagram .chart-toolbar [aria-label="Run controls"]', mode: 'statechart', view: 'split', side: 'terminal', stopChart: true,
      text: '{stop} Stop has halted the chart: its states are no longer lit, and the diagram can be edited again. {play} Run starts a fresh run when you are ready.'},
    {title: 'Make the workspace yours', target: '#settings', mode: 'prolog', view: 'split', side: 'settings',
      text: '{settings} Settings shows or hides the Examples panel, adjusts the text size and weight and the code colouring, and chooses whether a program asks for input in a dialog. Your preferences are kept in this browser. The {help} Tour button at the top starts this tour again.'}
  ];

  // The steps for this page: the Network step only on a local Prolog Web.
  function stepsFor(options) {
    return steps.filter(function(step) { return !step.localWeb || (options && options.localWeb); });
  }

  // As SXML Studio: beside the highlight when possible; on small screens the
  // corner that covers least of it. The card always stays on screen.
  function placeCard(target, card, viewport) {
    var margin = 12, gap = 14;
    var maxX = Math.max(margin, viewport.width - card.width - margin), maxY = Math.max(margin, viewport.height - card.height - margin);
    var clamp = function(v, max) { return Math.max(margin, Math.min(v, max)); };
    var candidates, overlap;
    if (!target) return {left: clamp((viewport.width - card.width) / 2, maxX), top: clamp((viewport.height - card.height) / 2, maxY)};
    candidates = [
      {left: target.right + gap, top: target.top}, {left: target.left - card.width - gap, top: target.top},
      {left: target.left, top: target.bottom + gap}, {left: target.left, top: target.top - card.height - gap},
      {left: margin, top: maxY}, {left: maxX, top: maxY}, {left: margin, top: margin}, {left: maxX, top: margin}
    ].map(function(p) { return {left: clamp(p.left, maxX), top: clamp(p.top, maxY)}; });
    overlap = function(p) {
      return Math.max(0, Math.min(p.left + card.width, target.right) - Math.max(p.left, target.left)) *
        Math.max(0, Math.min(p.top + card.height, target.bottom) - Math.max(p.top, target.top));
    };
    return candidates.reduce(function(best, p) { return overlap(p) < overlap(best) ? p : best; });
  }

  // A step's text as [{text}] and [{icon}] parts.
  function parts(text) {
    return String(text || '').split(/(\{[\w-]+\})/).filter(function(part) { return part !== ''; }).map(function(part) {
      return /^\{[\w-]+\}$/.test(part) ? {icon: part.slice(1, -1)} : {text: part};
    });
  }

  var api = {steps: steps, stepsFor: stepsFor, placeCard: placeCard, parts: parts};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPStudio = root.WPStudio || {components: {}};
    root.WPStudio.tour = api;
  }
}(typeof window !== 'undefined' ? window : this));
