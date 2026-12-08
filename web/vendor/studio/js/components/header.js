/* Web Prolog Studio header: brand, panel toggles, the node menu (the page's
   "node" slot), the demonstrator link, colour mode and Help. Asset and page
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
      brandSrc: {type: String, required: true},
      demonstratorHref: {type: String, required: true},
      examplesVisible: {type: Boolean, required: true},
      drawerOpen: {type: Boolean, required: true}
    },
    emits: ['set-theme', 'toggle-examples', 'toggle-drawer', 'help'],
    data: function() { return {modes: modes}; },
    template: '\
<header class="topbar">\
  <div class="brand"><img class="brand-mark" :src="brandSrc" width="42" height="42" alt=""><span>Web Prolog <strong>Studio</strong></span></div>\
  <span class="wps-preview" title="Work in progress: Web Prolog Studio does not yet have all of the demonstrator\'s features">Preview</span>\
  <div class="top-actions">\
    <button type="button" id="toggle-examples" class="ui-button icon-only" :aria-pressed="String(examplesVisible)"\
      aria-controls="examples-panel" aria-label="Examples" title="Show or hide examples" @click="$emit(\'toggle-examples\')">\
      <wp-icon name="panel-left"></wp-icon><span class="ui-button-label">Examples</span></button>\
    <slot name="node"></slot>\
    <a class="wps-header-link ui-button" :href="demonstratorHref" title="Open the demonstrator">\
      <wp-icon name="open-external"></wp-icon><span class="ui-button-label">Demonstrator</span></a>\
    <div class="mode-switch" role="group" aria-label="Colour mode">\
      <button v-for="mode in modes" :key="mode.theme" type="button" class="ui-button icon-only" :data-theme="mode.theme"\
        :aria-label="mode.label" :aria-pressed="String(theme === mode.theme)" :title="mode.title"\
        @click="$emit(\'set-theme\', mode.theme)"><wp-icon :name="mode.icon"></wp-icon><span class="ui-button-label">{{ mode.label }}</span></button>\
    </div>\
    <button type="button" id="studio-help" class="ui-button" aria-haspopup="dialog" aria-controls="studio-welcome"\
      title="About Web Prolog Studio" @click="$emit(\'help\')"><wp-icon name="help"></wp-icon><span class="ui-button-label">Help</span></button>\
    <button type="button" id="toggle-drawer" class="ui-button icon-only" :aria-pressed="String(drawerOpen)"\
      aria-controls="side-panel" aria-label="Side panel" title="Show or hide the side panel" @click="$emit(\'toggle-drawer\')">\
      <wp-icon name="panel-right"></wp-icon><span class="ui-button-label">Side panel</span></button>\
  </div>\
</header>'
  };
}(typeof window !== 'undefined' ? window : this));
