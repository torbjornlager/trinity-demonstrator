/* Browser preferences shared by the demonstrator and Web Prolog Studio.

   The colour mode uses the demonstrator's existing storage, so it carries over
   between the two pages and across sibling hosts: the wp_theme_mode cookie
   (read first) and the wb.themeMode localStorage key, with the same cookie
   domains as the demonstrator's persistPortalTheme. Settings that only Web
   Prolog Studio has use new wps.* keys. Storage, cookies and the system
   colour scheme are passed in, so Node tests can use fakes. See
   docs/EDITOR_UI_PLAN.md (Preferences). */
(function(root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPClient = root.WPClient || {};
    root.WPClient.preferences = api;
  }
}(typeof window !== 'undefined' ? window : this, function() {
  'use strict';

  var THEME_COOKIE = "wp_theme_mode";
  var THEME_KEY = "wb.themeMode";
  var CODE_COLORING_KEY = "wb.webPrologCodeColoring";
  var SXML_COLORING_KEY = "wb.sxmlCodeColoring";
  var LOG_KINDS_KEY = "wb.visibleLogKinds";
  var LOG_KINDS_VERSION_KEY = "wb.visibleLogKindsVersion";
  var UI_KEY = "wps.ui.v1";
  var LAYOUT_KEY = "wps.layout.v1";
  var WELCOME_KEY = "wps.welcomeDismissed";
  // Web Prolog Studio's diagram: spacing (0 to 100 per cent, in steps of
  // 5) and SXML Studio's advanced layout settings, which the diagram checks.
  var DIAGRAM_KEY = "wps.diagram.v1";
  // The terminal's settings in Studio: whether a program's request for input
  // is answered in a dialog (as in SXML Studio) as well as at the terminal.
  var TERMINAL_KEY = "wps.terminal.v1";
  var TERMINAL_DEFAULTS = Object.freeze({inputDialog: true});
  var THEMES = ["system", "light", "dark"];
  var FONT_WEIGHTS = [300, 400, 500, 600, 700];
  // The terminal shares the editor pane, where SXML Studio has its diagram:
  // the editor alone (source), both (split) or the terminal alone, side by
  // side (beside) or stacked (below), at a remembered share of the pane for
  // each arrangement. Logger and settings are the side panel's tabs, in Web
  // Prolog mode the Runner too (shown first), and in
  // SXML mode (mode "statechart") the terminal, where the diagram has taken
  // its place in the editor pane.
  var SIDE_TABS = ["runner", "inspector", "terminal", "logger", "settings"];
  var MODES = ["prolog", "statechart"];
  var VIEWS = ["source", "split", "terminal"];
  var SPLITS = ["beside", "below"];
  var UI_DEFAULTS = Object.freeze({fontSize: 100, fontWeight: 500});
  var LAYOUT_DEFAULTS = Object.freeze({examplesVisible: true, rightWidth: 320, sideTab: "runner",
    view: "split", split: "beside", sourceWidth: 50, sourceHeight: 50, sharedVisible: false, sharedWidth: 30,
    mode: "prolog"});

  function isLoopbackHost(host) {
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  }

  // The same domains as the demonstrator: the parent domain and the host
  // itself, or only the host (null) on localhost and loopback addresses.
  function cookieDomains(hostname) {
    var parts;
    if (!hostname || hostname === "localhost" || isLoopbackHost(hostname)) {
      return [null];
    }
    parts = String(hostname).split(".");
    if (parts.length >= 2) {
      return ["." + parts.slice(-2).join("."), null];
    }
    return [null];
  }

  function readCookie(cookieText, name) {
    var prefix = name + "=";
    var parts = String(cookieText || "").split(/;\s*/);
    var index;
    for (index = 0; index < parts.length; index += 1) {
      if (parts[index].indexOf(prefix) === 0) {
        return decodeURIComponent(parts[index].slice(prefix.length));
      }
    }
    return "";
  }

  function cookieText(name, value, options) {
    var parts = [name + "=" + encodeURIComponent(value)];
    var opts = options || {};
    if (typeof opts.maxAge === "number") {
      parts.push("Max-Age=" + String(opts.maxAge));
    }
    parts.push("Path=" + (opts.path || "/"));
    parts.push("SameSite=" + (opts.sameSite || "Lax"));
    if (opts.domain) {
      parts.push("Domain=" + opts.domain);
    }
    return parts.join("; ");
  }

  function normalizeTheme(theme) {
    return theme === "dark" || theme === "light" ? theme : "system";
  }

  function resolvedTheme(theme, systemDark) {
    var preference = normalizeTheme(theme);
    if (preference !== "system") {
      return preference;
    }
    return systemDark ? "dark" : "light";
  }

  // As the demonstrator's normalizeCodeColoringValue for Web Prolog code.
  function normalizeCodeColoring(value) {
    return value === "prolog" ? "prolog" : "none";
  }

  // As the demonstrator's normalizeCodeColoringValue for SXML code.
  function normalizeSxmlColoring(value) {
    return value === "xml" ? "xml" : "none";
  }

  function normalizeUi(value) {
    value = value || {};
    return {
      fontSize: typeof value.fontSize === "number" && isFinite(value.fontSize) &&
        value.fontSize >= 90 && value.fontSize <= 150 ? value.fontSize : UI_DEFAULTS.fontSize,
      fontWeight: FONT_WEIGHTS.indexOf(value.fontWeight) >= 0 ? value.fontWeight : UI_DEFAULTS.fontWeight
    };
  }

  function normalizeLayout(value) {
    value = value || {};
    return {
      examplesVisible: typeof value.examplesVisible === "boolean"
        ? value.examplesVisible : LAYOUT_DEFAULTS.examplesVisible,
      rightWidth: typeof value.rightWidth === "number" && isFinite(value.rightWidth) &&
        value.rightWidth >= 280 && value.rightWidth <= 4000
        ? Math.round(value.rightWidth) : LAYOUT_DEFAULTS.rightWidth,
      sideTab: SIDE_TABS.indexOf(value.sideTab) >= 0 ? value.sideTab : LAYOUT_DEFAULTS.sideTab,
      view: VIEWS.indexOf(value.view) >= 0 ? value.view : LAYOUT_DEFAULTS.view,
      split: SPLITS.indexOf(value.split) >= 0 ? value.split : LAYOUT_DEFAULTS.split,
      sourceWidth: share(value.sourceWidth, LAYOUT_DEFAULTS.sourceWidth),
      sourceHeight: share(value.sourceHeight, LAYOUT_DEFAULTS.sourceHeight),
      sharedVisible: typeof value.sharedVisible === "boolean" ? value.sharedVisible : LAYOUT_DEFAULTS.sharedVisible,
      sharedWidth: share(value.sharedWidth, LAYOUT_DEFAULTS.sharedWidth),
      mode: MODES.indexOf(value.mode) >= 0 ? value.mode : LAYOUT_DEFAULTS.mode
    };
  }

  // A percentage strictly between 0 and 100, to a tenth.
  function spacing(value) {
    return typeof value === "number" && isFinite(value) && value >= 0 && value <= 100 && value % 5 === 0 ? value : 50;
  }
  function normalizeDiagram(value) {
    value = value && typeof value === "object" ? value : {};
    return {
      horizontalSpacing: spacing(value.horizontalSpacing),
      verticalSpacing: spacing(value.verticalSpacing),
      layout: value.layout && typeof value.layout === "object" && !Array.isArray(value.layout) ? value.layout : {}
    };
  }

  function normalizeTerminal(value) {
    value = value && typeof value === "object" ? value : {};
    return {inputDialog: typeof value.inputDialog === "boolean" ? value.inputDialog : TERMINAL_DEFAULTS.inputDialog};
  }

  function share(value, fallback) {
    return typeof value === "number" && isFinite(value) && value > 0 && value < 100
      ? Math.round(value * 10) / 10 : fallback;
  }

  function browserEnvironment() {
    var media = typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    return {
      storage: window.localStorage,
      getCookies: function() { return document.cookie; },
      setCookie: function(text) { document.cookie = text; },
      hostname: window.location.hostname,
      systemDark: function() { return !!(media && media.matches); },
      onSystemChange: function(listener) {
        if (media && typeof media.addEventListener === "function") media.addEventListener("change", listener);
        else if (media && typeof media.addListener === "function") media.addListener(listener);
      }
    };
  }

  function create(env) {
    env = env || browserEnvironment();

    function readJson(key) {
      try { return JSON.parse(env.storage.getItem(key)); }
      catch (error) { return null; }
    }
    function writeJson(key, value) {
      try { env.storage.setItem(key, JSON.stringify(value)); }
      catch (error) { /* Storage may be full or disabled; the page still works. */ }
    }

    // As the demonstrator's storedPortalTheme: a valid cookie wins and is
    // copied to localStorage; otherwise localStorage; otherwise "system".
    function theme() {
      var stored = readCookie(env.getCookies(), THEME_COOKIE);
      if (stored === "system" || stored === "dark" || stored === "light") {
        env.storage.setItem(THEME_KEY, stored);
        return stored;
      }
      stored = env.storage.getItem(THEME_KEY);
      if (stored === "system" || stored === "dark" || stored === "light") {
        return stored;
      }
      return "system";
    }

    // As the demonstrator's persistPortalTheme.
    function setTheme(value) {
      var next = normalizeTheme(value);
      env.storage.setItem(THEME_KEY, next);
      cookieDomains(env.hostname).forEach(function(domain) {
        env.setCookie(cookieText(THEME_COOKIE, next, {domain: domain, maxAge: 31536000}));
      });
      return next;
    }

    return {
      theme: theme,
      setTheme: setTheme,
      resolvedTheme: function(value) {
        return resolvedTheme(value === undefined ? theme() : value, env.systemDark());
      },
      onSystemChange: function(listener) {
        if (env.onSystemChange) env.onSystemChange(listener);
      },
      // Editor colouring for Web Prolog code, shared with the demonstrator.
      codeColoring: function() { return normalizeCodeColoring(env.storage.getItem(CODE_COLORING_KEY)); },
      setCodeColoring: function(value) {
        var next = normalizeCodeColoring(value);
        env.storage.setItem(CODE_COLORING_KEY, next);
        return next;
      },
      // Editor colouring for SXML code, shared with the demonstrator.
      sxmlColoring: function() { return normalizeSxmlColoring(env.storage.getItem(SXML_COLORING_KEY)); },
      setSxmlColoring: function(value) {
        var next = normalizeSxmlColoring(value);
        env.storage.setItem(SXML_COLORING_KEY, next);
        return next;
      },
      // The logger's visible kinds, shared with the demonstrator: the stored
      // text and its version, for log-format's restoreLogKinds, and the
      // demonstrator's persistLoggerFilters.
      storedLogKinds: function() {
        return {stored: env.storage.getItem(LOG_KINDS_KEY), version: env.storage.getItem(LOG_KINDS_VERSION_KEY)};
      },
      setLogKinds: function(kinds) {
        env.storage.setItem(LOG_KINDS_KEY, JSON.stringify(kinds));
        env.storage.setItem(LOG_KINDS_VERSION_KEY, "2");
      },
      ui: function() { return normalizeUi(readJson(UI_KEY)); },
      setUi: function(value) {
        var next = normalizeUi(value);
        writeJson(UI_KEY, next);
        return next;
      },
      layout: function() { return normalizeLayout(readJson(LAYOUT_KEY)); },
      setLayout: function(value) {
        var next = normalizeLayout(value);
        writeJson(LAYOUT_KEY, next);
        return next;
      },
      diagram: function() { return normalizeDiagram(readJson(DIAGRAM_KEY)); },
      setDiagram: function(value) {
        var next = normalizeDiagram(value);
        writeJson(DIAGRAM_KEY, next);
        return next;
      },
      terminal: function() { return normalizeTerminal(readJson(TERMINAL_KEY)); },
      setTerminal: function(value) {
        var next = normalizeTerminal(value);
        writeJson(TERMINAL_KEY, next);
        return next;
      },
      welcomeDismissed: function() { return env.storage.getItem(WELCOME_KEY) === "1"; },
      setWelcomeDismissed: function(dismissed) {
        if (dismissed) env.storage.setItem(WELCOME_KEY, "1");
        else env.storage.removeItem(WELCOME_KEY);
      },
      // Studio's own settings go back to their defaults. The colour mode and
      // code colouring are shared with the demonstrator and are left alone.
      resetStudio: function() {
        [UI_KEY, LAYOUT_KEY, WELCOME_KEY, DIAGRAM_KEY, TERMINAL_KEY].forEach(function(key) { env.storage.removeItem(key); });
      }
    };
  }

  // Applies a colour mode and UI typography to the document: the
  // demonstrator's data-theme attribute and colour scheme, and the light class
  // and font variables the Studio stylesheets use.
  function apply(doc, theme, ui) {
    var root = doc.documentElement;
    var typography = normalizeUi(ui);
    root.setAttribute("data-theme", theme);
    root.style.colorScheme = theme;
    root.style.setProperty("--ui-font-scale", String(typography.fontSize / 100));
    root.style.setProperty("--ui-font-weight", String(typography.fontWeight));
    if (doc.body) {
      doc.body.classList.toggle("light", theme === "light");
      doc.body.style.fontWeight = "var(--ui-font-weight,500)";
    }
  }

  return {
    THEME_COOKIE: THEME_COOKIE,
    THEME_KEY: THEME_KEY,
    CODE_COLORING_KEY: CODE_COLORING_KEY,
    SXML_COLORING_KEY: SXML_COLORING_KEY,
    LOG_KINDS_KEY: LOG_KINDS_KEY,
    LOG_KINDS_VERSION_KEY: LOG_KINDS_VERSION_KEY,
    UI_KEY: UI_KEY,
    LAYOUT_KEY: LAYOUT_KEY,
    WELCOME_KEY: WELCOME_KEY,
    DIAGRAM_KEY: DIAGRAM_KEY,
    TERMINAL_KEY: TERMINAL_KEY,
    TERMINAL_DEFAULTS: TERMINAL_DEFAULTS,
    normalizeDiagram: normalizeDiagram,
    THEMES: THEMES,
    FONT_WEIGHTS: FONT_WEIGHTS,
    UI_DEFAULTS: UI_DEFAULTS,
    LAYOUT_DEFAULTS: LAYOUT_DEFAULTS,
    cookieDomains: cookieDomains,
    readCookie: readCookie,
    cookieText: cookieText,
    normalizeTheme: normalizeTheme,
    resolvedTheme: resolvedTheme,
    normalizeCodeColoring: normalizeCodeColoring,
    normalizeSxmlColoring: normalizeSxmlColoring,
    normalizeUi: normalizeUi,
    normalizeLayout: normalizeLayout,
    create: create,
    apply: apply
  };
}));
