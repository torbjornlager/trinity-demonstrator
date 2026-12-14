/* Web Prolog Studio settings, in SXML Studio's order: the workspace (the
   Examples panel), UI typography, editor code colouring (shared with the
   demonstrator), the terminal's input dialog, the welcome screen and
   resetting Studio's own settings. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpSettings = {
    name: 'WpSettings',
    props: {
      fontSize: {type: Number, required: true},
      fontWeight: {type: Number, required: true},
      codeColoring: {type: String, required: true},
      sxmlColoring: {type: String, required: true},
      inputDialog: {type: Boolean, required: true},
      examplesVisible: {type: Boolean, required: true}
    },
    emits: ['toggle-examples', 'update-terminal', 'update-ui', 'reset-fonts', 'update-code-coloring', 'update-sxml-coloring', 'show-welcome', 'reset-all'],
    data: function() {
      return {weights: [
        {value: 300, label: 'Light'}, {value: 400, label: 'Regular'}, {value: 500, label: 'Medium'},
        {value: 600, label: 'Semibold'}, {value: 700, label: 'Bold'}
      ]};
    },
    template: '\
<div>\
  <h3>Workspace</h3>\
  <label class="wps-setting-check"><input id="show-examples" type="checkbox" aria-controls="examples-panel" :checked="examplesVisible"\
    @change="$emit(\'toggle-examples\')">Show examples panel</label>\
  <h3>UI typography</h3>\
  <div class="spacing-control"><label for="ui-font-size">Font size</label><output id="ui-font-size-value" for="ui-font-size">{{ fontSize }}%</output>\
    <input id="ui-font-size" type="range" min="90" max="150" step="5" :value="fontSize"\
      @input="$emit(\'update-ui\', {fontSize: Number($event.target.value), fontWeight: fontWeight})"></div>\
  <div class="ui-weight-control"><label for="ui-font-weight">Font weight</label>\
    <select id="ui-font-weight" :value="fontWeight" @change="$emit(\'update-ui\', {fontSize: fontSize, fontWeight: Number($event.target.value)})">\
      <option v-for="weight in weights" :key="weight.value" :value="weight.value">{{ weight.label }}</option></select></div>\
  <button type="button" id="ui-font-reset" @click="$emit(\'reset-fonts\')">Reset fonts</button>\
  <p class="hint">Applies to interface text, source code, the terminal and the Network tab\'s message labels; a statechart diagram keeps its own sizes. Preferences are saved in this browser.</p>\
  <h3>Editor</h3>\
  <div class="ui-weight-control"><label for="code-coloring">Web Prolog code colouring</label>\
    <select id="code-coloring" :value="codeColoring" @change="$emit(\'update-code-coloring\', $event.target.value)">\
      <option value="none">None</option><option value="prolog">Built-in</option></select></div>\
  <div class="ui-weight-control"><label for="sxml-coloring">SXML code colouring</label>\
    <select id="sxml-coloring" :value="sxmlColoring" @change="$emit(\'update-sxml-coloring\', $event.target.value)">\
      <option value="none">None</option><option value="xml">XML</option></select></div>\
  <p class="hint">Built-in highlights Web Prolog\'s own predicates. Both settings are shared with the demonstrator.</p>\
  <h3>Terminal</h3>\
  <label class="wps-setting-check"><input id="input-dialog-setting" type="checkbox" :checked="inputDialog"\
    @change="$emit(\'update-terminal\', {inputDialog: $event.target.checked})">Answer input requests in a dialog</label>\
  <p class="hint">When a program reads input, a dialog asks for it. Without the dialog, answer at the terminal\'s prompt.</p>\
  <h3>Welcome</h3>\
  <button type="button" id="show-welcome" aria-haspopup="dialog" aria-controls="studio-welcome" @click="$emit(\'show-welcome\')">Show welcome screen</button>\
  <h3>Defaults</h3>\
  <button type="button" id="preferences-reset" @click="$emit(\'reset-all\')">Reset all settings</button>\
  <p class="hint">Resets Web Prolog Studio\'s typography, panel layout, input dialog and welcome screen. The colour mode and code colouring are shared with the demonstrator and stay as they are. Your document is kept.</p>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
