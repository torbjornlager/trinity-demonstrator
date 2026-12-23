import { visitor } from './visitor.js';
import { archViews } from './windows.js';
import { ambience } from './transit.js';
import { createLift } from './lift.js';
import { dogVoice } from './dogVoice.js';
import { spatialDoors, swing } from './door.js';
import { trackedHand } from './hands.js';
import { stand, dogRoom, wetSpot } from './dog.js';
import {
  flight,
  fetchRoom,
  layout,
  archAt,
  arcadeEdge,
  passageLength,
  direction,
  elevation,
  puppy,
  entity,
} from './explore.js';
import { createAtlas } from './atlas.js';
import { narrator } from './voice.js';
const live = !new URLSearchParams(location.search).has('tour');
import { gallery, floorHeight, route } from './hall.js';
const $ = (id) => document.getElementById(id);
const canvas = $('world'),
  panel = $('panel');
const clue = 'Find the dog that holds logs by the fire.';
const touch = matchMedia('(pointer:coarse)').matches;
const B = window.BABYLON;

async function start() {
  const art = new Image();
  art.src = '/babel/portraits.png';
  const [rooms] = await Promise.all([
    live ? null : fetch('/babel/gallery/rooms.json').then((r) => r.json()),
    art.decode().catch(() => {}),
    document.fonts.load('36px Babel'),
    document.fonts.load('16px Source'),
  ]);
  let trail = [],
    view;
  if (live) {
    const requested = Number(new URLSearchParams(location.search).get('room')) || puppy;
    try {
      view = layout(await fetchRoom(requested), trail);
    } catch {
      $('loading').innerHTML =
        '<span>Could not load this room.</span><a href="/babel/gallery/">Try Puppy</a><a href="?tour">Guided tour</a>';
      return;
    }
  }
  let lift = null,
    liftRoute = null,
    boarded = false,
    loadingLift = false;
  const atFloor = (p) =>
    lift && p.z >= lift.z - 1.2 ? 0 : live ? elevation(view, p.x, p.z) : floorHeight(p.z);
  const engine = new B.Engine(canvas, true, { stencil: true });
  const scene = new B.Scene(engine);
  scene.clearColor = new B.Color4(0.075, 0.052, 0.045, 1);
  const camera = new B.FreeCamera('Visitor', new B.Vector3(0, 1.59, -1.68), scene);
  camera.minZ = 0.03;
  camera.maxZ = 40;
  const light = new B.HemisphericLight('Room', B.Vector3.Up(), scene);
  light.groundColor = B.Color3.White();
  light.specular = B.Color3.Black();
  const shared = new Map();
  const makeHall = (preview = false) =>
    gallery(
      scene,
      art,
      (key) => {
        // Pointer taps are a fallback for inputs without a gamepad.
        if (immersive && !xr.input.controllers.some((c) => c.inputSource.gamepad || c.inputSource.hand))
          choose(key);
      },
      shared,
      preview,
    );
  let hall = makeHall();
  const updateViews = archViews(scene, makeHall);
  let here = 'puppy',
    rubbing = false,
    won = false,
    busy = false,
    xr,
    immersive = false;
  let audio,
    sound = true,
    drag,
    autoWalk = false,
    destination;
  const keys = new Set();
  let voiceEnabled = true;
  const visits = live ? [{ name: view.room.name, tag: 'Start' }] : [];
  const voice = narrator(() => (sound ? audio : null));
  const avatar = live && visitor(scene);
  const atlas =
    live &&
    createAtlas(
      scene,
      () => {
        voiceEnabled = !voiceEnabled;
        if (!voiceEnabled) voice.stop();
      },
      () => {
        voiceEnabled = true;
        voice.speak(view.room);
      },
      () => voiceEnabled,
      voice,
      () => sound,
      avatar,
      () => party?.chat,
    );
  function toggleMap(settings = false) {
    if (!live || busy || panel.open || loadingLift || (lift && !lift.idle)) return;
    keys.clear();
    autoWalk = false;
    destination = drag = null;
    lastPosition = null;
    atlas.toggle(view, trail, visits, immersive, settings);
  }
  $('map').hidden = !live;
  $('map').onclick = () => toggleMap();
  if (live) {
    const gear = document.createElement('button');
    gear.id = 'settings';
    gear.className = 'round';
    gear.title = 'Settings';
    gear.setAttribute('aria-label', 'Settings');
    gear.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/></svg>';
    gear.onclick = () => toggleMap(true);
    $('map').after(gear);
  }
  const resetView = () => {
    destination = null;
    keys.clear();
    autoWalk = false;
    camera.position.set(0, 1.59, -1.68);
    camera.rotation.set(-0.055, 0, 0);
    if (immersive) {
      const eye = xr.baseExperience.camera;
      eye.position.x = 0;
      eye.position.z = -1.68;
      eye.setTarget(new B.Vector3(0, eye.position.y, 3.6));
      if (live) avatar.resetHeading(0);
    }
  };
  function resize() {
    engine.setHardwareScalingLevel(1 / Math.min(1.7, devicePixelRatio));
    engine.resize();
    camera.fov = Math.min(1.42, Math.max(1.03, 2 * Math.atan((0.8 * innerHeight) / innerWidth)));
  }
  window.addEventListener('resize', () => {
    if (!immersive) resize();
  });
  resize();
  resetView();
  const together = live && !new URLSearchParams(location.search).has('solo');
  const party = together
    ? (await import('./together.js')).join(
        scene,
        camera,
        () => (sound ? audio : null),
        () => {
          enableAudio();
          return sound ? audio : null;
        },
      )
    : null;
  if (party)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !immersive) party.chat.stop();
    });
  function roomURL(id) {
    history.replaceState(null, '', '?room=' + id + (together ? location.hash : '&solo'));
  }
  function note(notes) {
    if (!sound || !audio) return;
    audio.resume();
    notes.forEach((f, i) => {
      const o = audio.createOscillator(),
        gain = audio.createGain(),
        t = audio.currentTime + i * 0.14;
      o.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.11, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
      o.connect(gain);
      gain.connect(audio.destination);
      o.start(t);
      o.stop(t + 1.4);
    });
  }
  // Audio contexts must start during a user gesture, including Enter VR.
  const dogAudio = dogVoice(scene, () => (sound ? audio : null));
  let soloDog, entry, crossing;
  function greetDog(pet) {
    if (!soloDog && !party?.companion.length) dogAudio.greet(pet);
  }
  function petDog(side) {
    if (!party?.pet(side)) {
      dogAudio.happy(hall.pet);
      if (party) return;
      if (!soloDog) {
        soloDog = { room: dogRoom, remaining: 8, path: [{ x: stand.x + 1.12, z: stand.z - 0.44 }] };
      } else if (soloDog.stay) {
        soloDog.stay = null;
        soloDog.remaining = 8;
      } else {
        const last = soloDog.path.at(-1);
        soloDog.ahead = null;
        soloDog.path = [last];
        soloDog.stay = [
          -1,
          soloDog.room,
          last.x,
          atFloor(last),
          last.z,
          0,
          camera.position.x,
          camera.position.z,
        ];
      }
    }
  }

  // Solo play keeps a short trail locally. In a group the dog actor supplies
  // a common target, including for visitors who arrive after a stroke.
  function dogTarget(p, car) {
    if (party) return party.companion;
    if (!soloDog) return [];
    if (soloDog.stay) return soloDog.stay;
    const room = view.room.synset_id;
    const path = soloDog.path;
    if (soloDog.room !== room || car >= 2) {
      soloDog.room = room;
      soloDog.ahead = null;
      path.length = 0;
      path.push(entry ?? { x: p.x * 0.85, z: p.z - 0.65 });
    }
    const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    // Match the dog actor's run and wait rules for offline exploration.
    const lastPoint = path[0];
    if (soloDog.ahead) {
      const { u, v } = soloDog.ahead;
      if (!lift && (p.x - lastPoint.x) * u + (p.z - lastPoint.z) * v < 0.55 && distance(p, lastPoint) < 4.3)
        return [0, room, lastPoint.x, 0, lastPoint.z, car, p.x, p.z, 1, u, v];
      soloDog.ahead = null;
      path.unshift({ x: p.x, z: p.z });
      return [0, room, lastPoint.x, 0, lastPoint.z, car, p.x, p.z];
    }
    const step = distance(p, lastPoint);
    if (step >= 0.045) {
      if (car < 2) soloDog.remaining -= Math.min(step, 0.6);
      const r = Math.hypot(p.x, p.z);
      if (
        !lift &&
        room !== dogRoom &&
        soloDog.remaining <= 0 &&
        step < 0.7 &&
        r >= 2.3 &&
        r <= 3.2 &&
        Math.abs(atFloor(p)) < 0.05
      ) {
        const u = (p.x - lastPoint.x) / step,
          v = (p.z - lastPoint.z) / step;
        const x = p.x + 3 * u + 1.25 * v,
          z = p.z + 3 * v - 1.25 * u;
        if (p.x * u + p.z * v < -0.94 * r && Math.hypot(x, z) < 2.3) {
          soloDog.ahead = { u, v };
          soloDog.remaining = 18;
          soloDog.path = [{ x, z }];
          return [0, room, x, 0, z, car, p.x, p.z, 1, u, v];
        }
      }
      path.unshift({ x: p.x, z: p.z });
    }
    let left = 1.8;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      const length = distance(a, b);
      left -= length;
      if (left <= 0) {
        const k = 1 + left / length;
        path[i] = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
        path.length = i + 1;
        break;
      }
    }
    const last = path.at(-1);
    return [0, room, last.x, atFloor(last), last.z, car, p.x, p.z];
  }
  let puddle;
  function updateDog(p) {
    if (party?.puddle && !puddle) puddle = wetSpot(scene);
    puddle?.(party?.puddle, view.room.synset_id, doorway);
    const car = lift?.travelling ? 3 : lift && p.z >= lift.z + 0.55 ? 2 : 0;
    let target = dogTarget(p, car);
    // Carry the dog across the docking frame even before the next snapshot.
    if (
      car >= 2 &&
      (party?.followed || (party?.riding && party.trip[4].includes(target[0]) && target[5] >= 2))
    ) {
      target = [target[0], view.room.synset_id, target[2], 0, target[4], car, target[6], target[7]];
    }
    // Keep walking across the threshold while the actor catches up.
    if (party?.followed && target[1] !== view.room.synset_id) {
      if (entry) crossing = [target[0], view.room.synset_id, entry.x, entry.y, entry.z, car, p.x, p.z];
      if (crossing) target = crossing;
    } else crossing = null;
    const home = view.room.synset_id === dogRoom;
    const present = target.length && target[1] === view.room.synset_id && (car === 3) === (target[5] === 3);
    if (present) {
      // Stand beside the passengers, clear of the door and their reflections.
      if (lift && target[5] >= 2) {
        target = target.slice();
        target[2] = -1.08;
        target[4] = lift.z + 1.55;
      }
      hall.makePet().follow(target, atFloor, entry);
      entry = null;
    } else if (!target.length && home) {
      hall.pet?.follow(null, atFloor);
      entry = null;
    } else hall.pet?.show(false);
    if (doorway) {
      const { room, nextView, offset } = doorway;
      const adjacent = nextView.room.synset_id;
      if (!present && target[1] === adjacent && target[5] !== 3 && doorway.progress !== 0) {
        // The connected room shares our scene but uses its own floor coordinates.
        const local = target.slice();
        local[2] += offset.x;
        local[3] += offset.y;
        local[4] += offset.z;
        local[6] += offset.x;
        local[7] += offset.z;
        const floor = (q) => offset.y + elevation(nextView, q.x - offset.x, q.z - offset.z);
        room.makePet().follow(local, floor);
      } else if (!target.length && adjacent === dogRoom) {
        room.pet?.follow(null, atFloor, null, offset);
      } else room.pet?.show(false);
    }
    lift?.reflectPet(hall.pet);
    const reaction = party?.takeReaction();
    if (reaction && hall.pet?.head.isEnabled() && car < 2) {
      const [side, x, z, clip] = reaction;
      hall.pet.react(side, { x, y: atFloor({ x, z }) + 1.55, z });
      if (clip) dogAudio.happy(hall.pet, clip);
    }
  }
  const doorAudio = spatialDoors(scene, () => (sound ? audio : null));
  let roomTail,
    noise,
    stride = 0,
    left = false,
    lastPosition;
  function enableAudio() {
    if (!sound || !window.AudioContext) return;
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    if (noise) return;
    if (live) dogAudio.load();
    if (live && voiceEnabled) voice.announce(view.room);
    noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.32), audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  for (const event of ['pointerdown', 'keydown', 'click']) window.addEventListener(event, enableAudio, true);
  function stepSound(p) {
    const previous = lastPosition;
    lastPosition = { x: p.x, z: p.z };
    if (!previous || !sound || !noise || audio.state !== 'running') return;
    const distance = Math.hypot(p.x - previous.x, p.z - previous.z);
    if (distance > 0.36) {
      stride = 0;
      return;
    }
    const stairs = Math.abs(atFloor(p) - atFloor(previous)) > 0.001;
    const carpet = !stairs && Math.abs(p.x) < 0.85;
    const full = live && avatar.full;
    const length = full ? avatar.stepLength(view, previous, p.x - previous.x, p.z - previous.z) : 0.77;
    stride += distance / length;
    if (stride < 1) return;
    stride -= 1;
    left = !left;
    const pitch = (left ? 0.975 : 1.025) * (0.96 + Math.random() * 0.08);
    const pan = audio.createStereoPanner();
    pan.pan.value = left ? -0.16 : 0.16;
    pan.connect(audio.destination);
    // Shared short, diffuse reflections. Keep the heel close and the tail quiet.
    if (!roomTail) {
      roomTail = audio.createConvolver();
      const impulse = audio.createBuffer(2, Math.floor(audio.sampleRate * 0.41), audio.sampleRate);
      for (let channel = 0; channel < 2; channel++) {
        const data = impulse.getChannelData(channel);
        for (let i = Math.floor(audio.sampleRate * 0.024); i < data.length; i++)
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audio.sampleRate * 0.076));
      }
      roomTail.buffer = impulse;
      const wet = audio.createGain();
      wet.gain.value = 0.29;
      roomTail.connect(wet);
      wet.connect(audio.destination);
    }
    pan.connect(roomTail);
    // A soft heel strike excites several resonances of the floor. A quieter
    // rolling toe and a brief textured scrape follow at slightly varying times.
    const strength = (carpet ? 0.68 : 1) * (0.86 + 0.24 * Math.random());
    const toe = 0.066 + 0.035 * Math.random();
    function layer(delay, frequency, q, gain, attack, decay) {
      const src = audio.createBufferSource(),
        filter = audio.createBiquadFilter(),
        amp = audio.createGain();
      const t = audio.currentTime + delay;
      src.buffer = noise;
      filter.type = 'bandpass';
      filter.frequency.value = frequency * pitch;
      filter.Q.value = q;
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(strength * gain, t + attack);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      src.connect(filter);
      filter.connect(amp);
      amp.connect(pan);
      src.start(t, Math.random() * 0.06);
      src.stop(t + decay);
    }
    layer(0, 93, 1.3, 1.7, 0.009, 0.21);
    layer(0.002, 185, 1.7, 1.15, 0.006, 0.155);
    layer(0.005, stairs ? 660 : 390, 0.85, 0.37, 0.005, 0.11);
    layer(toe, 152, 1.1, 0.85, 0.013, 0.16);
    layer(toe + 0.012, carpet ? 920 : 1650, 0.7, carpet ? 0.11 : 0.16, 0.025, 0.18);
    if (!carpet) {
      layer(0, stairs ? 1200 : 830, 3, 0.31, 0.005, 0.085);
      layer(0.034, 310, 4, 0.34, 0.016, 0.205);
    }
  }
  let tuneUntil = 0;
  function playJazz() {
    if (!sound || !audio || audio.currentTime < tuneUntil) return;
    tuneUntil = audio.currentTime + 4.4;
    // Original swung piano cadence over a walking bass.
    const beat = 0.49;
    function strike(midi, at, level) {
      const t = audio.currentTime + at * beat;
      for (const [ratio, mix] of [
        [1, 1],
        [2.002, 0.39],
        [3.008, 0.15],
        [4.015, 0.08],
      ]) {
        const osc = audio.createOscillator(),
          gain = audio.createGain();
        osc.frequency.value = 440 * 2 ** ((midi - 69) / 12) * ratio;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(mix * level, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.00001, t + 1.6 / Math.sqrt(ratio));
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(t);
        osc.stop(t + 1.65);
      }
    }
    [38, 41, 43, 47, 36, 40, 43, 46, 36].forEach((n, i) => strike(n, i, 0.095));
    [
      [53, 60, 64],
      [53, 59, 63],
      [52, 59, 62],
      [52, 57, 62],
    ].forEach((ch, i) => ch.forEach((n) => strike(n, [0.66, 2.66, 4, 8][i], 0.043)));
    [69, 72, 74, 75, 74, 71, 67, 64, 62, 60].forEach((n, i) =>
      strike(n, [0, 0.66, 1, 1.66, 2, 2.66, 3.66, 4, 6.66, 8][i], 0.065),
    );
  }
  $('sound').onclick = () => {
    sound = !sound;
    if (!sound) {
      party?.chat.stop();
      party?.chat.clear();
      voice.stop();
      dogAudio.stop();
      lift?.audio.stop();
      doorAudio.stop();
    }
    enableAudio();
    $('waves').setAttribute('d', sound ? 'M16 8q4 4 0 8m3-11q7 7 0 14' : 'm16 10 5 5m0-5-5 5');
    $('sound').title = sound ? 'Turn sound off' : 'Turn sound on';
    $('sound').setAttribute('aria-label', $('sound').title);
    note([392, 523.25]);
  };
  function refresh() {
    if (live) {
      const { room, page, pages } = view;
      document.title = 'Babel · ' + room.name;
      $('place').textContent = room.name;
      $('place').style.cssText = 'max-width:28vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      $('chapter').textContent =
        'Depth ' +
        room.depth +
        ' · ' +
        room.exits.length +
        ' exits' +
        (pages > 1 ? ' · Page ' + (page + 1) + ' of ' + pages : '');
      $('quest').textContent = room.gloss.split(';')[0];
      $('quest').style.fontSize = 'clamp(21px,2.4vw,36px)';
      $('quest').style.maxWidth = '1000px';
      $('quest').style.display = '-webkit-box';
      $('quest').style.webkitBoxOrient = 'vertical';
      $('quest').style.webkitLineClamp = '2';
      $('quest').style.overflow = 'hidden';
      $('hint').textContent =
        room.synset_id === dogRoom && !immersive && !party?.companion.length && !soloDog
          ? 'Tap the dog to pet him · Tap floor to walk · Tap again to stop'
          : 'Open a door and walk through · ' +
            (trail.length
              ? 'Turn around to retrace your steps'
              : 'WASD or tap floor to walk · Tap again to stop');
      return;
    }
    hall.update(rubbing, won);
    $('place').textContent = rooms[here].name;
    $('chapter').textContent = won ? 'Riddle solved' : rubbing ? 'Rubbing collected' : 'The gallery';
    $('quest').textContent = won
      ? 'You brought the name Andiron home.'
      : rubbing
        ? 'Bring the rubbing back to Puppy.'
        : clue;
    const hint = rubbing
      ? 'Follow the red runner back to Puppy.'
      : here === 'iron'
        ? 'Select the Andiron nameplate.'
        : here === 'dog'
          ? 'Straight up to Entity · Side passages to other meanings of dog'
          : touch
            ? 'Drag to look · Tap floor to walk · Tap again to stop'
            : 'Drag to look · WASD to walk · Follow the runner';
    if (route.indexOf(here) >= 2) {
      $('chapter').textContent = here === 'entity' ? 'Summit reached' : 'Depth ' + rooms[here].depth;
      $('quest').textContent =
        here === 'entity' ? 'Entity · The top of the noun hierarchy' : rooms[here].name;
      $('hint').textContent = rooms[here].gloss.split(';')[0];
    } else $('hint').textContent = won ? 'A firedog is a metal support for logs in a fireplace.' : hint;
    if (here === 'entity')
      $('hint').textContent =
        'Continue through Abstraction to Jazz · Return through Physical entity or take the elevator';
    if (here === 'jazz') $('hint').textContent = 'Select the piano to play a tune.';
    $('replay').hidden = !won;
    document.title = 'Babel · ' + $('place').textContent;
  }
  function show(caption, title, body, options) {
    if (live && (busy || loadingLift || (lift && !lift.idle))) return;
    keys.clear();
    destination = null;
    autoWalk = false;
    $('caption').textContent = caption;
    $('heading').textContent = title;
    $('copy').textContent = body;
    $('options').replaceChildren();
    for (const [text, fn] of options) {
      const button = document.createElement('button');
      button.textContent = text;
      button.onclick = () => {
        panel.close();
        fn();
      };
      $('options').append(button);
    }
    if (!panel.open) panel.showModal();
  }
  $('close').onclick = () => panel.close();
  panel.onclick = (e) => {
    if (e.target === panel) {
      const r = panel.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        panel.close();
    }
  };
  function checkSpeech() {
    const Recognizer = window.SpeechRecognition || window.webkitSpeechRecognition;
    const message = Recognizer
      ? 'This browser exposes speech recognition. Try saying “dog” in English. The browser may send audio to its speech service. Babel does not save the result.'
      : 'This browser does not expose the Web Speech recognition API. Spoken room names still work independently.';
    show('Browser check', 'Speech recognition', message, []);
    if (!Recognizer) return;
    const test = document.createElement('button');
    test.textContent = 'Start microphone test';
    $('options').append(test);
    test.onclick = () => {
      voice.stop();
      test.disabled = true;
      let recognition, timer;
      const cancel = () => finish('Test stopped.');
      function finish(message) {
        if (!test.disabled) return;
        clearTimeout(timer);
        panel.removeEventListener('close', cancel);
        test.disabled = false;
        test.textContent = 'Try again';
        if (panel.open) $('copy').textContent = message;
        if (recognition) {
          recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = null;
          recognition.abort();
        }
      }
      try {
        recognition = new Recognizer();
        recognition.lang = 'en-US';
        recognition.continuous = false;
        recognition.onstart = () => {
          $('copy').textContent = 'Listening… Say “dog”.';
        };
        recognition.onresult = (e) =>
          finish('Speech recognition works. Heard “' + e.results[0][0].transcript + '”.');
        recognition.onerror = (e) =>
          finish(
            'No result (' +
              e.error +
              '). Check microphone permission and network access. The browser may also lack a working recognition service.',
          );
        recognition.onend = () => finish('No speech recognized. Try again.');
        panel.addEventListener('close', cancel);
        timer = setTimeout(() => finish('No response from the browser within 15 seconds.'), 15000);
        $('copy').textContent = 'Waiting for the microphone…';
        recognition.start();
      } catch (e) {
        finish('Could not start recognition (' + e.name + ').');
      }
    };
  }
  $('help').onclick = () => {
    if (live) {
      show(
        'Babel',
        'Explore WordNet',
        'From Puppy, turn left and take the right lane up two floors to Domestic animal. Walk across the open landing into Domestic animal or switch lanes to ride back. Open Settings and cycle PC view to show your upper body or whole character from behind. The other meaning of Puppy is through the stone arcade. Walk through a side arch or tap the opening to visit the word above it. Turn around and walk back through Stone arcade to return. Go up to a broader term or down to a more specific one. Level passages connect meanings of the same word. Walk straight up or down stairs, or select a sign to walk to the landing. Approach a corridor door or select its sign to open it. Walk through to enter, or tap the open door again on a screen. Next doors changes the exits. Press M or B / Y in VR for the floor plan and visit history. Tap the map to centre a location. Use the sliders button or the Settings plaque for voices and PC view. Call the elevator from the right plaque, walk into the car, then choose a depth. With tracked hands, press a button with your index finger or aim and pinch. Turn around to leave or select Exit. Open the room name for a searchable directory.\n\nTap the floor to walk forward. Drag to steer and tap again to stop. You can also use WASD. In VR use the left stick to walk and the right to turn. Point and trigger, or aim the gold dot and press A or X. With bare hands, aim the gold dot at a sign and pinch thumb and index finger. Look at the floor and pinch once to walk where you look. Release and pinch again with either hand to stop, wherever you’re looking. For independent looking in VR, choose Hybrid under PC view in Settings. Pinch the floor with your right hand to walk forward or your left to back up. Use the turning gestures to steer. Pinch thumb and middle finger on your left or right hand to turn 30° that way. Release and repeat to keep turning. In Dog, reach out with your index finger or either controller and stroke the top of his head. The small gold ball turns green on contact. No button needed.',
        [
          ['Call elevator', () => choose('summit')],
          ['Room directory', guide],
          [
            together ? 'Leave group · Continue solo' : 'Multiplayer · Create invite',
            () => location.assign('?room=' + view.room.synset_id + (together ? '&solo' : '')),
          ],
          ['Check speech recognition', checkSpeech],
          ['Guided tour · Riddle, elevator and Jazz', () => location.assign('?tour')],
        ],
      );
      return;
    }
    show(
      'Babel',
      'How to play',
      'Each room is a meaning of a word. Climb nine flights from Puppy to Entity or select the brass elevator on the right wall. Continue down through Abstraction to Jazz. At Dog, the two side passages lead to other meanings of the word.\n\n' +
        'Find the object in the riddle, take a rubbing of its nameplate and bring it back to Puppy.\n\n' +
        'Drag to look. Click or tap the floor to walk forward. Drag to steer and click or tap again to stop. Use WASD to walk, arrows to turn, or G for the room guide. In VR, point with either controller and pull the trigger, or aim the gold dot with your head and press A or X. Walk with the left stick. Turn with the right stick. Point at the floor and pull the trigger to teleport.',
      [
        ['Room guide', guide],
        ['Close', () => {}],
      ],
    );
    const a = document.createElement('a');
    a.textContent = 'WordNet 3.0 and credits';
    a.href = '/babel/credits.txt';
    a.target = '_blank';
    $('options').append(a);
  };
  function guide() {
    if (live && (busy || loadingLift || (lift && !lift.idle))) return;
    if (live) {
      const { room } = view;
      show('WordNet · ' + room.synset_id, room.name, room.gloss, []);
      const input = document.createElement('input'),
        list = document.createElement('div');
      input.placeholder = 'Filter exits';
      input.setAttribute('aria-label', 'Filter exits');
      input.style.cssText = 'font:inherit;padding:9px;border-radius:6px;min-width:0';
      list.style.cssText = 'display:grid;gap:6px;max-height:34vh;overflow:auto';
      function button(text, key) {
        const b = document.createElement('button');
        b.textContent = text;
        b.onclick = () => {
          panel.close();
          choose(key);
        };
        return b;
      }
      input.onkeydown = (e) => e.stopPropagation();
      input.oninput = () => {
        list.replaceChildren();
        for (const [i, e] of room.exits.entries()) {
          if (e.name.toLowerCase().includes(input.value.toLowerCase()))
            list.append(button(e.name + ' · ' + e.label + ' · ' + e.target, 'go' + i));
        }
        if (!list.childElementCount) list.textContent = 'No matching exits';
      };
      input.oninput();
      $('options').append(input, list);
      if (trail.length) $('options').append(button('Back to ' + trail.at(-1).room.name, 'back'));
      $('options').append(button('Call elevator', 'summit'), button('Guided tour', 'tour'));
      return;
    }
    const data = rooms[here],
      actions = [];
    if (here === 'iron' && !rubbing) actions.push(['Take a rubbing', () => choose('take')]);
    if (here === 'puppy' || here === 'entity')
      actions.push([
        here === 'puppy' ? 'Express elevator to Entity' : 'Express elevator to Puppy',
        () => choose(here === 'puppy' ? 'ascend' : 'descend'),
      ]);
    actions.push(['Turn around', () => (camera.rotation.y += Math.PI)]);
    show('WordNet  ·  ' + data.synset_id, data.name, data.gloss, actions);
  }
  $('room').onclick = guide;
  $('again').onclick = () =>
    show('Babel', live ? 'Restart exploration?' : 'Restart the riddle?', 'Return to Puppy and start over.', [
      ['Restart', () => choose('restart')],
      ['Keep exploring', () => {}],
    ]);
  $('replay').onclick = () => choose('restart');
  function choose(key, physical = false) {
    if (busy || panel.open || atlas.open) return;
    if (live && (loadingLift || (lift && !lift.idle))) return;
    if (live && key === 'summit') {
      if (lift) leaveLift(true);
      else callLift();
      return;
    }
    if (lift && key.startsWith('lift:')) {
      liftAction(key.slice(5), physical);
      return;
    }
    if (live && key === 'settings') return toggleMap(true);
    if (lift && key !== 'map') leaveLift(true);
    if (live && key === 'map') return toggleMap();
    if (live) {
      travel(key);
      return;
    }
    if (key === 'play') {
      playJazz();
      return;
    }
    if (key === 'ascend' || key === 'descend') {
      busy = true;
      keys.clear();
      destination = null;
      const up = key === 'ascend';
      const position = (z) => {
        const eye = scene.activeCamera;
        eye.position.set(0, immersive ? eye.position.y : 1.59 + floorHeight(z), z);
        if (!immersive) camera.rotation.set(-0.055, 0, 0);
        lastPosition = null;
      };
      position(-22);
      $('place').textContent = 'Elevator';
      $('chapter').textContent = 'Express';
      $('quest').textContent = up ? 'Ascending to Entity' : 'Descending to Puppy';
      $('hint').textContent = '';
      note([440, 660]);
      let i = 0;
      hall.display(up ? 'Puppy ↑' : 'Entity ↓');
      const timer = setInterval(() => {
        i++;
        if (i < 10) {
          hall.display(rooms[route[up ? i : 9 - i]].name);
          return;
        }
        clearInterval(timer);
        position(up ? 124.5 : -1.68);
        busy = false;
        keys.clear();
        locate(scene.activeCamera.position);
        note([660, 880]);
      }, 300);
      return;
    }
    if (key === 'restart') {
      rubbing = won = false;
      here = 'puppy';
      resetView();
      note([392]);
      refresh();
    }
    if (key === 'take' && here === 'iron' && !rubbing) {
      rubbing = true;
      note([523, 659, 784]);
      refresh();
    }
  }
  let floors = hall.build(rooms, view);
  let doorway = null,
    openingView = null;
  function closeDoor() {
    if (!doorway) return;
    doorway.sharedSwing?.abort();
    party?.open(0);
    doorAudio.pause();
    hall.visible(true);
    hall.swing(doorway.slot, 0);
    doorway.room.clear();
    doorway = null;
  }
  function enter(next, p) {
    party?.open(0);
    const { room, nextView, nextTrail, nextFloors, offset, tag } = next;
    const data = nextView.room;
    crossing = entry = null;
    if (offset && (party?.followed || (soloDog && !soloDog.stay)) && hall.pet?.body.isEnabled()) {
      entry = hall.pet.body.position.subtract(offset);
      entry.y += 0.555;
    }
    if (offset) {
      // Rebase the visitor and the visible room together. In XR the usual
      // floor delta accounts for the change of height, preserving head pose.
      room.position(offset.scale(-1));
      p.x -= offset.x;
      p.z -= offset.z;
      if (!immersive) p.y -= offset.y;
      if (destination) destination.subtractInPlace(offset);
    } else if (next.arrival) {
      p.x = next.arrival.x;
      p.z = next.arrival.z;
      if (!immersive) p.y = 1.59;
      destination = null;
    } else {
      p.x = 0;
      p.z = -1.85;
      if (!immersive) {
        p.y = 1.59;
        camera.rotation.set(-0.055, 0, 0);
      }
    }
    if (offset) {
      // Keep exactly one connection. The owner of the moving leaf also
      // supplies the shared stairs, even if we reverse direction mid-visit.
      const reverse = offset.scale(-1);
      const near = !next.near;
      const slot = (next.slot + 2) % 4;
      hall.position(reverse);
      doorway = {
        room: hall,
        slot,
        offset: reverse,
        nextView: view,
        nextTrail: trail,
        nextFloors: floors,
        tag: tag === 'Back' ? 'Return' : 'Back',
        near,
        openFlight: next.openFlight,
        hold: next.openFlight ? undefined : 7,
        progress: 1,
        owner: near ? hall : room,
        leaf: near ? next.slot : slot,
      };
    } else {
      doorway = null;
      hall.clear();
      room.visible(true);
    }
    hall = room;
    view = nextView;
    trail = nextTrail;
    floors = nextFloors;
    lastPosition = null;
    refresh();
    if (tag === 'Start' || (tag === 'Express' && !trail.length)) visits.length = 0;
    visits.push({ name: data.name, tag });
    if (voiceEnabled) voice.announce(data);
    roomURL(data.synset_id);
  }
  function holdDoor(d) {
    if (d.progress === 0) d.room.visible(true);
    d.hold = 7;
  }
  function updateReturnDoor(p) {
    const d = doorway;
    if (d?.hold === undefined) return;
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
    const outward = [p.z, p.x, -p.z, -p.x][d.slot];
    const side = [p.x, -p.z, -p.x, p.z][d.slot];
    // The hinge is on the right as seen from the destination. Leave
    // clearance for the full 2.38 m leaf and a visitor standing beside it.
    const clear = d.near
      ? outward < view.radius - 0.35 && Math.hypot(side - 1.19, view.radius - outward) > 2.7
      : outward < view.radius + passageLength(view.slots[d.slot]) - 1.2;
    if (!clear) holdDoor(d);
    const previous = d.progress;
    d.hold = Math.max(0, d.hold - dt);
    d.progress = d.hold > 0 ? Math.min(1, d.progress + dt / 1.1) : Math.max(0, d.progress - dt / 2.5);
    if (previous === d.progress) return;
    d.owner.swing(d.leaf, d.progress * d.progress * (3 - 2 * d.progress));
    doorAudio.motion(d, previous);
    if (previous < 0.47 && d.progress >= 0.47) greetDog(d.room.pet);
    if (!d.progress) {
      if (d.near) d.room.passageOnly(d.leaf);
      else closeDoor();
    }
  }
  function rebuild() {
    floors = hall.build(rooms, view);
    refresh();
  }

  function liftCaption(title, hint) {
    $('chapter').textContent = 'Babel  ·  Elevator';
    $('quest').textContent = title;
    $('hint').textContent = hint;
  }
  function dockLift() {
    view.lift = true;
    rebuild();
    floors = [...floors, lift.floor];
  }
  async function callLift() {
    const eye = scene.activeCamera;
    if (Math.max(Math.abs(eye.position.x), Math.abs(eye.position.z)) > view.radius - 0.5) {
      $('hint').textContent = 'Step back into the room to call the elevator';
      return;
    }
    closeDoor();
    keys.clear();
    destination = null;
    busy = true;
    try {
      const data = view.room;
      if (liftRoute?.[data.depth]?.id !== data.synset_id) {
        // Guernsey reaches the maximum shortest-path depth (18) in this WordNet.
        // Keep the familiar Puppy stops and overlay the actual boarding branch.
        const [deep, familiar] = await Promise.all([fetchRoom(102407521), fetchRoom(puppy)]);
        liftRoute = deep.ancestry.slice().reverse();
        for (const room of [familiar, data]) {
          room.ancestry.forEach((stop, i) => (liftRoute[room.depth - i] = stop));
        }
      }
      boarded = false;
      lift = createLift(scene, liftRoute, data.depth, view.radius, () => (sound ? audio : null), liftCaption);
      dockLift();
      liftCaption('Elevator · ' + data.name, 'Walk into the car straight ahead');
    } catch (e) {
      console.warn(e);
      lift?.dispose();
      lift = null;
      view.lift = false;
      rebuild();
      $('hint').textContent = 'Elevator unavailable. Try again.';
    } finally {
      busy = false;
    }
  }
  function leaveLift(shortcut) {
    if (!lift) return;
    const p = scene.activeCamera.position;
    if (shortcut && p.z > lift.z - 0.7) {
      p.x = 0;
      p.z = view.radius - 1.5;
      lastPosition = null;
    }
    destination = null;
    document.querySelector('footer').hidden = false;
    lift.dispose();
    lift = null;
    view.lift = false;
    rebuild();
  }
  let handledTrip = null;
  async function liftAction(key, physical = false, shared = null) {
    const p = scene.activeCamera.position;
    const quickPress = physical || avatar.label() === 'None';
    if (!shared && p.z >= lift.z + 0.55) lift.reflectPress(key, quickPress);
    if (key === 'exit') {
      loadingLift = true;
      try {
        if (quickPress) {
          lift.audio.play('switch');
          await new Promise((resolve) => setTimeout(resolve, 300));
        } else await avatar.interact(lift.button(key), true, () => lift.audio.play('switch'));
      } finally {
        loadingLift = false;
      }
      leaveLift(true);
      return;
    }
    if (key === 'board' || p.z < lift.z + 0.55) {
      if (!immersive) destination = new B.Vector3(party?.place ?? 0, 0, lift.z + 1.23);
      liftCaption('Step inside', 'Walk forward, then press a numbered button');
      return;
    }
    let index = Number(key),
      stop = lift.route[index];
    if (!stop || index === lift.level) return;
    let staged;
    loadingLift = true;
    destination = null;
    keys.clear();
    voice.stop();
    liftCaption('Calling · ' + stop.name, 'Preparing the landing');
    try {
      const click = () => lift.audio.play('switch');
      if (physical || shared) click();
      else await avatar.interact(lift.button(key), true, click);
      if (!shared && party?.connected) {
        party.select(index, stop.id);
        const until = performance.now() + 3500;
        while (!party.trip.length && performance.now() < until && party.connected)
          await new Promise((resolve) => setTimeout(resolve, 35));
        party.cancel();
        if (!party.riding || party.trip[1] !== view.room.synset_id) throw Error('Car unavailable');
        shared = party.trip;
      }
      if (shared) {
        handledTrip = shared[0];
        index = shared[2];
        stop = lift.route[index];
        if (!stop || index === lift.level) throw Error('Invalid shared floor');
      }
      const data = await fetchRoom(shared ? shared[3] : stop.id);
      if (shared) {
        if (data.depth !== index && stop.id !== shared[3]) throw Error('Invalid destination depth');
        stop = { id: data.synset_id, name: data.name };
        lift.route[index] = stop;
        liftCaption('Together · ' + stop.name, 'Waiting for passengers');
      }
      if (scene.activeCamera.position.z < lift.z + 0.55) {
        liftCaption('Step inside', 'Choose your floor again');
        return;
      }
      const back = trail.at(-1)?.room.synset_id === stop.id;
      const nextTrail = back
        ? trail.slice(0, -1)
        : [...trail, { room: view.room, page: view.page, direction: 0 }];
      const nextView = layout(data, nextTrail, back ? trail.at(-1).page : 0);
      nextView.lift = true;
      staged = makeHall();
      const ground = staged.build(rooms, nextView);
      staged.visible(false);
      const deadline = performance.now() + 5000;
      while (!staged.ready()) {
        if (performance.now() > deadline) {
          throw Error('Landing not ready');
        }
        await new Promise((resolve) => scene.onAfterRenderObservable.addOnce(resolve));
      }
      if (scene.activeCamera.position.z < lift.z + 0.55) {
        staged.clear();
        return;
      }
      if (shared) {
        await party.waitForCar(shared[0]);
        if (scene.activeCamera.position.z < lift.z + 0.55 || !party.riding) throw Error('Left the car');
      }
      lift.ride(index, () => {
        const pos = scene.activeCamera.position;
        pos.z += nextView.radius - lift.z;
        lift.dock(nextView.radius);
        hall.clear();
        hall = staged;
        hall.visible(true);
        view = nextView;
        trail = nextTrail;
        floors = [...ground, lift.floor];
        lastPosition = null;
        destination = null;
        visits.push({ name: data.name, tag: 'Elevator' });
        roomURL(stop.id);
        refresh();
        if (voiceEnabled) voice.announce(data);
      });
    } catch (e) {
      staged?.clear();
      console.warn(e);
      liftCaption('Floor unavailable', 'Choose another floor or exit');
    } finally {
      loadingLift = false;
    }
  }
  function axis(slot, distance) {
    return new B.Vector3([0, 1, 0, -1][slot] * distance, 0, [1, 0, -1, 0][slot] * distance);
  }
  let preparingFlight = null,
    retryFlight = 0;
  const isFlight = (edge) => edge?.relation === 'up' || edge?.relation === 'down';
  // Load the adjoining room before reaching the landing, without interrupting
  // locomotion or changing the room history until the threshold is crossed.
  async function preparePassage(slot, sharedDoor = false) {
    const from = view;
    if (preparingFlight === from || performance.now() < retryFlight) return;
    preparingFlight = from;
    const edge = from.slots[slot];
    let room;
    const stale = () => view !== from || busy || !!lift || !!doorway;
    try {
      const data = await fetchRoom(edge.target);
      if (stale()) return;
      const back = edge.returning || (!from.back?.arch && edge.target === from.back?.room.synset_id);
      const nextTrail = back
        ? trail.slice(0, -1)
        : [...trail, { room: from.room, page: from.page, direction: slot }];
      const nextView = layout(data, nextTrail, back ? from.back.page : 0);
      const entrance = (slot + 2) % 4;
      const at = nextView.slots.findIndex(
        (e) => e?.target === from.room.synset_id && (sharedDoor ? e.relation === 'sense' : isFlight(e)),
      );
      if (at >= 0)
        [nextView.slots[at], nextView.slots[entrance]] = [nextView.slots[entrance], nextView.slots[at]];
      else
        nextView.slots[entrance] = data.exits.find(
          (e) => e.target === from.room.synset_id && isFlight(e),
        ) ?? {
          target: from.room.synset_id,
          name: from.room.name,
          label: 'Return',
          relation: edge.relation === 'up' ? 'down' : 'up',
          escalator: edge.escalator,
        };
      if (sharedDoor)
        nextView.slots[entrance] = {
          ...nextView.slots[entrance],
          relation: 'sense',
          target: from.room.synset_id,
          name: from.room.name,
          arches: edge.arches.slice().reverse(),
        };
      room = makeHall();
      const nextFloors = room.build(rooms, nextView);
      room.visible(false);
      const deadline = performance.now() + 5000;
      while (!room.ready()) {
        if (stale()) return;
        if (performance.now() > deadline) throw Error('Landing unavailable');
        await new Promise((resolve) => scene.onAfterRenderObservable.addOnce(resolve));
      }
      if (stale()) return;
      const offset = axis(slot, from.radius + passageLength(edge) + nextView.radius);
      offset.y = elevation(from, offset.x, offset.z);
      room.visible(true);
      room.position(offset, entrance);
      doorway = {
        room,
        nextView,
        nextTrail,
        nextFloors,
        slot,
        offset,
        openFlight: !sharedDoor,
        tag: back ? 'Back' : edge.label,
      };
      room = null;
      if (sharedDoor) {
        const d = doorway;
        d.sharedSwing = new AbortController();
        doorAudio.play('open', hall.hinge(slot));
        await swing(scene, hall, slot, d.sharedSwing.signal, () => greetDog(d.room.pet));
        delete d.sharedSwing;
      }
    } catch (error) {
      console.warn(error);
      retryFlight = performance.now() + 4000;
    } finally {
      room?.clear();
      if (preparingFlight === from) preparingFlight = null;
    }
  }
  async function travel(key, arch = null) {
    if (busy) return;
    if (key === 'tour') {
      location.assign('?tour');
      return;
    }
    const p = scene.activeCamera.position;
    const slot = key.startsWith('door') ? Number(key.slice(4)) : -1;
    const returning = view.back?.arch && (key === 'back' || view.slots[slot]?.relation === 'arcade');
    if (isFlight(view.slots[slot])) {
      if (doorway && doorway.slot !== slot) closeDoor();
      if (!doorway) preparePassage(slot);
      if (!immersive) destination = axis(slot, view.radius + passageLength(view.slots[slot]) + 0.55);
      return;
    }
    if (doorway?.slot === slot) {
      if (doorway.hold !== undefined) holdDoor(doorway);
      if (!immersive) destination = doorway.offset.clone();
      return;
    }
    closeDoor();
    if (['next', 'prev', 'fast', 'rewind'].includes(key)) {
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) > view.radius - 0.3) {
        p.x = 0;
        p.z = 0;
        lastPosition = null;
      }
      destination = null;
      view = layout(view.room, trail, view.page + { next: 1, prev: -1, fast: 10, rewind: -10 }[key]);
      rebuild();

      return;
    }
    busy = true;
    const transition = new AbortController();
    let staged;
    voice.stop();
    if (slot < 0) keys.clear();
    destination = null;
    try {
      const edge =
        slot >= 0 ? view.slots[slot] : key.startsWith('go') ? view.room.exits[Number(key.slice(2))] : null;
      const back =
        key === 'back' ||
        edge?.returning ||
        (!view.back?.arch && edge && edge.target === view.back?.room.synset_id);
      const target = arch
        ? arch.word.id
        : back
          ? view.back.room.synset_id
          : (edge?.target ?? (key === 'summit' ? entity : puppy));
      const pending = fetchRoom(target);
      if (slot >= 0) $('hint').textContent = 'Preparing · ' + edge.name;
      const nextTrail = trail.slice();
      let page = 0;
      if (arch) {
        $('hint').textContent = 'Entering · ' + arch.word.name;
        nextTrail.push({
          room: view.room,
          page: view.page,
          direction: arch.direction,
          arch,
          slots: view.slots,
        });
      } else if (back) page = nextTrail.pop().page;
      else if (key === 'summit' && view.room.synset_id !== entity)
        nextTrail.push({ room: view.room, page: view.page, direction: 0 });
      else if (!edge) nextTrail.length = 0;
      else nextTrail.push({ room: view.room, page: view.page, direction: slot < 0 ? 0 : slot });
      const data = await pending;
      const nextView = layout(data, nextTrail, page);
      const entrance = (slot + 2) % 4;
      if (returning) nextView.slots = view.back.slots.slice();
      if (slot >= 0 && !returning) {
        // A return via a different page can put the incoming edge on another wall.
        const match = nextView.slots.findIndex(
          (e) => e?.relation !== 'arcade' && e?.target === view.room.synset_id,
        );
        if (match >= 0 && match !== entrance) {
          [nextView.slots[match], nextView.slots[entrance]] = [
            nextView.slots[entrance],
            nextView.slots[match],
          ];
        } else if (match < 0) {
          nextView.slots[entrance] = data.exits.find((e) => e.target === view.room.synset_id) ?? {
            name: view.room.name,
            target: view.room.synset_id,
            label: 'Return',
            relation: edge.relation === 'up' ? 'down' : edge.relation === 'down' ? 'up' : 'sense',
          };
        }
        if (edge?.arches) {
          const incoming = nextView.slots[entrance];
          nextView.slots[entrance] = {
            ...incoming,
            relation: 'sense',
            arches: edge.arches.slice().reverse(),
          };
        } else if (nextView.slots[entrance]?.relation === 'sense') {
          nextView.slots[entrance] = arcadeEdge(nextView.slots[entrance], data);
        }
      }
      staged = makeHall();
      const nextFloors = staged.build(rooms, nextView);
      staged.visible(false);
      const deadline = performance.now() + 5000;
      while (!staged.ready()) {
        if (performance.now() > deadline) throw Error('Room rendering timed out');
        await new Promise((resolve) => scene.onAfterRenderObservable.addOnce(resolve));
      }
      const tag = back
        ? 'Back'
        : edge?.relation === 'sense'
          ? 'New sense'
          : (edge?.label ?? (key === 'summit' ? 'Express' : 'Start'));
      const next = { room: staged, slot, nextView, nextTrail, nextFloors, tag };
      if (arch || returning) {
        if (arch) {
          next.tag = 'Arch · ' + data.name;
          // Preserve the eye's offset from the centre of the opening.
          const centre = axis(arch.slot, view.radius + 2 * arch.bay + 1);
          next.arrival = p.subtract(centre).subtract(axis(arch.direction, nextView.radius + 1.22));
        } else {
          const source = view.back.arch;
          const along = axis(source.slot, 1);
          const offset =
            key === 'back' && direction(p.x, p.z) === (source.direction + 2) % 4
              ? B.Scalar.Clamp(B.Vector3.Dot(p, along), -0.75, 0.75)
              : 0;
          next.arrival = along
            .scale(nextView.radius + 2 * source.bay + 1 + offset)
            .add(axis(source.direction, 0.68));
        }
        enter(next, p);
        staged = null;
        if (arch) greetDog(hall.pet);
        return;
      }
      if (slot < 0) {
        enter(next, p);
        staged = null;
        return;
      }
      const span = view.radius + passageLength(edge) + nextView.radius;
      const x = [0, 1, 0, -1][slot] * span,
        z = [1, 0, -1, 0][slot] * span;
      next.offset = new B.Vector3(x, elevation(view, x, z), z);
      staged.visible(true);
      staged.position(next.offset, entrance);
      $('hint').textContent = 'Opening · ' + edge.name;
      let opening;
      await avatar.interact(hall.grip(slot), false, () => {
        party?.open(edge.target);
        doorAudio.play('open', hall.hinge(slot));
        openingView = next;
        opening = swing(scene, hall, slot, transition.signal, () => greetDog(staged.pet));
      });
      await opening;
      doorway = next;
      staged = null;
      $('hint').textContent = 'Walk through to ' + edge.name + ' · Tap the open doorway to walk';
    } catch (error) {
      party?.open(0);
      transition.abort();
      doorAudio.stop();
      staged?.clear();
      console.warn(error);
      p.x = p.z = 0;
      view.notice = 'Room unavailable · Retry the door';
      rebuild();
      $('hint').textContent = view.notice;
    } finally {
      openingView = null;
      busy = false;
    }
  }
  refresh();
  const inside = (x, z) =>
    lift && z > lift.z - 0.8
      ? lift.contains(x, z)
      : !(
          doorway?.near &&
          doorway.progress < 0.85 &&
          direction(x, z) === doorway.slot &&
          Math.max(Math.abs(x), Math.abs(z)) > view.radius - 0.45
        ) &&
        (!live || view.room.synset_id !== dogRoom || Math.hypot(x - stand.x, z - stand.z) > stand.radius) &&
        floors.some((f) => {
          const b = f.getBoundingInfo().boundingBox;
          return (
            Math.abs(f.position.x - x) <= b.extendSizeWorld.x + 0.001 &&
            Math.abs(f.position.z - z) <= b.extendSizeWorld.z + 0.001
          );
        });
  function walk(p, dx, dz, riding = false) {
    const x = p.x,
      z = p.z;
    moveWithinHall(p, dx, dz, riding);
    if (immersive && live) avatar.moved(p.x - x, p.z - z);
  }
  function moveWithinHall(p, dx, dz, riding) {
    // At either landing, guide forward XR input onto the outgoing lane.
    // Never redirect physical tracking, belt motion or a rider mid-flight.
    if (immersive && live && !lift && !riding) {
      const slot = direction(p.x, p.z),
        edge = view.slots[slot];
      if (edge?.escalator) {
        const along = axis(slot, 1),
          right = axis((slot + 1) % 4, 1);
        const start = edge.relation === 'up' ? flight.bottom : flight.top;
        const d = B.Vector3.Dot(p, along) - view.radius - start;
        const advance = dx * along.x + dz * along.z;
        const lane = d < 0 ? 1 : d >= flight.run ? -1 : 0;
        const gap = lane === 1 ? -d : d - flight.run;
        const side = B.Vector3.Dot(p, right);
        if (gap < 1.6 && lane * advance > 0 && Math.abs(side) < 1.07 && lane * side < 0.48) {
          const steer = lane * Math.min(0.52 - lane * side, Math.abs(advance) * 0.88);
          const forward = lane * Math.min(Math.abs(advance) * 0.68, Math.max(0, gap - 0.01));
          dx = along.x * forward + right.x * steer;
          dz = along.z * forward + right.z * steer;
        }
      }
    }
    // Stay on the landing while a slow room request finishes.
    if (live && !lift) {
      const slot = direction(p.x + dx, p.z + dz);
      const edge = view.slots[slot];
      if (isFlight(edge) && doorway?.slot !== slot) {
        const limit = view.radius + passageLength(edge) - 0.1;
        if (Math.abs(p.x + dx) > limit && p.x * dx > 0) dx = 0;
        if (Math.abs(p.z + dz) > limit && p.z * dz > 0) dz = 0;
      }
    }
    // One tread per footfall, at the same tempo as level walking.
    if (live && !lift && avatar.full) {
      const scale = avatar.stepLength(view, p, dx, dz) / avatar.floorStep;
      dx *= scale;
      dz *= scale;
    }
    // End the walking gesture at the mirror so turning to the panel
    // doesn't start the player moving again. Never push a tracked head back.
    if (lift && dz > 0 && p.z + dz >= lift.stopZ()) {
      const fraction = Math.max(0, (lift.stopZ() - p.z) / dz);
      if (autoWalk) {
        dx *= fraction;
        autoWalk = false;
      }
      dz *= fraction;
    }
    if (inside(p.x + dx, p.z)) p.x += dx;
    if (inside(p.x, p.z + dz)) p.z += dz;
    if (live) {
      const i = direction(p.x, p.z),
        edge = view.slots[i];
      if (!edge?.escalator || (lift && i === 0)) return;
      const start = edge.relation === 'up' ? flight.bottom : flight.top;
      const d = Math.max(Math.abs(p.x), Math.abs(p.z)) - view.radius;
      if (d < start || d >= start + flight.run) return;
      const right = axis((i + 1) % 4, 1);
      const side = B.Vector3.Dot(p, right);
      const prev = side - dx * right.x - dz * right.z;
      const lane = prev < -0.08 ? -1 : 1;
      // The centre divider keeps the rider on the same belt until the landing.
      if (lane * side < 0.24) {
        p.x += right.x * (lane * 0.24 - side);
        p.z += right.z * (lane * 0.24 - side);
      }
    }
  }
  let called = false;
  // 0 room, 1 elevator present, 2 passenger, 3 travelling.
  function syncParty(eye) {
    const p = eye.position;
    const insideCar = lift && p.z >= lift.z + 0.55;
    const car = !lift ? 0 : lift.travelling ? 3 : insideCar ? 2 : 1;
    const others = party.update(view, eye, atFloor, car, lift, openingView ?? doorway, avatar.bodyYaw);
    const summoned = others.some((r) => r[8] === 1 || r[8] === 2);
    if (!summoned) called = false;
    if (busy || panel.open || atlas.open || loadingLift) return;
    if (lift) {
      called = true;
      const trip = party.trip;
      if (
        lift.idle &&
        insideCar &&
        party.riding &&
        trip[1] === view.room.synset_id &&
        trip[0] !== handledTrip &&
        trip[5] === 'prepare'
      )
        liftAction(String(trip[2]), false, trip);
      return;
    }
    const distance = Math.max(Math.abs(p.x), Math.abs(p.z)) - view.radius;
    if (summoned && !called && distance < -0.5) {
      called = true;
      callLift();
      return;
    }
    for (const peer of others) {
      if (!peer[9]) continue;
      const slot = view.slots.findIndex((e) => e?.relation === 'sense' && e.target === peer[9]);
      if (slot < 0) continue;
      if (doorway?.slot === slot) {
        if (doorway.hold !== undefined) holdDoor(doorway);
        continue;
      }
      if (distance > -1 && direction(p.x, p.z) !== slot) continue;
      if (doorway && !doorway.openFlight && !doorway.near) continue;
      if (doorway) closeDoor();
      preparePassage(slot, true);
      break;
    }
  }
  function locate(p) {
    if (live) {
      if (lift) {
        if (p.z > lift.z + 0.5) {
          boarded = true;
          document.querySelector('footer').hidden = true;
        }
        if (
          lift.idle &&
          !loadingLift &&
          ((boarded && p.z < lift.z - 0.83) || Math.max(Math.abs(p.x), -p.z) > view.radius - 0.4)
        )
          leaveLift(false);
        return;
      }
      if (!panel.open) updateReturnDoor(p);
      const distance = Math.max(Math.abs(p.x), Math.abs(p.z)) - view.radius;
      const i = direction(p.x, p.z);
      if (isFlight(view.slots[i])) {
        if (distance > -1 && doorway && doorway.slot !== i) closeDoor();
        if (!doorway && distance > -2) preparePassage(i);
        if (doorway?.slot !== i) return;
        if (!doorway.greeted && distance > passageLength(view.slots[i]) - 1.6) {
          doorway.greeted = true;
          greetDog(doorway.room.pet);
        }
      }
      const arch = archAt(view, p);
      if (arch?.depth >= 1.56) {
        travel('arch', arch);
      } else if (view.slots[i]?.relation === 'arcade') {
        if (distance >= 0.54) travel('back');
      } else if (doorway?.slot === i) {
        if (!doorway.sharedSwing && distance >= passageLength(view.slots[i]) + 0.28) enter(doorway, p);
      } else if (distance >= passageLength(view.slots[i]) - 0.83 && view.slots[i]) {
        travel('door' + i);
      }
      return;
    }
    const n = Math.round(p.z / 14);
    const next =
      p.x > 10
        ? 'frank'
        : p.x < -10
          ? 'iron'
          : Math.abs(p.x) <= 4 && Math.abs(p.z - 14 * n) <= 4
            ? route[n] || here
            : here;
    if (next === here) return;
    here = next;
    if (here === 'puppy' && rubbing) {
      won = true;
      note([330, 392, 494, 660, 784]);
    } else note([392]);
    refresh();
  }
  function eligible(m) {
    if (m.arch) {
      if (immersive || lift || !hall.actions.includes(m)) return false;
      const p = camera.position;
      return (
        direction(p.x, p.z) === m.arch.slot && Math.max(Math.abs(p.x), Math.abs(p.z)) >= view.radius - 0.6
      );
    }
    if (lift) {
      if (!lift.idle || loadingLift) return false;
      if (lift.actions.includes(m) || floors.includes(m)) return true;
      return scene.activeCamera.position.z < lift.z && hall.actions.includes(m);
    }
    if (live) return floors.includes(m) || hall.actions.includes(m);
    return (
      floors.includes(m) ||
      (hall.actions.includes(m) &&
        (m.name === 'play'
          ? here === 'jazz'
          : m.name === 'descend'
            ? here === 'entity'
            : m.name === 'take'
              ? here === 'iron' && !rubbing
              : here === 'puppy'))
    );
  }
  function dogPart(m) {
    const pet = hall.pet;
    return (
      live &&
      !lift &&
      pet &&
      m.isEnabled() &&
      m.isVisible &&
      m.name !== 'Hound shadow' &&
      (m === pet.head || m === pet.body || m.parent === pet.head || m.parent === pet.body)
    );
  }
  const pick = (e) =>
    scene.pick(
      e.clientX,
      e.clientY,
      (m) => eligible(m) || dogPart(m),
      false,
      live ? (avatar.camera ?? camera) : camera,
    );
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || immersive || panel.open) return;
    if (busy) {
      autoWalk = false;
      return;
    }
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, a: camera.rotation.y, b: camera.rotation.x, moved: false };
    destination = null;
  };
  canvas.onpointermove = (e) => {
    if (!e.isPrimary || immersive) return;
    if (!drag) {
      const target = pick(e).pickedMesh;
      canvas.style.cursor = floors.includes(target) ? 'crosshair' : target ? 'pointer' : 'grab';
      return;
    }
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    if (Math.hypot(x, y) > 6) drag.moved = true;
    if (!drag.moved) return;
    canvas.style.cursor = 'grabbing';
    camera.rotation.y = drag.a - x * 0.005;
    camera.rotation.x = B.Scalar.Clamp(drag.b - y * 0.005, -1.18, 1.18);
  };
  canvas.onpointercancel = () => {
    drag = null;
  };
  canvas.onpointerup = (e) => {
    if (!drag || !e.isPrimary || immersive) return;
    const click = !drag.moved;
    drag = null;
    canvas.style.cursor = 'grab';
    if (!click) return;
    // A stop tap works even when the floor has moved out of view.
    if (autoWalk) {
      autoWalk = false;
      return;
    }
    const p = pick(e);
    if (p.hit && dogPart(p.pickedMesh)) {
      destination = hall.pet.body.position.clone();
      destination.pet = hall.pet;
    } else if (p.pickedMesh?.arch) {
      // Line up with the opening before turning into it. A straight
      // diagonal from farther down the hall would stop at the masonry.
      const { slot, bay, side } = p.pickedMesh.arch;
      const centre = axis(slot, view.radius + 2 * bay + 1);
      const turn = (slot + side + 4) % 4;
      const end = centre.add(axis(turn, 1.82));
      const here = archAt(view, camera.position);
      if (here?.bay === bay && here.side === side) destination = end;
      else {
        centre.nextPoint = end;
        destination = centre;
        if (here) {
          destination = axis(slot, view.radius + 2 * here.bay + 1);
          destination.nextPoint = centre;
        }
      }
    } else if (floors.includes(p.pickedMesh)) autoWalk = true;
    else if (p.hit) choose(p.pickedMesh.name);
  };
  window.onkeydown = (e) => {
    if (!immersive && live && e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey)
      return toggleMap();
    if (busy || atlas.open || panel.open || immersive || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'KeyG') guide();
    else if (e.code === 'KeyH') $('help').click();
    else {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Escape'].includes(e.code)) autoWalk = false;
      keys.add(e.code);
      destination = null;
    }
  };
  window.onkeyup = (e) => keys.delete(e.code);
  window.onblur = () => {
    autoWalk = false;
    keys.clear();
    drag = null;
  };
  const environment = ambience(scene),
    speaker = new B.Vector3();
  let beltDistance = 0,
    rideX = 0,
    rideZ = 0;
  function transit(p) {
    rideX = rideZ = 0;
    let kind = null;
    if (live && lift && p.z > lift.z + 0.15) {
      kind = 'music';
      speaker.set(-0.6, 2.62, lift.z + 1.6);
    } else if (live) {
      const slot = view.slots.findIndex((e, i) => e?.escalator && !(lift && i === 0));
      if (slot >= 0) {
        const angle = (slot * Math.PI) / 2,
          x = Math.sin(angle),
          z = Math.cos(angle);
        const d = p.x * x + p.z * z - view.radius;
        const sign = view.slots[slot].relation === 'up' ? 1 : -1;
        const delta =
          busy || atlas.open || panel.open ? 0 : 0.72 * Math.min(0.05, engine.getDeltaTime() * 0.001);
        const start = sign === 1 ? flight.bottom : flight.top,
          end = start + flight.run;
        beltDistance += delta;
        hall.advance(beltDistance);
        if (doorway?.slot === slot) doorway.room.advance(beltDistance);
        const lateral = p.x * z - p.z * x,
          side = Math.abs(lateral);
        if (d > -2 && side < 2.8) {
          kind = 'rollers';
          const at = Math.min(end, Math.max(start, d)) + view.radius;
          speaker.set(x * at, atFloor({ x: x * at, z: z * at }) + 0.09, z * at);
        }
        if (delta && d >= start && d < end && side < 0.98) {
          const lane = lateral < -0.08 ? -1 : 1;
          const step = lane === 1 ? Math.min(delta, end + 0.02 - d) : -Math.min(delta, d - start + 0.02);
          rideX = x * step;
          rideZ = z * step;
          walk(p, rideX, rideZ, true);
          if (lastPosition) {
            lastPosition.x += x * step;
            lastPosition.z += z * step;
          }
          if (!immersive) p.y = 1.59 + atFloor(p);
          if (destination && Math.hypot(destination.x - p.x, destination.z - p.z) < 0.12) destination = null;
        }
      }
    }
    environment(sound ? audio : null, kind, speaker);
  }
  function move() {
    const dt = Math.min(0.05, engine.getDeltaTime() * 0.001),
      p = camera.position;
    const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
    camera.rotation.y += axis('ArrowRight', 'ArrowLeft') * dt * 1.65;
    camera.rotation.x = B.Scalar.Clamp(camera.rotation.x + axis('ArrowDown', 'ArrowUp') * dt, -1.18, 1.18);
    const a = camera.rotation.y,
      fw = autoWalk ? 1 : axis('KeyW', 'KeyS'),
      side = axis('KeyD', 'KeyA');
    let dx = fw * Math.sin(a) + side * Math.cos(a),
      dz = fw * Math.cos(a) - side * Math.sin(a);
    if (destination?.pet) {
      const pet = destination.pet;
      if (pet !== hall.pet || !dogPart(pet.body)) {
        destination = null;
        return;
      }
      const dog = pet.body.position;
      if (Math.hypot(dog.x - p.x, dog.z - p.z) <= 1.35) {
        destination = null;
        const side = p.x < dog.x ? -1 : 1;
        pet.react(side, p.clone());
        petDog(side);
        return;
      }
      destination.copyFrom(dog);
    }
    if (destination) {
      dx = destination.x - p.x;
      dz = destination.z - p.z;
      if (Math.hypot(dx, dz) < 0.08) {
        destination = destination.nextPoint ?? null;
        return;
      }
    }
    const step = Math.min(destination ? 1 : dt * 2, (dt * 2) / (Math.hypot(dx, dz) || 1));
    walk(p, dx * step, dz * step);
    p.y = 1.59 + atFloor(p);
  }
  canvas.style.transition = 'opacity .15s ease';
  engine.runRenderLoop(() => {
    transit(scene.activeCamera.position);
    if (!immersive && !busy && !loadingLift && !panel.open && !atlas.open) move();
    if (!busy && !atlas.open) {
      locate(scene.activeCamera.position);
      stepSound(scene.activeCamera.position);
    }
    if (atlas.open || panel.open) doorAudio.pause();
    lift?.tick(party?.chat.level());
    if (live)
      avatar.update(
        busy || panel.open || atlas.open,
        rideX,
        rideZ,
        view,
        beltDistance,
        immersive,
        atFloor,
        inside,
        doorway,
        !!lift && boarded,
      );
    if (party) {
      syncParty(scene.activeCamera);
      avatar.listen(party.focus, Math.min(0.1, engine.getDeltaTime() / 1000));
    }
    if (live) updateDog(scene.activeCamera.position);
    if (live) updateViews(view);
    if (live && avatar.camera) {
      scene.activeCamera = avatar.camera;
      try {
        scene.render();
      } finally {
        scene.activeCamera = camera;
      }
    } else scene.render();
    if (live && atlas.open) atlas.update();
    doorAudio.update();
    if (hall.pet) hall.pet.onStroke = petDog;
    dogAudio.update(hall.pet, doorway?.room.pet);
  });
  scene.executeWhenReady(() => ($('loading').hidden = true));
  if (await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false)) {
    xr = await scene.createDefaultXRExperienceAsync({
      disableDefaultUI: true,
      pointerSelectionOptions: { enablePointerSelectionOnAllControllers: true },
      disableNearInteraction: true,
      // Read WebXR joints ourselves and skip Babylon’s downloadable hand meshes.
      disableHandTracking: true,
      disableTeleportation: true,
      inputOptions: { doNotLoadControllerMeshes: true, disableOnlineControllerRepository: true },
    });
    // Quest controllers can operate independently. Read button edges once
    // per frame so a held trigger never opens the next room as well.
    // Hand interaction uses head aim exclusively. Hide Babylon's automatic
    // pointer and endpoint together, restoring them on return to controllers.
    function showPointers(show) {
      xr.pointerSelection.displayLaserPointer = show;
      xr.pointerSelection.displaySelectionMesh = show;
    }
    xr.input.onControllerAddedObservable.add((c) => {
      if (c.inputSource.hand) showPointers(false);
    });
    const hands = new Map();
    const fingertips = new Map();
    function stroke(controller) {
      let tip = fingertips.get(controller);
      if (!tip) {
        tip = B.MeshBuilder.CreateSphere('Petting tip', { diameter: 0.045, segments: 8 }, scene);
        tip.isPickable = false;
        tip.renderingGroupId = 3;
        tip.material = new B.StandardMaterial('Touch', scene);
        tip.material.disableLighting = true;
        fingertips.set(controller, tip);
      }
      controller.getWorldPointerRayToRef(ray);
      ray.direction.scaleToRef(0.21, tip.position);
      tip.position.addInPlace(ray.origin);
      const state = hall.pet(controller, tip.position);
      tip.setEnabled(!!state);
      if (state === 'touch') tip.material.emissiveColor.set(0.2, 1, 0.58);
      else tip.material.emissiveColor.set(1, 0.73, 0.19);
      return state === 'touch';
    }
    xr.input.onControllerRemovedObservable.add((controller) => {
      showPointers(!xr.input.controllers.some((c) => c !== controller && c.inputSource.hand));
      hands.get(controller)?.dispose();
      hands.delete(controller);
      fingertips.get(controller)?.dispose(false, true);
      fingertips.delete(controller);
    });
    let previousFloor = 0,
      reverse = false;
    const held = new WeakMap();
    const ray = new B.Ray(B.Vector3.Zero(), B.Vector3.Forward());
    let turned = false;
    const aimed = (r) =>
      scene.pickWithRay(r, (m) => (atlas.open ? m === atlas.plane : eligible(m) && !floors.includes(m)));
    const dot = B.MeshBuilder.CreateSphere('Head aim', { diameter: 0.012, segments: 8 }, scene);
    dot.isPickable = false;
    dot.material = new B.StandardMaterial('Head aim', scene);
    dot.renderingGroupId = 3;
    dot.material.depthFunction = B.Constants.ALWAYS;
    dot.material.disableLighting = true;
    dot.material.emissiveColor = new B.Color3(1, 0.73, 0.19);
    dot.setEnabled(false);
    scene.onBeforeRenderObservable.add(() => {
      for (const tip of fingertips.values()) tip.setEnabled(false);
      if (!immersive) return;
      // Apply only the floor delta, preserving tracked standing or seated height.
      const head = xr.baseExperience.camera.position;
      const elevation = atFloor(head);
      head.y += elevation - previousFloor;
      previousFloor = elevation;
      if (busy || loadingLift) {
        dot.setEnabled(false);
        // A stop pinch must still work while the door swings.
        for (const hand of hands.values()) {
          if (hand.update(xr.baseExperience.sessionManager, false, null)?.start) autoWalk = false;
        }
        return;
      }
      const gazeRay = xr.baseExperience.camera.getForwardRay();
      const gaze = aimed(gazeRay);
      let turn = 0,
        indexHeld = false;
      let pinched = null,
        touching = false,
        tracked = false;
      for (const controller of xr.input.controllers) {
        const source = controller.inputSource;
        if (!source.hand) continue;
        if (!hands.has(controller)) hands.set(controller, trackedHand(scene, source));
        const hand = hands.get(controller);
        const state = hand.update(
          xr.baseExperience.sessionManager,
          atlas.open,
          atlas.open ? null : lift ? lift.touch : hall.pet,
        );
        if (state?.key && !touching) choose(state.key, true);
        if (!state) continue;
        tracked = true;
        turn += state.turn;
        indexHeld ||= state.pinch;
        touching ||= state.touch;
        if (state.start) pinched = source;
      }
      if (!tracked || touching || atlas.open) autoWalk = false;
      if (turn && !indexHeld && !touching && !atlas.open) {
        // Rotate about world up so looking down never rolls the horizon.
        const q = xr.baseExperience.camera.rotationQuaternion;
        const angle = (turn * Math.PI) / 6;
        if (live) avatar.turn(angle);
        B.Quaternion.RotationYawPitchRoll(angle, 0, 0).multiplyToRef(q, q);
        dot.setEnabled(false);
        return;
      }
      const floor =
        tracked && !atlas.open && !gaze.hit && !touching
          ? scene.pickWithRay(gazeRay, (m) => floors.includes(m))
          : null;
      const aim = gaze.hit ? gaze : floor;
      dot.setEnabled(!!aim?.hit && !touching);
      if (aim?.hit) {
        dot.position.copyFrom(aim.pickedPoint);
        dot.scaling.setAll(Math.max(0.5, aim.distance) * (gaze.hit ? 1 : 1.6));
      }
      if (pinched && !touching) {
        if (atlas.open) {
          atlas.select(gazeRay);
          return;
        }
        // Consume a stop before considering anything under the gaze dot.
        if (autoWalk) {
          autoWalk = false;
          return;
        }
        const name = gaze.pickedMesh?.name;
        const passage =
          gaze.hit &&
          ((doorway && name === 'door' + doorway.slot) ||
            (name.startsWith('door') && isFlight(view.slots[Number(name.slice(4))])));
        if (floor?.hit || passage) {
          reverse = pinched.handedness === 'left';
          autoWalk = true;
        } else if (gaze.hit) {
          choose(name);
          return;
        }
      }
      if (autoWalk) {
        const yaw = live ? avatar.heading : undefined;
        const sign = reverse ? -1 : 1;
        const { x, z } =
          yaw === undefined ? gazeRay.direction : { x: sign * Math.sin(yaw), z: sign * Math.cos(yaw) };
        const horizontal = Math.hypot(x, z);
        if (horizontal > 0.15) {
          const step = (Math.min(0.05, engine.getDeltaTime() / 1000) * 1.35) / horizontal;
          walk(head, x * step, z * step);
        }
      }
      for (const controller of xr.input.controllers) {
        if (controller.inputSource.hand) continue;
        const buttons = controller.inputSource.gamepad?.buttons;
        if (!buttons) continue;
        const eye = xr.baseExperience.camera;
        const trigger = !!buttons[0]?.pressed,
          face = !!buttons[4]?.pressed,
          map = !!buttons[5]?.pressed;
        const previous = held.get(controller) || {};
        held.set(controller, { trigger, face, map });
        if (live && map && !previous.map) {
          toggleMap();
          continue;
        }
        if (atlas.open) {
          if (face && !previous.face) atlas.select(eye.getForwardRay());
          else if (trigger && !previous.trigger) {
            controller.getWorldPointerRayToRef(ray);
            atlas.select(ray);
          }
          continue;
        }
        const axes = controller.inputSource.gamepad.axes;
        const h = axes[2] || 0,
          v = axes[3] || 0;
        if (controller.inputSource.handedness === 'left' && Math.hypot(h, v) > 0.18) {
          const forward = eye.getForwardRay().direction;
          const ang = (live ? avatar.heading : undefined) ?? Math.atan2(forward.x, forward.z);
          const step = Math.min(0.05, engine.getDeltaTime() / 1000) * 1.75;
          walk(
            eye.position,
            (h * Math.cos(ang) - v * Math.sin(ang)) * step,
            (-h * Math.sin(ang) - v * Math.cos(ang)) * step,
          );
        } else if (controller.inputSource.handedness === 'right') {
          if (!turned && Math.abs(h) > 0.72) {
            const angle = (Math.sign(h) * Math.PI) / 6;
            const rotation = B.Quaternion.RotationYawPitchRoll(angle, 0, 0);
            if (live && avatar.heading !== undefined) {
              avatar.turn(angle);
              rotation.multiplyToRef(eye.rotationQuaternion, eye.rotationQuaternion);
            } else eye.rotationQuaternion.multiplyInPlace(rotation);
            turned = true;
          }
          if (Math.abs(h) < 0.3) turned = false;
        }

        if (
          !lift &&
          hall.pet &&
          BABYLON.Vector3.Distance(head, hall.pet.head.getAbsolutePosition()) < 3.2 &&
          stroke(controller)
        )
          continue;
        if (face && !previous.face && gaze.hit) choose(gaze.pickedMesh.name);
        else if (trigger && !previous.trigger) {
          controller.getWorldPointerRayToRef(ray);
          const target = aimed(ray);
          if (target.hit) choose(target.pickedMesh.name);
          else {
            const landing = scene.pickWithRay(ray, (m) => floors.includes(m));
            if (landing.hit) {
              const p = eye.position,
                q = landing.pickedPoint;
              // A landing extends through the doorway to join both walkable floors.
              // A controller teleport must stop short of a closed leaf.
              if (live && !lift && doorway?.slot !== direction(q.x, q.z)) {
                const limit = view.radius + passageLength(view.slots[direction(q.x, q.z)]) - 0.75;
                q.x = B.Scalar.Clamp(q.x, -limit, limit);
                q.z = B.Scalar.Clamp(q.z, -limit, limit);
              }
              for (let i = 1; i <= 80; i++)
                if (!inside(p.x + ((q.x - p.x) * i) / 80, p.z + ((q.z - p.z) * i) / 80)) return;
              p.y += atFloor(q) - previousFloor;
              previousFloor = atFloor(q);
              lastPosition = null;
              p.x = q.x;
              p.z = q.z;
            }
          }
        }
      }
    });
    xr.baseExperience.onStateChangedObservable.add((state) => {
      if (state === B.WebXRState.IN_XR) {
        previousFloor = 0;
        autoWalk = false;
        immersive = true;
        const session = xr.baseExperience.sessionManager.session;
        session?.addEventListener('visibilitychange', () => {
          if (session.visibilityState !== 'visible') autoWalk = false;
          if (session.visibilityState === 'hidden') party?.chat.stop();
        });
        refresh();
      }
      if (state === B.WebXRState.NOT_IN_XR) {
        autoWalk = false;
        immersive = false;
        if (live) avatar.resetHeading();
        for (const hand of hands.values()) hand.hide();
        if (live) atlas.close();
        dot.setEnabled(false);
        resize();
        refresh();
      }
    });
    $('vr').hidden = false;
    $('vr').onclick = async () => {
      try {
        await xr.baseExperience.enterXRAsync('immersive-vr', 'local-floor', xr.renderTarget, {
          optionalFeatures: ['hand-tracking'],
        });
      } catch (e) {
        show('Babel', 'Could not enter VR', String(e), [['Continue in 3D', () => {}]]);
      }
    };
  }
}
start().catch((e) => {
  console.error(e);
  if (!$('loading').hidden)
    $('loading').textContent = 'Babel could not start. Enable WebGL and reload. ' + e.message;
});
