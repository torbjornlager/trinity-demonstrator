/* One curated catalogue for Open, welcome, deep links and the tour. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  // Keep the shared index intact when switching terminal transports.
  root.WPStudio.examplesForMenu = function(index, node) {
    if (!index || !node || !node.transport) return {prolog: [], statechart: []};
    function available(example) {
      return !root.WPClient.examples.isExampleUnavailable(example, node.transport);
    }
    return {prolog: index.actors.filter(available), statechart: index.statecharts.filter(available)};
  };

  root.WPStudio.loadExamples = function() {
    var catalogue = root.WPClient.examples;
    return root.fetch(catalogue.examplesIndexUrl(root.TrinityHost), {
      cache: 'no-store', headers: {Accept: 'application/json'}
    }).then(function(response) {
      if (!response.ok) throw new Error(response.status + ' ' + response.statusText);
      return response.json();
    }).then(function(json) {
      var examples = catalogue.examplesFromIndex(json, true);
      return {actors: examples.actors.filter(catalogue.isDrawerExampleVisible),
        statecharts: examples.statecharts.filter(catalogue.isDrawerExampleVisible)};
    });
  };
}(typeof window !== 'undefined' ? window : this));
