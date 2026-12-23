# Prototype B · WordNet exploration

[Explore](https://n4.elfenbenstornet.se/babel/gallery/) starts at Puppy. The [guided tour](https://n4.elfenbenstornet.se/babel/gallery/?tour) keeps the fixed route, musical room, brass lift and riddle. The two modes share the renderer, locomotion, sound and controller code.

## How to explore

- Walk to the door at the end of a flight or select its sign. Broader concepts are upstairs, more specific concepts downstairs. A level passage leads to another noun sense of a word in the room. More than one parent is possible.
- Try Puppy → Dog → Canine. Return to Dog and try Domestic animal. The entrance you came through stays available while you page through the other exits.
- Select **Next doors** to change the set of physical exits. In large rooms the side walls also have controls to skip ten pages. On desktop and iPad, the room name opens a searchable exit directory. Turn around for **Retrace step** and **Home**. The left wall has a definition.
- Bookmark the address to return to a particular synset. The route back is held in the tab's memory and starts over on refresh.

## Door transitions

Walking to a door or selecting its sign starts a 1.68 second inward swing with a latch and hinge sound. The opening and closing sounds use Web Audio HRTF positioning relative to the camera. The closing creak comes from the hinge and the final thump and latch click from the handle side. Reversing the door interrupts the creak without a latch sound. The main sound toggle mutes these effects. The destination is built first and placed at the actual end of the landing. The door opens once the room is ready. Walk through to enter, or tap the open door a second time on a screen to walk automatically. Only crossing the threshold updates the map, URL and voice. After entry the previous room stays visible for seven seconds, then the door closes over 2.5 seconds. The countdown pauses while the map or a dialog is open, and resets if you stand in the swing path. Approach again to reopen the door. Selecting another exit replaces the previous connection. Failed requests leave the visit history unchanged and allow a retry. Directory travel skips the swing.

### Elevator

Select Elevator on the right or use Call elevator in Help. The car replaces the front staircase. Walk in or tap the overhead Elevator sign on a screen. Press with either tracked index finger and pull back to release. Aim and pinch, controller triggers and screen taps also work. All 19 depths are listed. The boarding ancestry takes priority, with Puppy through depth 9 and the Guernsey branch through depth 18 filling gaps. Consecutive stops can cross branches. Depth 0 is Entity. The car remembers the route so you can return or stop partway. From Puppy at depth 9 the ride takes nine seconds, plus time for the doors. Walk out or select Exit to room.

The mirror uses a dummy head that follows the viewer’s position and orientation. The mirror shows only the dummy. Tracked hands still operate the panel. A quiet electric piano plays in the cabin with sound enabled. The sound toggle controls the motor, doors and arrival bell.

Run `node tests/babel_lift.cjs https://n4.elfenbenstornet.se/babel/gallery/` with Playwright available to check boarding, head movement, timing, return and exit.

## Hands in VR

Enter VR with hand tracking active. The gold dot follows your gaze. Controller rays are hidden while hands are active. Pinch thumb and middle finger for a moment on the left hand to turn 30° left or on the right hand to turn 30° right. Keep your index finger clear. Release and repeat for another turn. You can turn while walking. Look at the floor and pinch thumb and index finger once to start walking. Release and pinch again with either hand to stop, even when looking at a door. While stopped, aim the gold dot at a door, sign or map control and pinch once to select. Walking stops if both hands lose tracking. Open your hand before pinching again. Room pronunciation is scheduled one second after entry.

## Map and speech

Use M or the map icon on a screen. In VR press B or Y to open or close the map. Select controls with the trigger or aim the gold dot and press A or X. Walking pauses while the map is open. The red dot shows your position and the red pointer shows your heading. The plan follows the current door page. Zoom out to preview up to three connections away, omitting overlapping rooms. Tap to centre a location, drag to pan, or use Find me. Under Hierarchy & journey the left column shows one shortest path from Entity. The right column records actual visits in this tab, including backtracking. Home and reload clear the history.

Room width varies from 7.1 to 11 metres with depth and exit count. The nearest themed ancestor on the map determines the architecture, including the room itself. Animal rooms use woodland details. Music genres, compositions, instruments and musicians share concert hall details. Both use timber floors even in large rooms. Branch roots are WordNet 3.0 noun IDs in hall.js. Stairs keep their dimensions. The first interaction enables pronunciation. Choose voice in Settings (sliders button or Settings plaque) previews the current word and saves the selection in this browser. Automatic prefers a local English voice. Five built-in voices are available even without installed voices. More lists local English voices when available. Settings lets you turn automatic speech off or repeat the word. Repeating enables speech again. The main sound control mutes everything. Browsers without a working local English voice use WAV audio from eSpeak NG at `/babel/api/voice/<id>`.

## Data and deployment

The [room service](../prolog/babel/rooms.pl) loads the WordNet 3.0 sense, gloss, hypernym and instance relations. See [the data source and release checksum](BABEL_A.md). The noun graph includes instance links such as named locations. The service returns one JSON room per request at `/babel/api/room/<id>`. The client caches up to 80 responses and constructs a chamber and up to four adjacent passages on demand. Crossing the threshold replaces the local scene. This is a solo experience. The service has no player state.

Build [the Docker image](../Deployment/Dockerfile.babel) with a context containing `rooms.pl` and `data/wn_{s,g,hyp,ins}.pl`. The local base tag `trinity-babel-runtime:local` points to the SWI runtime image used by N4. The running service `trinity-babel-voices` uses the image `trinity-babel-rooms:voices`, the private `deployment_wp_net` network, port 8080 with no published port, read-only filesystem, tmpfs at /tmp, a 512 MiB memory limit, one CPU and restart policy unless-stopped. [N4's Caddy route](../Deployment/babel.caddy) proxies room and voice requests to this service. The browser assets remain in the edge volume. The predecessor directory is `/srv/trinity/babel-v1/before-atlas`. The deployment record and previous configuration are under the ignored `.trinity/babel-map/`. Revert the gallery before removing the API.

Run the browser checks with the dependencies described in BABEL_A.md.

```sh
export NODE_PATH="$PWD/.trinity/babel-dev/node_modules"
node tests/babel_doors.cjs
node tests/babel_hands.cjs # Requires iwer 2.9.2
node tests/babel_explore.cjs https://n4.elfenbenstornet.se/babel/gallery/
node tests/babel_gallery.cjs 'https://n4.elfenbenstornet.se/babel/gallery/?tour'
```

## Petting the dog

In the Dog room, approach the pedestal in VR. Reach toward the crown with either controller. A gold marker 21 cm along the pointing direction turns green on contact. Stroke across the head about 8 cm without pressing a button. The dog closes his eyes, tilts his head and wags faster. Supported controllers give a short pulse. With bare hands, stroke the crown with either index finger without pinching. The tracked hand turns green during contact.

The dog barks halfway through opening a door into Dog. Direct links and directory travel skip the greeting. A stroke triggers a short pant with a 2.3 second cooldown shared between both hands. The sounds follow the muzzle in 3D and use the main sound toggle independently of spoken word preferences. See [recording credits](../web/babel/gallery/dog-audio.txt).


### Stone passages and escalator

From Puppy, turn right to walk through the 12 metre vaulted passage to another meaning of Puppy. Look through a nearby arch to see the adjoining chamber from your viewpoint. Walk through any of the twelve illuminated arches, or tap its opening from the corridor, to visit the exact WordNet sense on the sign. Look back through Stone arcade to see the same bay and its opposite inscriptions. Walk through to return. This view stops at the opposite arches to avoid rendering another set of previews. In Entity, the framed painting above the map plaque uses the supplied image at its original proportions. Signs follow the ancestry and repeat on short branches. The end door still leads to the other meaning. Other same-word passages use the same architecture.

From Puppy, turn left and take the right lane to Domestic animal, two floors up via Dog. Walk onto the moving treads and release the controls. Both lanes run continuously in opposite directions at 0.72 metres per second horizontally. At the top, walk three metres straight into the adjoining room or turn around and take the other lane back. The right lane as seen from Domestic animal goes down. Pup remains accessible by stairs behind the starting position. The main sound toggle controls both the spatial roller sound and cabin music.

### Walking view

Open Settings and cycle PC view through None, Upper body, Full body and Hybrid. Hybrid is an experimental full-body VR mode. Look freely to aim without steering. Pinch the floor with thumb and index finger on the right hand to walk forward or the left to reverse. Use the middle-finger turns or right stick to change heading. The left stick moves relative to that heading. On flat screens Hybrid uses the Full body camera. Select Full body to return to gaze steering in VR. The choice is stored per browser and starts at None. The visitor remains visible when you stop. The feet come to rest when standing or riding the escalator. The avatar is hidden while using the map or elevator.


The arcade renders up to three nearby chamber previews at once and retains at most six. Each uses the room generator, smaller sign textures and a per-eye shader that clips the room to the arched opening. Side passages inside the preview are simplified to avoid rendering another set of rooms. Crossing the threshold activates the full room, navigation, map history and audio. Run `node tests/babel_arch.cjs` with Playwright available to check all twelve starting arches and their return paths.


In Full body view on a screen, the camera follows the player and adjusts for walls. In VR the figure walks ahead of the tracked eye. Stairs use the visible tread dimensions to place the boots and bend the knees while leaving the eye on a smooth path. A soft projected shadow is split across the tread surfaces. Run `node tests/babel_footing.cjs` with Playwright available and a local gallery at port 18871, or pass the deployed gallery URL as its argument.

### Door and elevator gestures

Choose Upper body or Full body under PC view. When opening a hinged door the visitor bends his elbow, grips the brass lever and turns it before the leaf swings. Selecting an elevator floor or Exit points his right index finger at the panel. On screens a brief over-the-shoulder view frames the action. XR keeps the headset viewpoint, and direct tracked fingertip presses bypass the animation. None keeps first-person timing.

Run `node tests/babel_interactions.cjs https://n4.elfenbenstornet.se/babel/gallery/` with playwright-core available to check lever travel, fingertip contact and arrival in Dog.

### Multiplayer presence

Open /babel/gallery/ to start a private multiplayer group by default. Copy the invite to another device. Existing ?together links still work. The random fragment identifies the group. Anyone with the full link may occupy one of four seats. The same link creates a fresh group after everyone leaves. Use Help to leave the group, or open ?solo to run the original local simulation without the actor. The guided tour stays separate.

The named Web Prolog actor babel_registry owns the invitation list. It serializes joins, monitors each PC and group, and releases seats on down messages. The last departure stops the group. Gameplay and audio go directly between PCs and their group. Run node tests/babel_registry.cjs on an isolated local instance on port 18879 to exercise concurrent joins and fill all 24 group slots.

The dedicated /babel/api/together WebSocket upgrades through Caddy. Each socket handler passes its self/1 identity to a new Web Prolog PC actor. Both use ! and receive for messages. The handler acknowledges consumed voice packets so the PC can limit outstanding audio to 18 packets. The welcome frame identifies the actor and seat. The browser sends changed character fields in update and one-shot actions in command. The PC validates and merges these fields, publishes its pose to the invite's shared actor and forwards snapshots and voice to its socket. Disconnecting releases the seat and discards the PC. Reconnecting starts with a full update. Run node tests/babel_pc.cjs to check isolation and reconnects. No browser code or Prolog goals run on this endpoint. Room ID, position, facing, pitch and wave are transient. Clients interpolate other visitors locally. When a visitor opens a level corridor door, peers in the same room stage the connecting room and swing the matching door by target synset. Their cameras and controls remain independent. One adjoining room is rendered at a time. Door closing after crossing remains local.

Each invitation has a linked, monitored Web Prolog dog actor. Its BDI loop in [dog.pl](../prolog/babel/dog.pl) revises beliefs on movement, petting, departures and clock events. It considers obedience, companionship, rest, curiosity and play in priority order, then executes the selected intention. A committed run keeps its waiting point until the leader passes or retreats. On clear level ground the dog starts sniffing after four seconds without significant leader movement and rests after 24. He investigates wall panels and pillar bases. After sniffing a reachable corner on his third stop, he turns, raises one hind leg and marks the pillar before resuming his search. A wet spot spreads at the pillar and fades over 15 seconds. The group retains its room, position and expiry independently of the dog, so players entering the room see the remaining fade. The actor sends the shared marking phase in the twelfth companion field every 200 ms. The actor uses the room radius supplied by the leader to choose each destination once, avoiding the leader and pedestal, and publishes intermediate positions every 200 ms. These are absolute deadlines using receive/2. The browser animates the sniff or sit when the actor publishes "sniff" or "rest" in the ninth companion field. At each stop two optional fields give the direction to face. During the search a mono sniff loop follows the dog’s muzzle through the same spatial audio system as the bark. Unlike an explicit stay, a rest retains the leader and ends after 18 cm of movement. BDI_TEST=1 node tests/babel_pc.cjs tests the clock with a silent leader.

 The dog starts in Dog (102084071). Tap him or stroke his head to have him follow you. Repeat to have him sit and stay, even if you leave the room. Pet him once more to resume. A different player can take the lead by petting him. Seat -1 in the companion snapshot means he is waiting without a leader. He returns home if his leader disconnects while he is following. Run tests/babel_touch_dog.cjs to exercise all three taps in both modes. His actor keeps a 1.8 m trail. After the first 8 m of walking, then about every 18 m, he looks for a clear approach to the centre of a room outside Dog. He trots ahead, waits off to the right and follows again once the leader passes or moves away. The optional final three numbers in the companion snapshot indicate a run ahead and its X/Z heading. This automatic pause is distinct from sitting on command. The actor tracks the route and publishes the leader, room, position, cabin state and attention point in the group snapshot. Browsers animate the walk locally and sample the stairs under each paw. Solo play keeps the trail in the browser. Run tests/babel_dog.cjs with playwright-core and iwer to check a shared stroke, climb, room change and return home. A Quest hand or controller stroke sends a single ["pet",side] command through the PC. The actor checks proximity and chooses the tilt direction, attention point and pant recording. It limits animation events to one per 180 ms and sounds to one per 2.3 seconds. Each PC includes the pending reaction in its next snapshot. The browser renders the head tilt, eye closure and wag and plays audio relative to the dog's muzzle. Haptics remain local. Sound effects work independently of the microphone. Reload all devices after upgrading the client.

Run DOG_TEST=1 node tests/babel_pc.cjs for room, cabin, invite and audio cooldown checks. Run node tests/babel_dog.cjs with playwright-core and iwer to simulate a tracked hand and verify the shared reaction in a second browser. Set PREVIEW=1 to use local gallery modules and a test WebSocket on port 18879.

Each group starts and monitors one linked Web Prolog elevator actor. The group forwards board, leave, press and ready events in order. A report request lets the elevator return the current trip alongside the passenger’s peer snapshot directly to the PC actor. Room movement and speech bypass the elevator. The group restores cabin occupancy if the elevator exits unexpectedly. A replacement starts idle, so riders must select a floor again. Stopping the group also stops its elevator.

Calling the elevator brings it to peers standing inside the same room. Board before selecting a destination. The actor accepts one trip per group at a time and snapshots only boarded seats. The first selection determines the destination synset. Each rider prepares that landing and acknowledges its trip ID. The actor releases the car after all remaining riders acknowledge, or cancels preparation after 14 seconds. A rider leaving before departure stops participating. Clients run the trip animation locally after release. Travel history and other props remain local. Arriving by different paths can orient exits differently. Trips are transient.

Build Deployment/Dockerfile.babel-together with a context containing prolog/babel/together.pl, prolog/babel/registry.pl, prolog/babel/elevator.pl, prolog/babel/dog.pl, prolog/babel/pc.pl and the native dependency's prolog/web_prolog/actors.pl. Run as trinity-babel-together-v18 on deployment_wp_net with no published ports. Deployment/babel.caddy routes the upgrade. The service accepts the n4 browser origin, up to 24 groups and four sockets per group. Run node tests/babel_together.cjs with playwright-core available for a two-context walk, wave, room change and disconnect test.

Run `node tests/babel_elevator.cjs` against a local server on port 18879 or supply a WebSocket origin as the first argument. It checks competing destinations, isolation, acknowledgement, disconnects, seat reuse, timeout and retry. Run `node tests/babel_shared.cjs` to check door motion, shared boarding, in-car visibility and arrival from two browser contexts.

### Spatial conversation

Click Enable mic in the multiplayer bar or in Settings. On Quest, granting microphone access before entering VR avoids needing the browser permission prompt in the headset. Mute mic releases the stream. Turning off game sound also releases it. Listening only requires sound and a user gesture. Anyone with the invite can join and hear speech in the same room. Use headphones when testing with two devices nearby.

The microphone worklet averages input into 40 ms packets of mono 16 kHz signed 16-bit PCM. The existing TLS WebSocket carries the packets to the group actor. This is server-relayed audio, without end-to-end encryption or recording by Babel. The actor routes audio only to listening peers in the same synset and separates moving elevators from stationary spaces. The receiver uses a short playback buffer and a head-relative HRTF panner per visitor. Overloaded clients discard stale packets. There is no separate voice server. Old clients omit the optional voice mode and receive no audio.

Run `node tests/babel_chat.cjs` with playwright-core to test using Chrome simulated audio input. The test opens a fresh invite and checks two-way sound, head rotation, movement, the map control, mute and permission denial.

### Conversation animation

Remote mouths use the amplitude of each 40 ms packet at its scheduled playback time. The mirror uses the local microphone level. A noise gate suppresses faint sounds. The animation approximates jaw movement and does not infer phonemes. The listener holds a glance across short pauses, with a limited neck rotation and an eased return to neutral. Camera, headset tracking and transmitted player orientation stay independent. No extra network data is sent.

Run `node tests/babel_faces.cjs` with playwright-core for a three-browser check with synthetic microphone input, including speaker changes, silence, mute and the elevator mirror.
