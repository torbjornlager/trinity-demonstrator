/* Web Prolog Studio Runner: in the side panel, what the open Web Prolog
   program says about itself (its opening comment) and a button for each
   query of its /** <examples> *\/ comment, as SXML Studio's Runner has a
   button for each example event. A button runs its query in the terminal;
   the page runs it as soon as the terminal is ready (pending). */
(function(root) {
  'use strict';
  var parse = root.WPClient && root.WPClient.programExamples;

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpRunner = {
    name: 'WpRunner',
    props: {
      text: {type: String, default: ''},
      name: {type: String, default: ''},
      // The query waiting for the terminal, and what the terminal is doing.
      pending: {type: String, default: ''},
      busy: {type: String, default: ''}
    },
    emits: ['run', 'cancel'],
    data: function() {
      return {expanded: false};
    },
    computed: {
      about: function() { return parse.about(this.text); },
      queries: function() { return parse.queries(this.text); },
      described: function() { return this.about.heads.length + this.about.paragraphs.length > 0; },
      paragraphs: function() {
        var all = this.about.paragraphs;
        return (this.expanded ? all : all.slice(0, 1)).map(parse.spans);
      },
      more: function() { return this.about.paragraphs.length > 1; },
      empty: function() { return this.text.trim() === ''; },
      examplesComment: function() { return '/** <examples> */'; }
    },
    watch: {
      name: function() { this.expanded = false; }
    },
    methods: {
      spans: function(text) { return parse.spans(text); },
      firstLine: function(query) { return query.split('\n')[0]; }
    },
    template: '\
<div class="wps-runner">\
  <h2 class="wps-runner-name">{{ name }}</h2>\
  <section class="wps-runner-about" aria-label="About the program">\
    <template v-if="described">\
      <p v-for="head in about.heads" :key="head" class="wps-runner-head"><code>{{ head }}</code></p>\
      <p v-for="(spans, i) in paragraphs" :key="i"><template v-for="(span, j) in spans" :key="j"><code v-if="span.code">{{ span.text }}</code><template v-else>{{ span.text }}</template></template></p>\
      <button v-if="more" type="button" class="wps-link-button wps-runner-more" :aria-expanded="String(expanded)"\
        @click="expanded = !expanded">{{ expanded ? \'Show less\' : \'Read more\' }}</button>\
    </template>\
    <p v-else-if="empty" class="hint">Write a program in the editor, or open one from the Examples.</p>\
    <p v-else class="hint">A comment at the start of the program describes it here.</p>\
  </section>\
  <section class="wps-runner-queries" aria-labelledby="runner-queries-title">\
    <h3 id="runner-queries-title">Example queries</h3>\
    <ol v-if="queries.length" class="wps-runner-list">\
      <li v-for="(item, i) in queries" :key="i">\
        <p v-if="item.note" class="wps-runner-note"><template v-for="(span, j) in spans(item.note)" :key="j"><code v-if="span.code">{{ span.text }}</code><template v-else>{{ span.text }}</template></template></p>\
        <button type="button" class="ui-button wps-runner-query" :class="{\'wps-runner-waiting\': pending === item.query}"\
          :title="\'Run ?- \' + firstLine(item.query) + \' in the terminal\'" @click="$emit(\'run\', item.query)">\
          <wp-icon name="play"></wp-icon><code>{{ item.query }}</code></button>\
      </li>\
    </ol>\
    <p v-else class="hint">No example queries yet. Queries written as <code>?- Goal.</code> in a <code>{{ examplesComment }}</code> comment show here as buttons.</p>\
  </section>\
  <p class="hint wps-runner-status" role="status"><template v-if="pending">Runs when {{ busy || \'the terminal is ready\' }}. <button type="button" class="wps-link-button" @click="$emit(\'cancel\')">Cancel</button></template></p>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
