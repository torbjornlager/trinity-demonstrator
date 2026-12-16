/* Trinity Studio's guided tour, as SXML Studio's (js/studio-tour.js),
   with its look (the copied studio-tour.css). WpTourShell, on the visitor's
   page, opens a copy of Studio (/studio?tour=demo) in a frame over the whole
   page, so that the tour can open examples and run queries without touching
   the visitor's documents; WpTourCard, in that copy, is the tour's card, which
   highlights a part of the page for each step. The steps are in ../tour.js;
   the page arranges itself for a step through the show prop. */
(function(root) {
  'use strict';
  var tour = root.WPStudio && root.WPStudio.tour;

  root.WPStudio = root.WPStudio || {components: {}};
  root.WPStudio.components.WpTourCard = {
    name: 'WpTourCard',
    props: {
      steps: {type: Array, required: true},
      // show(step, isCurrent): arranges the page for the step; a promise when it takes time.
      show: {type: Function, required: true}
    },
    emits: ['finish'],
    data: function() {
      return {index: 0, active: false, busy: false, note: '', overview: true,
        highlightStyle: {}, highlightShown: false, cardStyle: {}};
    },
    computed: {
      step: function() { return this.steps[this.index] || {title: '', text: ''}; },
      parts: function() { return tour.parts(this.step.text); },
      last: function() { return this.index === this.steps.length - 1; },
      nextLabel: function() {
        if (this.busy) return this.step.actions ? 'Running…' : this.step.chart ? 'Opening…' : 'Preparing…';
        return this.last ? 'Finish' : this.step.advance || 'Next';
      }
    },
    mounted: function() {
      var self = this;
      this.generation = 0;
      this.onResize = function() { self.schedulePosition(); };
      root.addEventListener('resize', this.onResize);
      root.document.addEventListener('scroll', this.onResize, true);
      if (root.ResizeObserver) {
        this.observer = new root.ResizeObserver(this.onResize);
        this.observer.observe(this.$refs.card);
      }
    },
    beforeUnmount: function() {
      root.removeEventListener('resize', this.onResize);
      root.document.removeEventListener('scroll', this.onResize, true);
      if (this.observer) this.observer.disconnect();
      root.cancelAnimationFrame(this.frame);
    },
    methods: {
      start: function() {
        if (this.active) return;
        this.index = 0;
        this.active = true;
        this.$refs.dialog.showModal();
        this.showStep();
      },
      showStep: function() {
        var self = this;
        var token = ++this.generation;
        var current = function() { return self.active && token === self.generation; };
        this.busy = true;
        this.note = '';
        this.position();
        Promise.resolve().then(function() { return self.show(self.step, current); }).catch(function() {
          if (current()) self.note = 'This part of the example could not run here. You can continue the tour.';
        }).then(function() {
          if (!current()) return;
          self.busy = false;
          self.$nextTick(function() {
            self.position();
            if (self.$refs.next) self.$refs.next.focus();
          });
        });
      },
      next: function() {
        if (this.busy) return;
        if (this.last) { this.finish(); return; }
        this.index++;
        this.showStep();
      },
      skipEvents: function() {
        if (this.busy || !this.step.events) return;
        while (this.step.events) this.index++;
        this.showStep();
      },
      back: function() {
        if (this.busy || this.index === 0) return;
        this.index--;
        this.showStep();
      },
      finish: function() {
        if (!this.active) return;
        this.active = false;
        this.generation++;
        if (this.$refs.dialog.open) this.$refs.dialog.close();
        this.$emit('finish');
      },
      key: function(event) {
        event.stopPropagation();
        if (event.key === 'ArrowRight') { event.preventDefault(); this.next(); }
        else if (event.key === 'ArrowLeft') { event.preventDefault(); this.back(); }
      },
      schedulePosition: function() {
        var self = this;
        root.cancelAnimationFrame(this.frame);
        this.frame = root.requestAnimationFrame(function() { self.position(); });
      },
      // The highlight, a dimmed page with a hole over each target, and the card beside it.
      position: function() {
        var step = this.step, w = root.innerWidth, h = root.innerHeight;
        var visible = function(selector) {
          return selector ? Array.prototype.slice.call(root.document.querySelectorAll(selector)).map(function(el) {
            return el.getBoundingClientRect();
          }).filter(function(r) { return r.width > 0 && r.height > 0; }) : [];
        };
        var rects, rect, highlight, holes, boxes, svg, size, point;
        if (!this.active) return;
        rects = visible(step.target);
        if (!rects.length) rects = visible(step.fallback);
        rect = rects.length ? {left: Math.min.apply(null, rects.map(function(r) { return r.left; })),
          top: Math.min.apply(null, rects.map(function(r) { return r.top; })),
          right: Math.max.apply(null, rects.map(function(r) { return r.right; })),
          bottom: Math.max.apply(null, rects.map(function(r) { return r.bottom; }))} : null;
        highlight = rect ? {left: Math.max(4, rect.left - 5), top: Math.max(4, rect.top - 5),
          right: Math.min(w - 4, rect.right + 5), bottom: Math.min(h - 4, rect.bottom + 5)} : null;
        this.highlightShown = !!highlight;
        this.overview = !highlight;
        if (highlight) {
          holes = [highlight].concat(visible(step.also).map(function(r) {
            return {left: r.left - 3, top: r.top - 3, right: r.right + 3, bottom: r.bottom + 3};
          }));
          boxes = holes.map(function(r) {
            return 'x="' + r.left + '" y="' + r.top + '" width="' + (r.right - r.left) + '" height="' + (r.bottom - r.top) + '" rx="7"';
          });
          // A mask keeps separate parts bright without uncovering the space between them.
          svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '"><defs><mask id="holes">' +
            '<rect width="100%" height="100%" fill="white"/>' + boxes.map(function(b) { return '<rect ' + b + ' fill="black"/>'; }).join('') +
            '</mask></defs><rect width="100%" height="100%" fill="#12202a" fill-opacity=".15" mask="url(#holes)"/>' +
            boxes.map(function(b) { return '<rect ' + b + ' fill="none" stroke="#147e6c" stroke-width="2"/>'; }).join('') + '</svg>';
          this.highlightStyle = {backgroundImage: 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")'};
        }
        size = this.$refs.card.getBoundingClientRect();
        point = tour.placeCard(highlight, {width: size.width, height: size.height}, {width: w, height: h});
        this.cardStyle = {left: point.left + 'px', top: point.top + 'px'};
      }
    },
    template: '\
<dialog id="studio-tour" ref="dialog" aria-labelledby="tour-title" aria-describedby="tour-description"\
  :class="{\'tour-overview\': overview}" @cancel.prevent="finish" @keydown="key">\
  <div id="tour-highlight" aria-hidden="true" :hidden="!highlightShown" :style="highlightStyle"></div>\
  <section id="tour-card" ref="card" :style="cardStyle">\
    <div class="tour-top"><span id="tour-count">Step {{ index + 1 }} of {{ steps.length }}</span>\
      <button id="tour-skip" type="button" @click="finish">Skip tour</button></div>\
    <div aria-live="polite" aria-atomic="true"><h2 id="tour-title">{{ step.title }}</h2>\
      <p id="tour-description"><template v-for="(part, i) in parts" :key="i"><wp-icon v-if="part.icon" :name="part.icon"\
        class="tour-inline-icon" :data-tour-icon="part.icon"></wp-icon><template v-else>{{ part.text }}</template></template><template v-if="note"> {{ note }}</template></p></div>\
    <progress id="tour-progress" :max="steps.length" :value="index + 1" aria-label="Tour progress"></progress>\
    <div class="tour-actions"><button id="tour-back" type="button" :disabled="busy || index === 0" @click="back">Back</button>\
      <button v-if="step.events" id="tour-skip-events" type="button" :disabled="busy" @click="skipEvents">Skip events</button>\
      <button id="tour-next" ref="next" type="button" :disabled="busy" @click="next">{{ nextLabel }}</button></div>\
  </section>\
</dialog>'
  };

  // On the visitor's page: the frame with the tour's copy of Studio.
  root.WPStudio.components.WpTourShell = {
    name: 'WpTourShell',
    data: function() {
      return {status: 'Loading the tour…', failed: false, ready: false};
    },
    mounted: function() {
      var self = this;
      this.onMessage = function(event) {
        var type = event.data && event.data.type;
        if (!self.frame || event.source !== self.frame.contentWindow || event.origin !== root.location.origin) return;
        if (type === 'wps-tour-done') self.close();
        else if (type === 'wps-tour-error') self.fail();
        else if (type === 'wps-tour-ready') {
          root.clearTimeout(self.timer);
          self.ready = true;
          self.frame.style.visibility = '';
          self.frame.focus();
        }
      };
      root.addEventListener('message', this.onMessage);
    },
    beforeUnmount: function() {
      root.removeEventListener('message', this.onMessage);
      root.clearTimeout(this.timer);
    },
    methods: {
      // The page's own address, its node choice included, with ?tour=demo.
      demoUrl: function() {
        var url = new root.URL(root.location.href);
        url.searchParams.set('tour', 'demo');
        url.searchParams.set('lesson', this.lesson);
        if (this.browserDemo) url.searchParams.set('node', 'swi-wasm');
        url.hash = '';
        return url.href;
      },
      start: function(lesson, browserDemo) {
        this.lesson = lesson;
        this.browserDemo = browserDemo;
        var dialog = this.$refs.dialog;
        if (dialog.open) return;
        dialog.showModal();
        this.load();
        this.$refs.close.focus();
      },
      load: function() {
        var self = this;
        this.removeFrame();
        this.failed = false;
        this.ready = false;
        this.status = 'Loading the tour…';
        this.frame = root.document.createElement('iframe');
        this.frame.title = 'Trinity Studio guided tour';
        this.frame.style.visibility = 'hidden';
        this.frame.src = this.demoUrl();
        this.frame.addEventListener('error', function() { self.fail(); });
        this.$refs.dialog.appendChild(this.frame);
        // The tour's copy starts a node of its own, which may take a while.
        this.timer = root.setTimeout(function() { self.fail(); }, 90000);
      },
      fail: function() {
        root.clearTimeout(this.timer);
        this.ready = false;
        if (this.frame) this.frame.style.visibility = 'hidden';
        this.status = 'The tour could not be loaded. Your programs are unchanged.';
        this.failed = true;
      },
      removeFrame: function() {
        root.clearTimeout(this.timer);
        if (this.frame) this.frame.remove();
        this.frame = null;
      },
      close: function() {
        this.removeFrame();
        this.ready = false;
        if (this.$refs.dialog.open) this.$refs.dialog.close();
      }
    },
    template: '\
<dialog id="tour-demo-shell" ref="dialog" aria-label="Guided tour" @cancel.prevent="close">\
  <div id="tour-demo-loading" :hidden="ready"><p id="tour-demo-status" role="status">{{ status }}</p>\
    <button id="tour-demo-retry" type="button" :hidden="!failed" @click="load">Retry</button>\
    <button id="tour-demo-close" ref="close" type="button" @click="close">Close tour</button></div>\
</dialog>'
  };
}(typeof window !== 'undefined' ? window : this));
