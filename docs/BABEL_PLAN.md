# Babel · A plan for the first playtests

**First playable milestone** — Open [Babel on N4](https://n4.elfenbenstornet.se/babel) on a computer, iPad or Quest 3. Start in a small timber room marked *puppy*. A brass plaque asks:

> Find the dog that holds logs by the fire. Bring its name back here.

Climb the stairs to *dog*. A gallery leads to breeds, two staircases to broader concepts. A lift offers other meanings of **dog**. Choose the fireplace sense. The doors open on a cool metal workshop with two iron supports and the name *andiron*. Take a rubbing of the nameplate and find the way back. The rubbing appears beside the original clue.

This two-minute target tests whether the building makes the wordplay understandable. The first technical test can use simple shapes. Keep the clue, the change in materials and the iron supports. They do more work than a large collection of decorative assets.

**Decision after playtesting** — Choose the experience worth expanding. Can someone remember the route as a place, solve a second clue without a tutorial, or do something interesting with another visitor? Keep the prototypes available side by side until we know.

## Three small experiments

Build one Babylon.js client with a shared set of rooms, controls and interaction events. Give each experiment a named link from the same entrance, such as `/babel?try=riddle`. Keep the initial route and return journey comparable. A visitor can restart or go back to the entrance in every mode.

| Experiment | What changes | What to watch |
| --- | --- | --- |
| **A · The riddle** | A short solo treasure hunt. Choose labelled doors and lift destinations with a brief fade. Carry the rubbing back to *puppy*. | Does the player discover the second meaning, distinguish a new sense from a breed, and get home unaided? |
| **B · The gallery** | Run the same errand with a walkable passage, a landing overlooking the dog gallery and a physical lift lobby. Allow free exploration after the errand. Keep teleport available. | Does the player use landmarks to retrace the route? Is the extra travel worth the time and rendering cost? |
| **C · The rendezvous** | One visitor starts at *puppy*, another in the workshop. Each holds half a clue. Meet in *dog*, exchange the clues, then bring the rubbing home together. A Prolog guide can fill the second role. | Can two people coordinate through the shared world? Does the guide make a useful decision from a real WordNet relation? Does either player miss the other when absent? |

Try A first. As soon as its controls work, prove shared presence with two clients in one room, before investing in B's scenery. B and C can then be tried independently. C can use A's transitions. If a single feature wins, such as B's balcony or C's guide, keep that feature without committing to the rest of the variant.

## What we have to start from

- The earlier Babylon.js download (`gemini-code-1797679647584.html`) includes a mock graph, room construction, picking and XR setup. Use it as reference material. The later GLB and painting draft (`gemini-code-1797792003772.html`) ends mid-definition. A tower painting is present in Downloads. The Prolog generator, matching launcher and named GLBs have not been located. Reuse complete originals if they turn up. None is needed for the first walk.
- The local `GitHub/node/node` WordNet files include senses, glosses and hypernyms. Other local copies use different IDs. Obtain a single complete WordNet 3.0 Prolog release, record its checksum and include its attribution before publishing any extracts. Re-run the checks below against that release. Use the [Princeton Prolog format](https://wordnet.princeton.edu/documentation/prologdb5wn) for relation direction and lexical word numbers.
- The requested public URL returned HTTP 404 during planning. The [deployment handover](RETURN_HANDOVER.md#32-what-caddy-serves) describes Caddy serving static pages separately from the native nodes. [N4](../Deployment/start_n4.pl) runs the ACTOR profile and starts resident services. Check the actual release configuration before staging a change. The repository's [Caddyfile](../Deployment/Caddyfile) alone does not describe the live page release.

### First data tests

These are observations from the local sense and hypernym files. The handover's sample JSON is useful for its shape. Several example IDs need correction.

| Place | Synset | Test |
| --- | --- | --- |
| Puppy | `101322604` | Going up leads to dog. The example's `102084732` denotes pooch. |
| Dog | `102084071` | Preserve both parents, canine and domestic animal, and all 18 immediate children in the full graph. Corgi is a useful detour. |
| Andiron | `102710044` | The word *dog* belongs to both synsets. The lift works in both directions. |
| Fabric | `103309808` | With 173 immediate children, this is a useful stress test for a directory. Test it separately from the puzzle. |
| Paw | `102439929` | The example's `102158846` denotes a marked tail. Verify an actual part relation before drawing a hatch. A plausible association alone is insufficient. |

**A design consequence of multiple inheritance** — Dog is eight steps from *entity* by the shortest path, via *domestic animal*. Its other parent, *canine*, is twelve steps from *entity*. A stair to a more general concept can therefore increase the shortest-path depth. Use the relation to orient the stair and depth to influence the architecture. Avoid absolute floor numbers. Remember the actual entrance for the way back. Generate the same layout for a given synset and layout version regardless of arrival route.

## Build and release sequence

### 1 · Make the smallest round trip

- Work in the demonstrator, initially under `web/babel/` with tests alongside the demonstrator's existing browser tests. Keep the reusable node libraries unchanged. Pin and serve Babylon.js locally.
- Start with a small checked JSON fixture for puppy, dog, canine, domestic animal, corgi and andiron. Offer both *andiron* and *hot dog* (`107676602`) in the lift so the destination is a choice. Limit the visible graph explicitly to the trial area. Every offered exit must work and every room must have a way back.
- Share one selection action across mouse, touch and XR rays. Make the clue, glosses, lift choices, rubbing and restart usable inside the 3D scene. Distinguish dragging from selecting. Replace teleport surfaces on room changes and keep the last valid room if loading fails.
- Rehearse locally on isolated ports. Then publish the static trial at the requested HTTPS address for testing on real devices, with the entrance opening the first available experiment directly. Use absolute `/babel/` asset paths so the bare URL works. Keep a direct link to each completed experiment.

**Pass** when a visitor can complete A on all three devices, including a wrong turn and a return trip. Record genuine headset results separately from desktop simulation.

### 2 · Prove that Trinity changes the experience

- Start a supervised service on a disposable Trinity ACTOR node. For the first test use one room actor and two visitor actors. Use the existing Web Prolog client and WebSocket transport for join, take, show and leave. Send semantic actions, keeping head and hand tracking local.
- Put a single brass token in the room. When both visitors reach for it, the room actor grants it once. Both see who holds it. On disconnect the token returns and the stale occupant disappears. Repeat with the computer and iPad, then with the headset.
- Expand to one actor per occupied room and a guide actor. Validate moves against the same exits used by the renderer. Retire empty rooms after a short idle period. Let a guide inspect the graph to choose a hint or walk to the next room. Show a short optional record of the real exchanges so a demonstrator can explain the actors.

**Pass** when both clients agree on occupants and token ownership after simultaneous actions and reconnects. A paired run must stay separate from a second pair. Solo exploration remains available when the service is offline.

### 3 · Replace the fixture with live WordNet

- Build or recover `room_blueprint/2` in an application module. Load the data once. Test output against the small graph before enabling arbitrary noun rooms. Measure startup, memory, first lookup and repeat lookup separately from rendering.
- Keep the handover's JSON fields and grouped exits. Use the same client adapter for fixtures and a proposed same-origin `GET /babel/api/room/<synset_id>`. Keep blueprints cacheable by dataset and layout version. Live occupants and inventory travel separately through Trinity.
- Start with hypernyms, their inverse and the lift grouped by shared word. Add verified part/whole hatches and word-specific antonym mirrors after the core trip. Compute minimum depth with tabling, pick wing anchors deterministically and provide a neutral fallback. Keep the animal and artifact wings visually distinct.
- Test the proposed room sizes at 6/7 and 24/25 exits. Count one lift per shared word, with its senses listed inside. For *fabric*, compare a paged directory with a small set of summoned doors. Every destination must be reachable without spawning hundreds of signs.
- Measure the cost on an isolated N4 equivalent. If the dataset is too heavy for a shared node, run the read-only generator in a separate SWI process behind the same URL and keep the actors on Trinity.

**Pass** when the original trip works unchanged, an unseen noun room opens on demand, two clients see identical exits, and an invalid ID offers recovery. Test repeated transitions for accumulating meshes, textures, teleport floors and actors.

### 4 · Compare and choose

Finish B and C using the same data. Run each with the same starting clue, varying the order across players. Give returning players an unfamiliar second clue to separate learning the puzzle from learning the building.

> Start with a whooping crane. Find a crane that can lift a steel beam. What is the simpler machine hanging its tackle from a boom?

The second route adds a descent after the lift. The local files give *whooping crane* (`102013177`) → *crane* the bird (`102012849`) → *crane* the machine (`103126707`) → *derrick* (`103178430`).

For each device and experiment, record completion time, hints, wrong turns, comfort, pauses during room changes and what the player would choose to do next.

| Device | Minimum real-device check |
| --- | --- |
| This computer | Mouse look, WASD, click signs and doors, resize, reload and restart. |
| iPad Safari | Drag to look, tap to move or select, rotate the screen, resume after backgrounding. No hover or keyboard dependency. |
| Quest 3 in Meta Quest Browser | Enter immersive VR from the page, read choices at a comfortable distance, point and trigger, teleport after multiple transitions, exit and re-enter VR. Record frame timing at the active refresh rate. Avoid forced camera motion. |

Reject any version with an inaccessible interaction or persistent discomfort. Prefer the simplest version that people want to revisit and that makes Trinity's role visible. If the cooperative version wins on engagement but the walkable version causes discomfort, pair the actors with the short transitions.

## Deployment boundaries

Use the demonstrator's established static release mechanism and scope the new Caddy routes to N4's exact `/babel` and `/babel/*` paths. Rehearse on an isolated copy with a clean release tree. Preserve existing pages and WebSocket routing. Stage the actor service and API separately from the static release. Check the bare URL, assets, launch links, existing demonstrator and a normal actor session after each change. Retain the previous route configuration, static files and service version so each step can be reversed independently.

Defer other parts of speech, continuous construction of a whole tower, paid generation of paintings, elaborate models, voice chat and continuous avatar tracking. A single reusable prop and procedural art are enough to test the first idea.
