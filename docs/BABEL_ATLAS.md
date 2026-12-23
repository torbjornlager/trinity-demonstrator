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

The plan assigns addresses and links. Stair symbols identify primary parents.
Shaft alignment between floors, navigation meshes and walkable transitions
are future 3D work. The atlas has no account, live multiplayer or VR session.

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
