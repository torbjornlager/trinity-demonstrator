# Attribution

The Trinity Demonstrator builds on the work of many people in the Prolog
community. This document acknowledges contributions whose code, ideas, or
infrastructure made this project possible.

## Core platforms

- **Jan Wielemaker** — author and maintainer of [SWI-Prolog](https://www.swi-prolog.org/),
  the Prolog system on which the server-side of the Trinity Demonstrator runs.
  SWI-Prolog provides the engine, the standard libraries, the HTTP and WebSocket stacks, and
  the other wonderful infrastructure that this project depends on.

## Libraries and example programs

- **Richard O'Keefe** — for various libraries and example programs from
  *The Craft of Prolog* and the wider Prolog literature, several of which are
  adapted or referenced in the demonstrator's example collection.

## Discovery Hub globe

- **Vasco Asturiano** — [globe.gl](https://github.com/vasturiano/globe.gl) (MIT), which draws
  the globe in the Discovery Hub page (`web/discovery-hub.html`). Version 2.46.2 is vendored as
  `web/vendor/globe.gl.min.js` and bundles [three.js](https://threejs.org/) (MIT).
- **Natural Earth** — the public-domain 1:110m country outlines, via
  [world-atlas](https://github.com/topojson/world-atlas) 2.0.2, embedded in the same page.

## License

Third-party components are distributed under their own licenses; see the
`LICENSE` file at the repository root and the headers of individual source
files for details.
