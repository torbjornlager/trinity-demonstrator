/* Example and tutorial catalogue shared by the demonstrator and Web Prolog
   Studio: which examples the drawer shows, which profile each needs, the
   examples index, and the tutorials for each profile. Moved from
   web/demonstrator.html with unchanged behaviour; see docs/EDITOR_UI_PLAN.md.
   tools/test_open_exercises.py reads the curation below from this file. */
(function(root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.WPClient = root.WPClient || {};
    root.WPClient.examples = api;
  }
}(typeof window !== 'undefined' ? window : this, function() {
  'use strict';

  // Temporary drawer curation. Set false to restore the Jev tutorial and
  // the hidden code entries; the source files remain available.
  var HIDE_EXPERIMENTAL_EXAMPLES = true;
  function isDrawerExampleVisible(example) {
    if (!HIDE_EXPERIMENTAL_EXAMPLES) return true;
    var number = parseInt(example.name, 10);
    var hidden = example.kind === "statechart"
      ? [15, 16, 17, 18, 19, 20] : [21, 22, 23, 24, 25];
    return hidden.indexOf(number) < 0;
  }
  var WEB_PROLOG_EXAMPLE_REQUIRED_PROFILES = Object.freeze({
    "01 queens.pl": "stateless",
    "02 grammar.pl": "stateless",
    "03 expert-system.pl": "isotope",
    "04 count_server.pl": "actor",
    "05 fridge.pl": "actor",
    "06 ping-pong.pl": "actor",
    "07 selective-receive.pl": "actor",
    "08 priority_queue.pl": "actor",
    "09 alarm.pl": "actor",
    "10 links.pl": "actor",
    "11 ring.pl": "actor",
    "12 dining_philosophers.pl": "actor",
    "13 parallel.pl": "actor",
    "14 backtracking.pl": "actor",
    "15 simple_toplevel.pl": "actor",
    "16 fridge_server.pl": "actor",
    "17 rpc.pl": "stateless",
    "18 proof-trees.pl": "stateless",
    "19 promise-and-yield.pl": "stateless",
    "20 expert-system-agent.pl": "actor",
    "21 model-actor.pl": "actor",
    "22 service-policy.pl": "stateless",
    "23 jev-agent.pl": "actor",
    "24 jev-sxml-agent.pl": "actor",
    "25 linda.pl": "actor",
    "26 distributed-ping-pong.pl": "actor"
  });

  function normalizeExampleEntry(entry, kind) {
    if (!entry || typeof entry !== "object") {
      return null;
    }
    if (typeof entry.url !== "string" || typeof entry.name !== "string") {
      return null;
    }
    return {
      url: entry.url,
      name: entry.name,
      kind: kind
    };
  }

  function exampleRequiredProfile(example) {
    if (example.kind === "statechart") {
      return "actor";
    }
    return WEB_PROLOG_EXAMPLE_REQUIRED_PROFILES[example.name] || "actor";
  }

  function transportModeRank(mode) {
    if (mode === "stateless") {
      return 1;
    }
    if (mode === "isotope") {
      return 2;
    }
    return 3;
  }

  function isExampleUnavailable(example, profile) {
    return transportModeRank(exampleRequiredProfile(example)) >
      transportModeRank(profile);
  }

  function exampleUnavailableTitle(example, profile) {
    var required;
    if (!isExampleUnavailable(example, profile)) {
      return null;
    }
    required = exampleRequiredProfile(example);
    return "Requires an " + (required === "isotope" ? "ISOTOPE" : "ACTOR") + " node";
  }

  // Where the examples index is: the node's route, or the static build's file.
  function examplesIndexUrl(host) {
    return host.isStatic ? host.asset("examples_index.json") : "/examples_index";
  }

  // The example lists in an examples index. The browser node uses its own
  // list when the index has one, and otherwise the actor examples.
  function examplesFromIndex(json, browserNode) {
    var actors = Array.isArray(json && json.actors) ? json.actors : [];
    var statecharts = Array.isArray(json && json.statecharts) ? json.statecharts : [];
    var swiWasm = Array.isArray(json && json.swi_wasm) ? json.swi_wasm : [];
    return {
      actors: (browserNode && swiWasm.length > 0 ? swiWasm : actors)
        .map(function(entry) { return normalizeExampleEntry(entry, "prolog"); })
        .filter(Boolean),
      statecharts: statecharts
        .map(function(entry) { return normalizeExampleEntry(entry, "statechart"); })
        .filter(Boolean)
    };
  }

  // An example's name as Web Prolog Studio lists it, without its extension,
  // as SXML Studio lists its charts: "06 ping-pong.pl" is "06 ping-pong".
  function exampleLabel(name) {
    return String(name || "").replace(/\.(pl|xml|sxml)$/i, "");
  }

  // The tutorials for a profile: "isobase", "isotope" or "actor".
  function tutorialsForProfile(profile) {
    if (profile === "isobase") {
      return {
        profile: profile,
        path: "/isobase-profile-tutorial",
        label: "The ISOBASE profile",
        apiPath: "/isobase-api-tutorial",
        apiLabel: "The stateless HTTP API",
        behaviourPath: "",
        behaviourLabel: ""
      };
    }
    if (profile === "isotope") {
      return {
        profile: profile,
        path: "/isotope-profile-tutorial",
        label: "The ISOTOPE profile",
        apiPath: "/isotope-api-tutorial",
        apiLabel: "The semi-stateful HTTP API",
        behaviourPath: "",
        behaviourLabel: ""
      };
    }
    return {
      profile: profile,
      path: "/actor-profile-tutorial",
      label: "The ACTOR profile",
      apiPath: "/actor-api-tutorial",
      apiLabel: "The stateful WebSocket API",
      behaviourPath: HIDE_EXPERIMENTAL_EXAMPLES ? "" : "/jev-sxml-tutorial",
      behaviourLabel: "Jev agent experiment"
    };
  }

  return {
    HIDE_EXPERIMENTAL_EXAMPLES: HIDE_EXPERIMENTAL_EXAMPLES,
    REQUIRED_PROFILES: WEB_PROLOG_EXAMPLE_REQUIRED_PROFILES,
    isDrawerExampleVisible: isDrawerExampleVisible,
    normalizeExampleEntry: normalizeExampleEntry,
    exampleRequiredProfile: exampleRequiredProfile,
    transportModeRank: transportModeRank,
    isExampleUnavailable: isExampleUnavailable,
    exampleUnavailableTitle: exampleUnavailableTitle,
    examplesIndexUrl: examplesIndexUrl,
    examplesFromIndex: examplesFromIndex,
    exampleLabel: exampleLabel,
    tutorialsForProfile: tutorialsForProfile
  };
}));
