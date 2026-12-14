/* Web Prolog Studio welcome dialog, in SXML Studio's welcome style. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpWelcome = {
    name: 'WpWelcome',
    props: {
      open: {type: Boolean, required: true},
      dismissed: {type: Boolean, required: true},
      brandSrc: {type: String, required: true}
    },
    emits: ['close', 'set-dismissed', 'tour'],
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
<dialog id="studio-welcome" ref="dialog" aria-labelledby="welcome-title" aria-describedby="welcome-description" @close="$emit(\'close\')">\
  <div class="welcome-content">\
    <div class="welcome-brand"><img :src="brandSrc" alt="" width="70" height="70"><h1 id="welcome-title">Web Prolog Studio</h1></div>\
    <p id="welcome-description">Write Web Prolog programs and run them on the browser node or on remote nodes, with a terminal, examples and a protocol logger.</p>\
    <hr class="welcome-divider">\
    <p>New here? Start with a guided tour of the editor, the Runner and the terminal, using a working example.</p>\
    <div class="welcome-actions"><button id="welcome-tour" type="button" class="primary" autofocus @click="$emit(\'tour\')">Take the tour</button>\
      <button id="welcome-start" type="button" @click="$emit(\'close\')">Start using</button></div>\
    <p class="welcome-later">You can always open the tour from the top of the page.</p>\
    <label class="welcome-preference"><input id="welcome-skip" type="checkbox" :checked="dismissed"\
      @change="$emit(\'set-dismissed\', $event.target.checked)">Don’t show this again</label>\
  </div>\
</dialog>'
  };
}(typeof window !== 'undefined' ? window : this));
