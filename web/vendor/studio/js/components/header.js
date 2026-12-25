/* Trinity Studio header: brand, panel toggles, the node menu (the page's
   "node" slot), the mode tabs, colour mode and the guided tour. Asset and page
   URLs come in as props, so that the static build can rewrite them in
   studio.html. */
(function(root) {
  'use strict';
  var modes = [
    {theme: 'system', icon: 'monitor', label: 'System mode', title: 'Use system colour mode'},
    {theme: 'light', icon: 'sun', label: 'Light mode', title: 'Light mode'},
    {theme: 'dark', icon: 'moon', label: 'Dark mode', title: 'Dark mode'}
  ];
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpStudioHeader = {
    name: 'WpStudioHeader',
    props: {
      theme: {type: String, required: true},
      brand: {type: Object, required: true},
      drawerOpen: {type: Boolean, required: true}
    },
    emits: ['set-theme', 'toggle-drawer', 'tour'],
    data: function() {
      return {modes: modes, shortcuts: false, guide: '', content: '', topics: []};
    },
    mounted: function() { root.addEventListener('keydown', this.helpKey); },
    beforeUnmount: function() { root.removeEventListener('keydown', this.helpKey); },
    methods: {
      helpKey: function(event) {
        if (event.key !== '?' || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
            event.target.isContentEditable || event.target.closest('input, textarea, select, .CodeMirror, .terminal') ||
            root.document.querySelector('dialog[open]')) return;
        event.preventDefault();
        this.openHelp(true);
      },
      openHelp: function(shortcuts, guide) {
        this.shortcuts = shortcuts;
        this.guide = guide || '';
        this.$nextTick(function() {
          var dialog = this.$refs.help;
          if (!dialog.open) dialog.showModal();
          else dialog.querySelector('button').focus();
          dialog.scrollTop = 0;
        });
      },
      readGuide: async function(name) {
        this.openHelp(false, name);
        this.content = 'Loading…';
        this.topics = [];
        var url = root.TrinityHost.asset('/vendor/studio/help/' + name + '.html');
        try {
          var response = await root.fetch(url, {cache: 'no-cache'});
          if (!response.ok) throw new Error('Guide unavailable');
          // Only the two packaged, build-time Pandoc fragments are rendered.
          var doc = new root.DOMParser().parseFromString(await response.text(), 'text/html');
          doc.querySelectorAll('a[href^="../"]').forEach(function(link) {
            link.href = new URL(link.getAttribute('href'), url).href;
            link.target = '_blank';
            link.rel = 'noopener';
          });
          if (this.guide !== name) return;
          this.topics = Array.from(doc.querySelectorAll('h2,h3'), function(section) {
            return {id: section.id, title: section.textContent};
          });
          this.content = doc.body.innerHTML;
        } catch (error) {
          if (this.guide === name) this.content = 'Could not load the guide. Return to Help to try again.';
        }
      },
      jump: function(id) {
        if (!id) return;
        var section = this.$refs.article.querySelector('#' + root.CSS.escape(id));
        if (section) {
          section.tabIndex = -1;
          section.focus({preventScroll: true});
          section.scrollIntoView();
        }
      },
      guideLink: function(event) {
        var link = event.target.closest('a');
        if (!link || link.target) return;
        event.preventDefault();
        var href = link.getAttribute('href');
        if (href === 'examples.html') this.readGuide('examples');
        else if (href.startsWith('#')) this.jump(href.slice(1));
      },
      lesson: function(name) {
        this.$refs.help.close();
        this.$emit('tour', name);
      }
    },
    template: '\
<header class="topbar">\
  <div class="wps-identity"><div class="brand" role="heading" aria-level="1"><a class="wps-home" :href="brand.home" target="_blank" rel="noopener" :aria-label="brand.label" :title="brand.label"><img class="brand-mark" :src="brand.src" width="42" height="42" alt=""></a><span><strong>Trinity Studio</strong></span></div>\
  <span class="wps-preview" title="Work in progress: Trinity Studio does not yet have all of the demonstrator\'s features">Preview</span></div>\
  <div id="studio-modes"></div>\
  <div class="top-actions">\
    <slot name="node"></slot>\
    <button type="button" id="studio-help" class="ui-button" aria-label="Help" aria-haspopup="dialog" aria-keyshortcuts="?"\
      title="Help and guided tours · shortcuts (?)" @click="openHelp(false)"><wp-icon name="help"></wp-icon><span class="ui-button-label">Help</span></button>\
    <button type="button" id="toggle-drawer" class="ui-button icon-only" :aria-pressed="String(drawerOpen)"\
      aria-controls="side-panel" aria-label="Side panel" title="Show or hide the side panel" @click="$emit(\'toggle-drawer\')">\
      <wp-icon name="panel-right"></wp-icon><span class="ui-button-label">Side panel</span></button>\
    <div class="mode-switch" role="group" aria-label="Colour mode">\
      <button v-for="mode in modes" :key="mode.theme" type="button" class="ui-button icon-only" :data-theme="mode.theme"\
        :aria-label="mode.label" :aria-pressed="String(theme === mode.theme)" :title="mode.title"\
        @click="$emit(\'set-theme\', mode.theme)"><wp-icon :name="mode.icon"></wp-icon><span class="ui-button-label">{{ mode.label }}</span></button>\
    </div>\
  </div>\
</header>' + `
<dialog id="help-dialog" :class="{reading: guide}" aria-labelledby="help-title" ref="help">
  <div class="help-heading">
    <button v-if="guide || shortcuts" class="ui-button" aria-label="Back to Help" @click="openHelp(false)">←</button>
    <h2 id="help-title">{{ guide ? (guide === 'guide' ? 'Studio guide' : 'Examples guide') : shortcuts ? 'Keyboard shortcuts' : 'Studio help' }}</h2>
    <select v-if="guide" :disabled="!topics.length" aria-label="Jump to section" @change="jump($event.target.value); $event.target.value = ''">
      <option value="">Jump to section…</option>
      <option v-for="topic in topics" :key="topic.id" :value="topic.id">{{ topic.title }}</option>
    </select>
    <button class="ui-button" aria-label="Close help" @click="$refs.help.close()">×</button></div>
  <article v-if="guide" ref="article" @click="guideLink" v-html="content"></article>
  <template v-else-if="!shortcuts">
    <h3>Guided tours</h3>
    <p>Try a working example in a temporary copy. Your files stay untouched.</p>
    <button id="tour-prolog" class="help-item" @click="lesson('prolog')"><strong>Running a Prolog program</strong><span>Find a solution to Queens, then ask for another.</span></button>
    <button id="tour-actors" class="help-item" @click="lesson('actors')"><strong>Working with actors</strong><span>Watch Ping-pong and send messages to a counter.</span></button>
    <button id="tour-charts" class="help-item" @click="lesson('charts')"><strong>Editing and running a statechart</strong><span>Inspect a state, send events and follow the trace.</span></button>
    <h3>Reference</h3>
    <button id="help-keys" class="help-item" @click="openHelp(true)">
      Keyboard shortcuts <kbd>?</kbd></button>
    <button class="help-item" id="help-guide" @click="readGuide('guide')">Studio guide</button>
    <a class="help-item" id="help-manual" href="/manual.html" target="_blank" rel="noopener" aria-label="Web Prolog manual (opens in a new tab)">Web Prolog manual ↗</a>
    <button class="help-item" id="help-examples" @click="readGuide('examples')">Examples guide</button>
  </template>
  <template v-else>
    <h3>Source editor</h3>
    <dl><dt>Leave editor</dt><dd>Esc then Tab or Shift+Tab</dd><dt>Find</dt><dd>Ctrl / ⌘ F</dd><dt>Replace</dt><dd>Ctrl H / ⌘ ⌥ F</dd>
    <dt>Save to file</dt><dd>Ctrl / ⌘ S</dd><dt>Save as</dt><dd>Ctrl / ⌘ Shift S</dd></dl>
    <h3>Terminal</h3>
    <dl><dt>Submit query or reply</dt><dd>Enter</dd><dt>Next answer</dt><dd>Space or ;</dd>
    <dt>Keep answer and stop</dt><dd>Enter</dd></dl>
    <h3>Chart</h3>
    <dl><dt>Move between states</dt><dd>← →</dd><dt>Visit all items</dt><dd>↑ ↓</dd>
    <dt>Focus Inspector or send event during a run</dt><dd>Enter</dd>
    <dt>Close Inspector or cancel tool</dt><dd>Esc</dd>
    <dt>Connect states</dt><dd>T</dd><dt>Remove selection</dt><dd>Delete</dd>
    <dt>Fit · Zoom in · Zoom out</dt><dd>0 · + · −</dd><dt>Pan</dt><dd>Space + drag</dd></dl>
  </template>
</dialog>`
  };
}(typeof window !== 'undefined' ? window : this));
