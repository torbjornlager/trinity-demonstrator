/* Web Prolog Studio's input dialog, as SXML Studio's (#input-dialog, in the
   copied stylesheets): when a program reads input, it shows what the
   program asked (the last line it wrote) and sends the response as if typed
   at the terminal's prompt. Abort query aborts the query; Answer in the
   terminal, or Escape, leaves the prompt to the terminal. Keys stay in the
   dialog: the terminal listens for them on the whole document. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpInputDialog = {
    name: 'WpInputDialog',
    props: {
      // {question, prompt} while a program waits for input; null otherwise.
      request: {type: Object, default: null}
    },
    emits: ['send', 'abort', 'terminal'],
    data: function() { return {value: ''}; },
    computed: {
      question: function() {
        return this.request ? this.request.question || 'The program is waiting for input.' : '';
      },
      // The default prompt says nothing; another one is the program's own.
      ownPrompt: function() {
        var prompt = this.request ? this.request.prompt : '';
        return prompt && prompt !== '|:' ? prompt : '';
      }
    },
    watch: {
      request: function(request, previous) { this.sync(request, previous); }
    },
    mounted: function() { this.sync(this.request, null); },
    methods: {
      sync: function(request, previous) {
        var self = this;
        var dialog = this.$refs.dialog;
        if (!dialog || typeof dialog.showModal !== 'function') return;
        if (request && !previous) this.value = '';
        if (request && !dialog.open) dialog.showModal();
        if (!request && dialog.open) dialog.close();
        if (request) this.$nextTick(function() { if (self.$refs.input) self.$refs.input.focus(); });
      },
      send: function() {
        this.$emit('send', this.value);
        this.value = '';
      }
    },
    template: '\
<dialog id="input-dialog" ref="dialog" aria-labelledby="input-title" aria-describedby="input-question"\
  @cancel.prevent="$emit(\'terminal\')" @keydown.stop @keypress.stop>\
  <form method="dialog" @submit.prevent="send">\
    <h2 id="input-title">Input requested by Prolog</h2>\
    <p id="input-question">{{ question }}</p>\
    <p v-if="ownPrompt" id="input-prompt" class="hint">Prompt: <code>{{ ownPrompt }}</code></p>\
    <label for="input-value">Response (include a full stop when reading a Prolog term)</label>\
    <input id="input-value" ref="input" v-model="value" autocomplete="off" spellcheck="false" @keydown.enter.prevent="send">\
    <div><button type="button" id="input-terminal" @click="$emit(\'terminal\')">Answer in the terminal</button>\
      <button type="button" id="input-abort" @click="$emit(\'abort\')">Abort query</button>\
      <button type="submit" id="input-send" class="primary">Send response</button></div>\
  </form>\
</dialog>'
  };
}(typeof window !== 'undefined' ? window : this));
