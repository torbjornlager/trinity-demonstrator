/* Trinity Studio preferences. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpSettings = {
    name: 'WpSettings',
    props: {
      prefs: Object, editorPrefs: Object, welcomeStartup: Boolean, language: String, browserMode: String, workbenchMode: String, languages: Array,
      fontSize: {type: Number, required: true},
      fontWeight: {type: Number, required: true},
      codeColoring: {type: String, required: true},
      sxmlColoring: {type: String, required: true},
    },
    emits: ['editor-pref', 'welcome-startup', 'preference', 'language', 'browser-mode', 'workbench-mode', 'update-ui', 'reset-fonts', 'update-code-coloring', 'update-sxml-coloring', 'show-welcome', 'reset-all'],
    data: function() {
      return {families: Object.keys(root.WPClient.preferences.FONTS),
        editorChoices: [
          ['lineNumbers', 'Show line numbers'],
          ['activeLine', 'Highlight current line'],
          ['wrap', 'Wrap long lines'],
          ['guide', 'Show right margin guide']
        ],
        choices: [
          ['exceptions', 'Show exception terms'],
          ['hideLocal', 'Hide local node in PIDs'],
          ['greeting', 'Show welcome message'],
          ['notices', 'Show system information'],
          ['spacing', 'Extra newline after query'],
          ['links', 'Convert URLs to links'],
          ['highlight', 'Highlight Web Prolog predicates']
        ], weights: [
        {value: 300, label: 'Light'}, {value: 400, label: 'Regular'}, {value: 500, label: 'Medium'},
        {value: 600, label: 'Semibold'}, {value: 700, label: 'Bold'}
      ]};
    },
    methods: {
      numberPref: function(key, input) {
        if (input.value && input.validity.valid) this.$emit('editor-pref', key, input.valueAsNumber);
        else input.value = this.editorPrefs[key];
      }
    },
    template: '\
<div>\
  <h2>Prolog language</h2>\
  <div class="ui-weight-control"><label for="prolog-language">Language</label>\
    <select id="prolog-language" :disabled="languages.length === 1" :value="language" @change="$emit(\'language\', $event.target)">\
      <option v-if="languages.includes(\'portable\')" value="portable">Portable Web Prolog</option>\
      <option v-if="languages.includes(\'swi\')" value="swi">Native SWI-Prolog</option></select></div>\
  <p class="hint">Portable reads "ab" as [a,b]. SWI-Prolog reads it as a string. Both support Web Prolog actors.</p>\
  <p class="hint" v-if="languages.length === 1">This node offers only the selected language.</p>\
  <template v-if="workbenchMode">\
    <h2>WORKBENCH execution</h2>\
    <div class="ui-weight-control"><label for="workbench-mode">Mode</label>\
      <select id="workbench-mode" :value="workbenchMode" @change="$emit(\'workbench-mode\', $event.target)">\
        <option value="actor">ACTOR</option>\
        <option value="isotope">ISOTOPE</option>\
        <option value="stateless">ISOBASE</option></select></div>\
    <p class="hint">Use ACTOR for actors and statecharts over WebSocket. ISOTOPE keeps a session over HTTP. ISOBASE sends the program with each HTTP request.</p>\
    <p v-if="workbenchMode !== \'actor\'" class="hint">Your editor text is kept. Switch back to ACTOR to run examples such as ping-pong.</p>\
  </template>\
  <h2>Browser execution</h2>\
  <div class="ui-weight-control"><label for="browser-mode">Run Prolog in</label>\
    <select id="browser-mode" :value="browserMode" @change="$emit(\'browser-mode\', $event.target)">\
      <option value="worker">Web Worker</option>\
      <option value="main">Main thread</option></select></div>\
  <p class="hint">Only affects the browser node. Web Worker keeps Studio responsive. Main thread lets trusted programs access this page directly and may slow the interface.</p>\
  <h2>UI typography</h2>\
  <div class="spacing-control"><label for="ui-font-size">Font size</label><output id="ui-font-size-value" for="ui-font-size">{{ fontSize }}%</output>\
    <input id="ui-font-size" type="range" min="90" max="150" step="5" :value="fontSize"\
      @input="$emit(\'update-ui\', {fontSize: Number($event.target.value), fontWeight: fontWeight})"></div>\
  <div class="ui-weight-control"><label for="ui-font-weight">Font weight</label>\
    <select id="ui-font-weight" :value="fontWeight" @change="$emit(\'update-ui\', {fontSize: fontSize, fontWeight: Number($event.target.value)})">\
      <option v-for="weight in weights" :key="weight.value" :value="weight.value">{{ weight.label }}</option></select></div>\
  <h2>Code typography</h2>\
  <div class="ui-weight-control"><label for="code-family">Code font</label>\
    <select id="code-family" :value="prefs.family" @change="$emit(\'preference\', \'family\', $event.target.value)">\
      <option v-for="name in families" :key="name">{{ name }}</option></select></div>\
  <div class="spacing-control"><label for="code-size">Font size</label><output for="code-size">{{ editorPrefs.codeSize }} px</output>\
    <input id="code-size" type="range" min="10" max="24" :value="editorPrefs.codeSize"\
      @input="$emit(\'editor-pref\', \'codeSize\', Number($event.target.value))"></div>\
  <div class="ui-weight-control"><label for="code-weight">Font weight</label>\
    <select id="code-weight" :value="editorPrefs.codeWeight" @change="$emit(\'editor-pref\', \'codeWeight\', Number($event.target.value))">\
      <option v-for="weight in weights" :key="weight.value" :value="weight.value">{{ weight.label }}</option></select></div>\
  <p class="hint">Applies to source, the shared database, the terminal and Network messages.</p>\
  <button type="button" id="ui-font-reset" @click="$emit(\'reset-fonts\')">Reset fonts</button>\
  <h2>Terminal</h2>\
  <label v-for="choice in choices" :key="choice[0]" class="wps-terminal-choice">\
    <input type="checkbox" :id="\'terminal-\'+choice[0]" :checked="prefs[choice[0]]"\
      @change="$emit(\'preference\', choice[0], $event.target.checked)">{{ choice[1] }}</label>\
  <p class="hint">The welcome message appears when the terminal starts. Errors stay visible even when system information is hidden.</p>\
  <h2>Editor</h2>\
  <label v-for="choice in editorChoices" :key="choice[0]" class="wps-terminal-choice">\
    <input type="checkbox" :id="\'editor-\'+choice[0]" :checked="editorPrefs[choice[0]]"\
      @change="$emit(\'editor-pref\', choice[0], $event.target.checked)">{{ choice[1] }}</label>\
  <div class="ui-weight-control"><label for="editor-column">Margin column</label>\
    <input type="number" id="editor-column" min="1" max="240" :value="editorPrefs.column"\
      @change="numberPref(\'column\', $event.target)"></div>\
  <div class="ui-weight-control"><label for="editor-tabWidth">Tab width</label>\
    <input type="number" id="editor-tabWidth" min="1" max="16" :value="editorPrefs.tabWidth"\
      @change="numberPref(\'tabWidth\', $event.target)"></div>\
  <label class="wps-terminal-choice"><input type="checkbox" id="editor-confirmReplace" :checked="editorPrefs.confirmReplace"\
    @change="$emit(\'editor-pref\', \'confirmReplace\', $event.target.checked)">Confirm before replacing unsaved edits</label>\
  <p v-if="!editorPrefs.confirmReplace" class="hint">Opening another document or example can discard unsaved changes without warning.</p>\
  <div class="ui-weight-control"><label for="code-coloring">Web Prolog code colouring</label>\
    <select id="code-coloring" :value="codeColoring" @change="$emit(\'update-code-coloring\', $event.target.value)">\
      <option value="none">None</option><option value="prolog">Built-in</option></select></div>\
  <div class="ui-weight-control"><label for="sxml-coloring">SXML code colouring</label>\
    <select id="sxml-coloring" :value="sxmlColoring" @change="$emit(\'update-sxml-coloring\', $event.target.value)">\
      <option value="none">None</option><option value="xml">XML</option></select></div>\
  <p class="hint">Built-in highlights Web Prolog\'s own predicates. Both settings are shared with the demonstrator; Studio has them on until they are turned off.</p>\
  <h2>Welcome</h2>\
  <label class="wps-terminal-choice"><input id="welcome-startup" type="checkbox" :checked="welcomeStartup"\
    @change="$emit(\'welcome-startup\', $event.target.checked)">Show welcome screen on startup</label>\
  <button type="button" id="show-welcome" aria-haspopup="dialog" aria-controls="studio-welcome" @click="$emit(\'show-welcome\')">Show now</button>\
  <h2>Defaults</h2>\
  <button type="button" id="preferences-reset" @click="$emit(\'reset-all\')">Reset all settings</button>\
  <p class="hint">Resets Trinity Studio\'s session preferences, typography, editor, terminal, panel layout and welcome screen. The colour mode and code colouring are shared with the demonstrator and stay as they are. Your document is kept.</p>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
