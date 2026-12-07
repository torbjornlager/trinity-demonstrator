/* Web Prolog Studio examples panel. Phase 3 shows the groups only; the
   demonstrator's example and tutorial lists arrive in phase 4. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpExamplesPanel = {
    name: 'WpExamplesPanel',
    data: function() {
      return {groups: [
        {id: 'prolog', title: 'Web Prolog'},
        {id: 'statecharts', title: 'Statecharts'},
        {id: 'tutorials', title: 'Tutorials'}
      ]};
    },
    template: '\
<aside id="examples-panel" aria-labelledby="examples-title">\
  <h2 id="examples-title">Examples</h2>\
  <section v-for="group in groups" :key="group.id" class="wps-example-group" :aria-labelledby="\'examples-\' + group.id">\
    <h3 :id="\'examples-\' + group.id">{{ group.title }}</h3>\
    <p class="hint">Arrives with the browser node.</p>\
  </section>\
</aside>'
  };
}(typeof window !== 'undefined' ? window : this));
