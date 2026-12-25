/* Trinity Studio welcome dialog, in SXML Studio's welcome style. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpWelcome = {
    name: 'WpWelcome',
    props: {
      chartsAvailable: {type: Boolean, default: true},
      open: {type: Boolean, required: true},
      brand: {type: Object, required: true}
    },
    // Each exit marks the welcome seen. Settings can show it again.
    emits: ['close', 'statecharts', 'prolog', 'tour'],
    watch: {
      open: function(value) { this.sync(value); }
    },
    mounted: function() { this.sync(this.open); },
    methods: {
      sync: function(value) {
        var dialog = this.$refs.dialog;
        if (!dialog || typeof dialog.showModal !== 'function') return;
        if (value && !dialog.open) dialog.showModal();
        if (!value && dialog.open) dialog.close();
      }
    },
    template: '\
<dialog id="studio-welcome" ref="dialog" @keydown.enter.prevent.stop="$event.target.click()" aria-labelledby="welcome-title" aria-describedby="welcome-description" @close="$emit(\'close\')">\
  <div class="welcome-content">\
    <div class="welcome-brand"><a class="wps-home" :href="brand.home" target="_blank" rel="noopener" :aria-label="brand.label" :title="brand.label"><img :src="brand.src" alt="" width="70" height="70"></a><h1 id="welcome-title">Trinity Studio</h1></div>\
    <p id="welcome-description">Write Web Prolog programs and SXML statecharts, and run them on the browser node or on remote nodes.</p>\
    <hr class="welcome-divider">\
    <p>Where would you like to begin?</p>\
    <div class="welcome-actions wps-welcome-doors">\
      <button id="welcome-start" type="button" @click="$emit(\'prolog\')"><strong>Try Web Prolog</strong>\
        <span>Open Queens and find a solution in the Terminal</span></button>\
      <button v-if="chartsAvailable" id="welcome-statecharts" type="button" @click="$emit(\'statecharts\')"><strong>Learn statecharts</strong>\
        <span>Open Pause and resume and try the play event</span></button>\
    </div>\
    <div class="welcome-actions"><button id="welcome-tour" type="button" class="primary" @click="$emit(\'tour\')">Choose a guided tour</button>\
      <button id="welcome-edit" type="button" autofocus @click="$emit(\'close\')">Start using</button></div>\
    <p class="welcome-later">Find tours and guides in Help. Reopen this screen in Settings.</p>\
  </div>\
</dialog>'
  };
}(typeof window !== 'undefined' ? window : this));
