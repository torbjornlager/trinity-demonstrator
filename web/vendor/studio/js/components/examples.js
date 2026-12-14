/* Web Prolog Studio examples panel: the demonstrator's curated Web Prolog
   and SXML examples, from the node's examples index (or the static build's),
   those of the mode shown (as SXML Studio lists only its charts), named
   without their extensions. Studio runs against the browser node, which is
   an ACTOR node, so every example is available. The tutorials are left out
   until Studio can show them beside the terminal, as the demonstrator does:
   on their own, their example buttons do not run. */
(function(root) {
  'use strict';
  var catalogue = root.WPClient && root.WPClient.examples;
  var PROFILE = 'actor';

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpExamplesPanel = {
    name: 'WpExamplesPanel',
    props: {
      currentUrl: {type: String, default: ''},
      // 'prolog' or 'statechart': whose examples are listed.
      mode: {type: String, default: 'prolog'}
    },
    emits: ['open-example'],
    data: function() {
      return {loading: true, error: '', actors: [], statecharts: []};
    },
    computed: {
      groups: function() {
        return [
          {id: 'prolog', mode: 'prolog', title: 'Web Prolog code', examples: this.actors.filter(catalogue.isDrawerExampleVisible)},
          {id: 'statecharts', mode: 'statechart', title: 'SXML code', examples: this.statecharts.filter(catalogue.isDrawerExampleVisible)}
        ];
      },
      // The mode's own examples.
      shown: function() {
        var mode = this.mode;
        return this.groups.filter(function(group) { return group.mode === mode; });
      }
    },
    mounted: function() { this.load(); },
    methods: {
      load: function() {
        var self = this;
        this.loading = true;
        this.error = '';
        return root.fetch(catalogue.examplesIndexUrl(root.TrinityHost), {
          cache: 'no-store',
          headers: {Accept: 'application/json'}
        }).then(function(response) {
          if (!response.ok) throw new Error(response.status + ' ' + response.statusText);
          return response.json();
        }).then(function(json) {
          var examples = catalogue.examplesFromIndex(json, true);
          self.actors = examples.actors;
          self.statecharts = examples.statecharts;
        }).catch(function(error) {
          self.error = 'Could not load the examples: ' + error.message;
        }).then(function() {
          self.loading = false;
        });
      },
      title: function(example) {
        return catalogue.exampleUnavailableTitle(example, PROFILE) || ('Open ' + example.name + ' in the editor');
      },
      label: function(example) { return catalogue.exampleLabel(example.name); }
    },
    template: '\
<aside id="examples-panel" aria-labelledby="examples-title">\
  <h2 id="examples-title">Examples</h2>\
  <p v-if="loading" class="hint wps-examples-status" role="status">Loading examples…</p>\
  <p v-else-if="error" class="hint wps-examples-status" role="status">{{ error }} <button type="button" class="wps-link-button" @click="load">Retry</button></p>\
  <template v-else>\
    <section v-for="group in shown" :key="group.id" class="wps-example-group" :aria-labelledby="\'examples-\' + group.id">\
      <h3 :id="\'examples-\' + group.id">{{ group.title }}</h3>\
      <ul class="wps-example-list">\
        <li v-for="example in group.examples" :key="example.url">\
          <a :href="example.url" :title="title(example)" :aria-current="example.url === currentUrl ? \'true\' : null"\
            @click.prevent="$emit(\'open-example\', example)">{{ label(example) }}</a>\
        </li>\
      </ul>\
    </section>\
  </template>\
</aside>'
  };
}(typeof window !== 'undefined' ? window : this));
