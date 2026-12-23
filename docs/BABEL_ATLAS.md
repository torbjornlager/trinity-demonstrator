# Prototype C · The noun atlas

[The tower](https://n4.elfenbenstornet.se/babel/atlas/) is a 2D experiment
with a permanent address for every Princeton WordNet 3.0 noun synset.
The red marker is your selection in this atlas. Prototype B has its own
player positions and generates a different layout as you travel.

Choose a level, tap a district to enlarge it, then select an individual room.
Pinch, scroll or use + and −. Fit restores the whole plan. The arrows in the
details panel revisit earlier views. On small screens expand the lower panel.
Search by spelling or synset number. The page address tracks the selected room
or level so you can share a link. Try [Puppy](https://n4.elfenbenstornet.se/babel/atlas/?room=101322604)
or [level 7](https://n4.elfenbenstornet.se/babel/atlas/?level=7).

## Reading the architecture

Entity is level 0. Level numbers increase with shortest distance from Entity
using noun hypernyms and instance relations. The primary parent is on the
previous level. The smallest parent ID breaks ties. Other parents, including
those on the same level, remain reachable through diamond passages. A star
marks other senses sharing a spelling. The room panel lists these destinations.

Each floor has its own local coordinate system. Sort by primary ancestry,
then alphabetically among siblings. Recursively divide the longer axis near
the median, preferring higher branch boundaries. The two partitions exactly
cover their parent. This gives every room roughly 100 square metres including
its share of the corridors. The coordinates are decimetres and each room
is inset 0.8 metres on every side. A shared boundary thus gives a 1.6 metre
corridor. District labels summarise ancestry at the current scale. Colours
repeat across branches. The tower section uses schematic widths.

## C3 · Walk the tower

[Start inside Puppy](https://n4.elfenbenstornet.se/babel/walk/) or select
**Walk from …** in a room's atlas panel. The walk uses the same floor
rectangles and north-facing entrances as the plan. The perimeter wall
extends 0.8 metres beyond the outermost cells to complete the outer lane.
The starting room defines the local origin. The browser builds only nearby
rooms, using a spatial grid to find walls and doors as you walk.

Follow the paw prints through the arch, turn right, turn left at the first
junction and go round the back of Pug to enter from the north. M or Map
shows a larger plan. Tap the room title for its definition. The atlas
link takes you to the current or most recently visited room.

- Tap to start or stop walking and drag to look. WASD moves, left and right
  arrows turn. The small red arrow tracks your heading.
- In Quest VR, walk with the left stick, turn with the right, and use B
  or Y to toggle the plan. With tracked hands, pinch thumb and index to
  start or stop, thumb and middle finger to turn, and both index pinches
  together to toggle the plan.
- To play lying down, choose **Recline** beside **Enter VR**. Rest your head
  during the three-second countdown. Babel sets your forward direction
  and places your eyes 1.58 metres above the current floor. Press X to
  level the view again. Flick the right stick vertically to adjust pitch
  in ten-degree increments. Exit VR and choose **Enter VR** for upright play.
- In Puppy, take the right-hand stairs up to Dog on level 8. Automatic
  walking pauses on each landing. Go straight for Pug or turn left and
  cross Dog to the stairs up to Domestic Animal. From there, turn right
  across each landing and double back up the next flight. All nine flights
  work in reverse.

The climb follows the first parent recorded for each noun in the atlas.
Puppy → Dog → Domestic Animal → Animal → Organism → Living Thing → Whole
→ Object → Physical Entity → Entity. Each floor retains its own plan.
The walk offsets the floors horizontally to line up the stair openings.
At [Entity](https://n4.elfenbenstornet.se/babel/walk/?room=100001740),
cross the landing to the blue stairs marked Abstraction. Turn right across
each landing and double back down the next flight. This route follows
Entity → Abstraction → Communication → Auditory Communication → Music
→ Dance Music → [Tango](https://n4.elfenbenstornet.se/babel/walk/?room=107057829).
It ends at the musical sense of Tango on level 6.

The two wings share Entity. Below it, each wing uses its own copy of the
atlas coordinates, with only that wing's stairs. Switch wings at Entity
or start directly in a room on either route from the atlas. Choose Stairs for other routes.

C3 is a solo walk. Prototype B retains multiplayer and the dog actor.

### Choose any WordNet staircase

Open **Stairs** (R) inside a room. Search its direct neighbours by word,
synonym or room number. The up arrow leads to a broader concept and the
down arrow to a more specific one. For example, Puppy has two parents.
Dog is on atlas level 8 and Pup is on level 9, the same level as Puppy.

In Quest, open the map with B, Y or both index pinches. Press the trigger
or pinch once to see the choices. Look at a row and select it with the
trigger or another pinch. Large lists open in alphabetical groups. Use
Back to return to the previous group or close the map to cancel.

Choosing a word builds one reversible flight in the current room. Walk
to the open end between the rails. Finish crossing before making another
choice. The next selection replaces the flight. **Start again** restores
the original layout. This also works for rooms reached along a corridor
or opened directly from the atlas, including levels 10 through 18.

The browser indexes all 84,427 parent links in both directions. Each
selection aligns two local floor plans around the staircase. Atlas depth
uses the primary parent, so some other links stay on the same numbered
floor or skip levels. Each still gets one flight. The browser releases
the old geometry and reuses the loaded definitions.

### Grand Atrium

[Open the Grand Atrium](https://n4.elfenbenstornet.se/babel/walk/?atrium)
or select **Atrium** from any C3 room. In VR, open the map, look at
**Enter Grand Atrium** and pinch or press the trigger. **Return** takes
you back to the position you left, including any custom staircase.
Crossing a glowing arch instead begins a new walk in its labelled room.

The plaza, gallery and crown span 82 metres across. Twelve staircases
and four open lifts connect the three decks. The gold lines on the map
are stairs. Turquoise paths are lifts and bridges. Approach a lift to call
it, walk onto its turquoise circle and wait for the chime. Start walking
again to leave. The first lift straight ahead takes you to the bridge
facing Entity. From the [Crown starting point](https://n4.elfenbenstornet.se/babel/walk/?atrium=crown),
walk straight under the Skywalk sign. Each of the eight mint staircases
rises from the Crown (12 m) to the Skywalk (24 m). Follow the dotted
trail to the violet steps, which lead to Eight Gates (36 m). Walk under
the descending sign to retrace either flight. Walking follows the bend
and pauses on each landing. You can stop, turn around and resume. On
Quest the headset controls the view throughout the walk.

The 18 lower gates and eight domain gates are shortcuts to selected
noun senses. The five atrium decks are local elevations, independent of atlas depth. The movement
and rendering code share the radial layout in `walk/atrium.js`.

### Two towers · Abstraction and Mind

[Start on the high bridge](https://n4.elfenbenstornet.se/babel/walk/?atrium=bridge)
facing Mind. The bridge leaves the north side of Abstraction’s Skywalk
at 24 metres. Cross to the copper dome and follow the red runner into
Mind’s library. The three glowing arches open the WordNet rooms for
Memory, Mind and Dream. Stay in the library to continue the circuit.

Walk back towards the bridge. The lift is on your left as you leave
Mind. Step onto the turquoise circle and wait for the chime. Turn around,
exit at −6 metres and follow the signs to Abstraction. The other lift
takes you back to the Skywalk. Both lifts are on the east side of the
path. They come to your level as you approach. Both routes work in reverse.

The bridge, library, lifts and underground passage share one coordinate
system with the atrium. They are public spaces independent of the noun
hierarchy. Only the glowing arches start a new WordNet walk.

### Natural History · the canopy bridge

[Start on the canopy bridge](https://n4.elfenbenstornet.se/babel/walk/?atrium=canopy)
or enter Mind from Abstraction and turn right just inside the reading room.
Follow the mint dots from the red carpet, turn left and climb the 42 steps.
The timber suspension bridge crosses at 32 metres, eight metres above the
first bridge.

Under the glass dome, walk around the pool beneath the kapok tree to find
WordNet entrances for Tree, Bird, Orchid, Fern and Butterfly. Retrace the
bridge and descend the stairs to return to Mind.

### Geography · the river ferry

[Start at the landing](https://n4.elfenbenstornet.se/babel/walk/?atrium=river)
between Fern and Butterfly in Natural History. Walk to the centre of the boat.
The crossing takes 16 seconds. Look around freely as the boat follows the bend.
Walk ashore at Geography and circle the mountain relief to reach Island, River,
Mountain, Desert and Volcano. Step back onto the boat to return.

### Technology · Mountain Express

[Start at Geography station](https://n4.elfenbenstornet.se/babel/walk/?atrium=train)
between Island and River. Walk to the centre of the carriage. The train
closes its doors, crosses the mountain and opens them again in 14 seconds.
Continue straight onto the platform. Circle the rotating generator to find
Tool, Engine, Locomotive, Machine and Computer. Board again to return to
Geography, where the ferry waits for the trip back to Natural History.

### Proposal for eight interconnected towers

Eight Gates is a trial of the destinations. Abstraction, Mind, Natural History, Geography and Technology are
connected. The other three towers are proposals. A domain can have several entrances.
For instance, a violin belongs in a workshop as an artefact and in a
concert hall as an instrument. Both doors should reach the same noun
sense. A visitor returning through a door should recognise the way back.

| Domain | Architectural idea | Link to try |
| --- | --- | --- |
| Natural History | Sunlit conservatory with a canopy walk | A river crossing to Geography |
| Civilisation | Civic square with colonnades | A procession route to Events |
| Technology | Steel engine hall with a rotating generator | An instrument makers’ bridge to Arts |
| Geography | Terraces cut into a relief map | A rail tunnel to Technology |
| Arts | Rehearsal rooms around a theatre | A backstage passage to Events |
| Abstraction | The current starry atrium and suspended stairs | A high loggia to Mind |
| Mind | Quiet reading rooms around pools of light | A memory gallery to Civilisation |
| Events | A station concourse with changing timetables | A migration route to Natural History |

Try crossing above ground and returning below without opening the map.
This tests whether the different architecture helps people navigate
before building three more towers.

Keep the atlas for the hierarchy. The district map can show the towers,
bridge heights and tunnel entrances. Label crossings with the relationship
they express so a thematic connection is distinguishable from a WordNet
parent or child. In a later multiplayer trial, a Trinity actor could
manage a shared lift serving the bridge and tunnel. Two people calling
it from different floors would provide a concrete test of coordination.

## Rebuild and test

Use the [same WordNet release as Prototype A](BABEL_A.md) with wn_s.pl,
wn_g.pl, wn_hyp.pl and wn_ins.pl together in one directory.

```sh
python3 tools/babel_atlas.py /path/to/wordnet/prolog
python3 -m http.server 8894 --bind 127.0.0.1 --directory web
```

The stable room ID is the synset number. Each tower.json floor stores width,
height and a list of rooms. Room fields are ID, spellings, ordered parent IDs,
x, y, width and height. Definition files use the same order within each floor.
Keep data/LICENSE.txt with the data. The atlas uses Babel's existing fonts.

With Playwright and Chrome installed, run the browser checks in another shell.

```sh
node tests/babel_atlas.cjs http://127.0.0.1:8894/babel/atlas/
```

Test all room entrances from the checkout with Node 22. The browser test
also needs playwright-core, Chrome and iwer for Quest emulation.

```sh
node tests/babel_walk_layout.mjs
node tests/babel_routes.mjs
node tests/babel_atrium.mjs
node tests/babel_district.mjs
node tests/babel_recline.cjs http://127.0.0.1:8894/babel/walk/
node tests/babel_atrium.cjs http://127.0.0.1:8894/babel/walk/
node tests/babel_routes.cjs http://127.0.0.1:8894/babel/walk/
node tests/babel_walk.cjs http://127.0.0.1:8894/babel/walk/
```
