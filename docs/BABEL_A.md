# Babel A · First public playtest

[Play on N4](https://n4.elfenbenstornet.se/babel) · [Plan](BABEL_PLAN.md) · [Source](../web/babel/) · [Attribution](../web/babel/credits.txt)

This is the single-player riddle. The seven rooms and the lift are rendered locally. The small graph is generated offline by SWI-Prolog. No credentials, actor session or server-side game state are involved. A reload starts over.

- Drag to look. Click or tap a door, lift button or nameplate. Click or tap the floor to walk. On a keyboard use WASD, arrows, H for help and G for the room guide. The room name also opens the guide. Sound starts off.
- In Meta Quest Browser, open the URL directly and choose **Enter VR**. Point with either controller and pull the trigger, or aim the gold dot with your head and press A or X. Try teleporting with the thumbstick. The clue stands to the left. Turn around for the restart sign.
- For a playtest, record where the player first hesitates, whether they can find the return door and whether they recognize the connection between the two meanings. Check lettering from a seated position, orientation after changing rooms and comfort in the headset. Try rotating the iPad and resuming after backgrounding.

## Reproduce the data

Use [Princeton WordNet 3.0 Prolog](https://wordnetcode.princeton.edu/3.0/WNprolog-3.0.tar.gz), SHA-256 `54f2f03e5bdf8255529c3221ac94cfb5c2a5dc5f8693948b355dde054729b68f`. The output contains only selected noun senses, their glosses and verified edges. The WordNet notice comes from the [3.0 distribution](https://wordnetcode.princeton.edu/3.0/WordNet-3.0.tar.gz).

```sh
swipl -q -s tools/babel_rooms.pl -- /path/to/prolog | cmp - web/babel/rooms.json
```

## Run and check

From the repository root, serve `web` locally and open the trailing-slash URL. Use a separate terminal for the tests. The browser checks use Chrome, Playwright Core 1.66.1, its WebKit build and IWER 2.9.2 for controller emulation.

```sh
python3 -m http.server 18871 --bind 127.0.0.1 --directory web
```

```sh
export NODE_PATH="$PWD/.trinity/babel-dev/node_modules"
node tests/babel.cjs http://127.0.0.1:18871/babel/
node tests/babel_xr.cjs http://127.0.0.1:18871/babel/
```

Browser dependencies are self-hosted. Babylon.js 9.40.0 is the UMD build from npm. Cormorant Garamond 5.3.1 and Source Sans 3 5.3.2 are Fontsource Latin 600 normal WOFF2 files.

## Publication

N4 serves the exact entry path and its children with [this Caddy block](../Deployment/babel.caddy), inserted in N4 immediately before Studio. The release tree is `/srv/trinity/babel-v1/babel` inside the edge assets volume. It contains only the contents of `web/babel/`. The N4 node image and other hosts did not change. Check the live configuration before any update. For a new release, use a fresh directory, validate the route and gracefully reload Caddy.

The predecessor and installed configuration SHA-256 prefixes are `71a5ccade44c` and `e1dd5601bbf8`. The private release record is under `.trinity/babel-v1/`. The edge container also has `/etc/caddy/before-babel-v1`. To roll back, remove only the Babel block from the current configuration, validate and gracefully reload. Restore the complete predecessor only if the active configuration still matches the installed release.

## Artwork

The built-in image generation tool produced [portraits.png](../web/babel/portraits.png) as a single texture atlas. The final prompt was

> Create a single square texture atlas of four original richly luminous oil paintings for use as in-world artworks in an old magical library exploration game. Exact regular 2 by 2 square grid of four perfectly square paintings, flush edge to edge, no border at all, no margins or text. All four separate compositions have the subject in the center. 19th-century painterly realism, thick visible strokes of oil paint, dramatic chiaroscuro, high contrast, warm autumn highlights and deep atmospheric forest teal shadows. TOP LEFT a very charming little golden retriever puppy with floppy ears, golden honey fur, sitting looking out at us, with a red collar and brass tag, lit from above and side against a dark teal landscape. Its head fills most of the picture. TOP RIGHT a majestic russet hound looking to the left in profile with long soft hanging ears and a white chest and leather collar, golden sunset sky over hazy mountains behind it. BOTTOM LEFT a smiling adult Welsh corgi with tall pointed ears and a white blaze, sitting among meadow wildflowers. BOTTOM RIGHT a grey wolf with light piercing eyes against a dark evergreen forest with distant snowy peaks at twilight. No lettering, no frames, no dividers, no other elements.

## Release checks

The live HTTPS entry and all published files matched the workspace. The N4 demonstrator and Studio response hashes stayed unchanged and node_info returned 200. The browser tests covered the riddle, wrong turns, restart and portrait rotation. IWER completed the journey with controller triggers. A separate exit test found that an XR runtime could reattach the canvas on top of the controls. Explicit stacking fixed it and the test now includes re-entry. Physical iPad and Quest 3 trials remain open.
