/* Web Prolog Studio editor pane: document tabs, document tools, the source
   area, the problems strip and the footer. Phase 3 is the frame only: the
   tools are disabled, and CodeMirror arrives in phase 4. */
(function(root) {
  'use strict';
  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpEditorPane = {
    name: 'WpEditorPane',
    data: function() {
      return {
        filename: 'untitled.pl',
        tools: [
          {group: 'Document actions', items: [
            {id: 'new', icon: 'file-new', label: 'New document'},
            {id: 'open', icon: 'folder', label: 'Open'},
            {id: 'save', icon: 'download', label: 'Save document'}]},
          {group: 'Search tools', items: [
            {id: 'source-search', icon: 'search', label: 'Find and replace'}]},
          {group: 'Run', items: [
            {id: 'consult', icon: 'play', label: 'Consult in the terminal'}]}
        ]
      };
    },
    template: '\
<section class="editor-pane" aria-label="Program editor">\
  <div class="editor-tabs">\
    <span class="file-icon" title="Web Prolog">PL</span>\
    <span id="filename">{{ filename }}</span>\
  </div>\
  <div class="editor-content">\
    <div class="source-pane">\
      <div class="source-toolbar" role="toolbar" aria-label="Document tools">\
        <div v-for="tool in tools" :key="tool.group" class="toolbar-group" role="group" :aria-label="tool.group">\
          <button v-for="item in tool.items" :key="item.id" :id="item.id" type="button" class="ui-button icon-only"\
            :aria-label="item.label" :title="item.label + \' (not yet available)\'" disabled>\
            <wp-icon :name="item.icon"></wp-icon><span class="ui-button-label">{{ item.label }}</span></button>\
        </div>\
      </div>\
      <div class="code-wrap"><div class="wps-placeholder" role="note">\
        <p>The editor arrives in the next phase.</p>\
        <p>It will be CodeMirror with Web Prolog highlighting, find and replace, recovery after a reload, and a problems strip below.</p>\
      </div></div>\
      <div id="problems" class="problems" role="region" aria-label="Problems" hidden></div>\
    </div>\
  </div>\
  <div class="editor-foot"><span>Web Prolog</span><span>UTF-8 · Browser-local source</span></div>\
</section>'
  };
}(typeof window !== 'undefined' ? window : this));
