/* Guided exercises run in a temporary Studio frame. Each step describes
   the example and the actions needed to reach it, including on Back. */
(function(root) {
  'use strict';
  var prolog = [
    {title: 'Place eight queens', target: '.source-pane .code-wrap', advance: 'Find the query',
      text: 'Can eight queens share a chessboard without attacking each other? This copy of Studio has opened 01 queens. Your own files stay untouched.'},
    {title: 'Run the example', target: '#terminal-queries', advance: 'Run queens',
      text: 'Open → Open example loads a program. Choose queens(8, Queens). from ?- to run its first query. Let’s find one board.'},
    {title: 'Read the first answer', target: '#terminal', actions: [0], advance: 'Next answer',
      text: 'Each number gives the column for one row. Can you find two queens in the same column? {next} Next or a semicolon asks for another solution.'},
    {title: 'Compare the boards', target: '#terminal', actions: [0, 'next'], advance: 'Keep this answer',
      text: 'Look for the first row that changed. {stop} Stop or Enter keeps the current answer and ends the search. Running the original query again starts over.'},
    {title: 'Try a smaller board', target: '#terminal-history', actions: [0, 'next', 'stop'],
      text: 'The prompt is ready again. After this tour, open 01 queens, run its query, then use H to recall it. Change 8 to 4 and press Enter. How many solutions can you find?'}
  ].map(function(step) { return Object.assign({program: '01'}, step); });
  var actors = [
    {title: 'Watch two actors', program: '06', target: '#terminal-queries', advance: 'Run ping-pong',
      text: 'This temporary copy has opened 06 ping-pong. Choose ping_pong. from ?- to start two actors. Watch for three exchanges.'},
    {title: 'When does the work finish?', program: '06', target: '#terminal', actions: [0], advance: 'Open counter',
      text: 'true. means both actors started. Their output can continue after that answer. Find the two finishing messages.'},
    {title: 'Start a counter', program: '04', target: '#terminal-queries', advance: 'Spawn counter',
      text: '04 count_server has three queries. The first starts a counter at zero. What value will its first reply contain?'},
    {title: 'Address the actor', program: '04', target: '#terminal', actions: [0], advance: 'Request count',
      text: 'Pid identifies the counter. The second query uses $Pid to send it a message and waits for a reply with receive/1.'},
    {title: 'Count again', program: '04', target: '#terminal', actions: [0, 1], advance: 'Request again',
      text: 'The first reply gives N = 1. Send the same query to the same actor. Will it remember its count?'},
    {title: 'End the actor', program: '04', target: '#terminal', actions: [0, 1, 1], advance: 'Send stop',
      text: 'N = 2 shows the actor kept its state. Send $Pid ! stop. to end it. The Terminal’s Stop button ends a Prolog search.'},
    {title: 'Start afresh', program: '04', target: '#terminal', actions: [0, 1, 1, 2],
      text: 'The old identifier still exists. Spawn another counter before asking for a count. If you are already waiting for a reply, choose Abort and then spawn again.'},
    {title: 'See the network', program: '04', actions: [0, 1, 1, 2], target: '#side-network-panel', side: 'network', localWeb: true,
      text: 'Open Network and choose Actors to follow individual actors on the local Prolog Web.'}
  ];
  var charts = [
    {title: 'Explore Pause and resume', target: '#chart', view: 'split', advance: 'Inspect a state',
      text: 'This temporary copy has opened 01 pause-and-resume. XML and Chart edit the same document. Find the play transition from s1 to s2.'},
    {title: 'Edit a state', target: '#inspector', select: 'state', inspector: true, advance: 'Start chart',
      text: 'Selecting a state opens the Inspector. Change its ID here or double-click its name on the canvas. Escape closes the panel. Let’s run the chart with its original names using statechart_spawn from ?-.'},
    {title: 'Start a chart', target: '#chart', also: '#terminal-queries', events: [], advance: 'Send play',
      text: 'The highlighted state is s1. Follow the arrow labelled play. Where will the actor go when it receives that message? Send play to check your prediction.'},
    {title: 'Follow a transition', target: '#chart', events: ['play'], advance: 'Send pause',
      text: 'The actor moved to s2. The Terminal shows the Prolog message that triggered the transition. Outside the tour you can use ?- or click an arrow to send an event. Try pause now.'},
    {title: 'What does history remember?', target: '#chart', events: ['play', 'pause'], advance: 'Send resume',
      text: 'The actor is in interrupted. The resume arrow leads to H, the history of the play state. Will the actor restart in s1 or return to s2?'},
    {title: 'Follow the trace', target: '#logger', also: '#chart', events: ['play', 'pause', 'resume'], advance: 'Halt chart',
      text: 'Back in s2. History restored the state active just before pause. Read the SXML trace from the bottom up. On names the event, To shows the transition and In lists the active states.'},
    {title: 'Return to editing', target: '#terminal-queries',
      text: 'The tour halted the actor. You can edit the diagram again. After the tour, try opening 01 pause-and-resume and sending reset before pause. Where will resume take you?'}
  ].map(function(step) { return Object.assign({mode: 'statechart', chart: '01', view: 'diagram', side: 'logger'}, step); });
  var steps = prolog.concat(actors, charts);
  function stepsFor(options) {
    var path = options && options.path;
    var list = path === 'actors' ? actors : path === 'charts' ? charts : prolog;
    return list.filter(function(step) { return !step.localWeb || options.localWeb; });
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
