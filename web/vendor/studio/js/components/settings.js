/* Web Prolog Studio settings: UI typography as in SXML Studio, the welcome
   screen and resetting Studio's own settings. Terminal settings arrive with
   the terminal and use the demonstrator's existing keys. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpSettings = {
    name: 'WpSettings',
    props: {
      fontSize: {type: Number, required: true},
      fontWeight: {type: Number, required: true}
    },
    emits: ['update-ui', 'reset-fonts', 'show-welcome', 'reset-all'],
    data: function() {
      return {weights: [
        {value: 300, label: 'Light'}, {value: 400, label: 'Regular'}, {value: 500, label: 'Medium'},
        {value: 600, label: 'Semibold'}, {value: 700, label: 'Bold'}
      ]};
    },
    template: '\
<div>\
  <h3>UI typography</h3>\
  <div class="spacing-control"><label for="ui-font-size">Font size</label><output id="ui-font-size-value" for="ui-font-size">{{ fontSize }}%</output>\
    <input id="ui-font-size" type="range" min="90" max="150" step="5" :value="fontSize"\
      @input="$emit(\'update-ui\', {fontSize: Number($event.target.value), fontWeight: fontWeight})"></div>\
  <div class="ui-weight-control"><label for="ui-font-weight">Font weight</label>\
    <select id="ui-font-weight" :value="fontWeight" @change="$emit(\'update-ui\', {fontSize: fontSize, fontWeight: Number($event.target.value)})">\
      <option v-for="weight in weights" :key="weight.value" :value="weight.value">{{ weight.label }}</option></select></div>\
  <button type="button" id="ui-font-reset" @click="$emit(\'reset-fonts\')">Reset fonts</button>\
  <p class="hint">Applies to interface text. Preferences are saved in this browser.</p>\
  <h3>Terminal</h3>\
  <p class="hint">Terminal font, output and pid display settings arrive with the terminal. They will be shared with the demonstrator.</p>\
  <h3>Welcome</h3>\
  <button type="button" id="show-welcome" aria-haspopup="dialog" aria-controls="studio-welcome" @click="$emit(\'show-welcome\')">Show welcome screen</button>\
  <h3>Defaults</h3>\
  <button type="button" id="preferences-reset" @click="$emit(\'reset-all\')">Reset all settings</button>\
  <p class="hint">Resets Web Prolog Studio\'s typography, panel layout and welcome screen. The colour mode is shared with the demonstrator and stays as it is.</p>\
</div>'
  };
}(typeof window !== 'undefined' ? window : this));
