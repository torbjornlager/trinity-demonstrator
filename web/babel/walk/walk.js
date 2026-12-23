import { recliningView } from './recline.js';
import { atriumMotion, plan } from './atrium.js';
import { canopy } from './district.js';
import { arcade } from './arcade.js';
import { footsteps } from './steps.js';
import { choices, listRoutes, routePage } from './choices.js';
import { tower, directory, generate } from './stairs.js';
import { puppy } from './floor.js';
import { architecture, galleryMaterial } from './art.js';
import { drawMap } from './map.js';
import { trackedHand } from '../gallery/hands.js';
const B = BABYLON,
  $ = (s) => document.getElementById(s);
const world = $('world'),
  sheet = $('sheet');
const params = new URLSearchParams(location.search);
async function load(url) {
  const r = await fetch(url);
  if (!r.ok) throw Error('Could not read the tower plan');
  return r.json();
}
async function start() {
  const id = Number(params.get('room')) || puppy;
  const data = await load('../atlas/data/tower.json'),
    nouns = directory(data);
  let building = tower(data, id);
  let floor = building.floor;
  if (floor.d === 0) $('hint').textContent = 'Blue stairs to Tango · Red stairs to Puppy';
  if (id === puppy) $('hint').textContent = 'Stairs to Dog on your right · Paw prints to Pug';
  const glosses = [];
  async function prepare(building) {
    await Promise.all(
      building.levels.map(async (level) => {
        glosses[level.d] ??= load('../atlas/data/' + level.d + '.json').catch((e) => {
          delete glosses[level.d];
          throw e;
        });
        level.gloss = await glosses[level.d];
      }),
    );
  }
  await prepare(building);
  await Promise.all(['24px Babel', '24px Source'].map((font) => document.fonts.load(font)));
  const engine = new B.Engine(world, true, { stencil: true });
  const scene = new B.Scene(engine);
  scene.fogMode = B.Scene.FOGMODE_LINEAR;
  scene.fogStart = 8;
  scene.fogEnd = 22;
  scene.fogColor = new B.Color3(0.16, 0.18, 0.18);
  scene.clearColor = new B.Color4(0.16, 0.18, 0.18, 1);
  scene.skipPointerMovePicking = true;
  const camera = new B.FreeCamera(
    'Visitor',
    new B.Vector3(0, building.height + 1.58, -Math.min(2.42, floor.origin.h * 0.36)),
    scene,
  );
  camera.minZ = 0.03;
  camera.maxZ = 45;
  camera.fov = 1.18;
  camera.inputs.clear();
  const mat = galleryMaterial(scene);
  const buildHalls = () => building.levels.map((level) => architecture(scene, level, level.gloss, mat));
  let atrium,
    view,
    saved,
    originId = id;
  let halls = buildHalls(),
    busy = false,
    notice;
  async function replace(next, reset = false) {
    if (busy) return;
    busy = true;
    stop();
    try {
      await prepare(next);
      const p = eye().position;
      if (reset) {
        const eyeHeight = live ? p.y - (atrium?.height ?? building.height) : 1.58;
        if (atrium) leave(false);
        p.set(0, next.height + eyeHeight, -Math.min(2.42, next.start.origin.h * 0.36));
        originId = next.start.origin.id;
      } else p.y += next.height - building.height;
      for (const hall of halls) hall.dispose();
      building = next;
      floor = building.floor;
      halls = buildHalls();
      title(floor.origin);
      updateHalls(p);
      if (chart) toggleChart();
      sheet.close();
      if (reset) {
        camera.rotation.setAll(0);
        camera.rotationQuaternion = null;
        heading = 0;
      } else {
        const f = next.flight || next.flights[0];
        const destination = f.low === floor ? '↑ ' + f.parent.name : '↓ ' + f.child.name;
        $('hint').textContent =
          destination + ' · ' + (f.x > floor.origin.cx ? 'East' : 'West') + ' side of the room';
        $('hint').hidden = false;
      }
    } finally {
      busy = false;
    }
  }
  async function choose(target) {
    if (busy || !room || building.flight) return;
    try {
      await replace(generate(data, nouns, room, target, eye().position));
    } catch (e) {
      if (chart) message(e.message);
      else notice.textContent = e.message;
    }
  }
  const stepSound = footsteps();
  function updateHalls(p) {
    const music = floor.d === 0 ? p.x < floor.origin.cx : floor.music;
    for (const [i, hall] of halls.entries()) {
      const level = building.levels[i];
      hall.update(
        p,
        level === floor,
        level.music === undefined || level.d === 0 || level.music === music,
        floor.d === 0,
      );
    }
  }
  updateHalls(camera.position);
  let xr,
    live = false,
    auto = false,
    room = null,
    last = floor.origin,
    mapRange = 16,
    heading = 0,
    stamp = 0,
    chart = null;
  const keys = new Set();
  let levelText;
  const recliner = recliningView(B, scene);
  let reclining = false,
    entryYaw = 0;
  const ground = () => atrium?.height ?? building.height;
  const eye = () => (live ? xr.baseExperience.camera : camera);
  const stop = () => {
    keys.clear();
    walk(false);
  };
  const walk = (v) => {
    if (v) $('hint').hidden = true;
    auto = v;
    $('move').textContent = auto ? '■ Stop' : '▶ Walk';
    $('move').classList.toggle('on', auto);
  };
  function title(r) {
    levelText = 'LEVEL ' + String(floor.d).padStart(2, '0');
    room = r;
    if (r) last = r;
    $('name').textContent = r ? r.name : 'Gallery passage';
    $('level').textContent = levelText + '  ·  ' + (r ? 'ROOM ' + r.id : 'CORRIDOR');
    $('atlas').href = '../atlas/?room=' + last.id;
  }
  title(last);
  function hint(text) {
    $('hint').textContent = text;
    $('hint').hidden = false;
  }
  function atmosphere(open) {
    scene.fogStart = open ? 14 : 8;
    scene.fogEnd = open ? 82 : 22;
    scene.fogColor = open ? new B.Color3(0.16, 0.26, 0.38) : new B.Color3(0.16, 0.18, 0.18);
    camera.maxZ = open ? 170 : 45;
    if (xr) xr.baseExperience.camera.maxZ = camera.maxZ;
    $('move').disabled = false;
    $('stairs').hidden = open;
    $('atrium').textContent = open ? 'Return' : 'Atrium';
    $('hint').hidden = true;
  }
  function enter(crown = false) {
    stop();
    if (chart) toggleChart();
    const cam = eye(),
      p = cam.position;
    saved = { x: p.x, z: p.z, rotation: camera.rotation.clone(), range: mapRange };
    for (const hall of halls) hall.dispose();
    halls = [];
    atrium = atriumMotion(crown);
    view = arcade(scene, nouns, atrium);
    atmosphere(true);
    mapRange = 48;
    p.set(0, p.y - building.height, -5.7);
    if (!live) camera.rotation.set(-0.19, 0, 0);
    $('name').textContent = 'Grand Atrium';
    $('level').textContent = 'BABEL  ·  PLAZA';
    if (crown === 'train') {
      p.set(113, p.y + 32, 169);
      if (!live) camera.rotation.set(0, 0, 0);
      hint('Walk into the train to depart for Technology');
    } else if (crown === 'river') {
      p.set(23.5, p.y + 32, 161);
      if (!live) camera.rotation.set(0, Math.PI / 2, 0);
      hint('Walk onto the boat to sail to Geography');
    } else if (crown === 'canopy') {
      p.set(canopy.x, p.y + canopy.y, 115);
      if (!live) camera.rotation.set(-0.12, 0, 0);
      hint('Natural History ahead · Mind behind you');
    } else if (crown === 'bridge') {
      p.set(0, p.y + 24, 56);
      if (!live) camera.rotation.set(-0.12, 0, 0);
      hint('Walk straight to Mind · Turquoise lifts lead underground');
    } else if (crown) {
      const a = Math.PI / 8;
      p.set(-38 * Math.sin(a), p.y + 12, -38 * Math.cos(a));
      if (!live) camera.rotation.set(-0.12, a, 0);
      hint('Walk straight ahead to climb the Skywalk');
    } else hint('Walk onto a lift or through a glowing arch');
  }
  function leave(restore = true) {
    stop();
    if (chart) toggleChart();
    const p = eye().position;
    if (restore) {
      p.set(saved.x, p.y - atrium.height + building.height, saved.z);
      camera.rotation.copyFrom(saved.rotation);
      halls = buildHalls();
      updateHalls(p);
      title(room);
    }
    view.dispose();
    view = atrium = null;
    mapRange = saved.range;
    atmosphere(false);
  }
  function toggleAtrium() {
    if (!busy) {
      if (atrium) leave();
      else enter();
    }
  }
  $('atrium').onclick = toggleAtrium;
  function map(canvas, small = false) {
    if (atrium) plan(canvas, nouns, eye().position, heading, mapRange, small, atrium.height);
    else drawMap(canvas, floor, eye().position, heading, small ? 11 : mapRange, small);
  }
  function modal(mode) {
    stop();
    $('heading').textContent =
      levelText + '   /   ' + (mode === 'help' ? 'How to walk' : mode === 'map' ? 'Floor plan' : 'Room');
    $('chart').hidden = mode !== 'map';
    const box = $('copy');
    box.replaceChildren();
    function line(text, tag = 'p') {
      const e = document.createElement(tag);
      e.textContent = text;
      box.append(e);
    }
    if (mode === 'help' && !$('recline').hidden)
      line(
        'Recline enters VR at a standing eye height. Rest your head during the countdown. Press X to level the view again. Flick the right stick up or down to tilt, left or right to turn. Exit VR and choose Enter VR to play upright.',
      );
    if (atrium) {
      $('heading').textContent = 'BABEL   /   GRAND ATRIUM';
      line('Abstraction, Mind & Natural History', 'h2');
      line(
        'Turn right just inside Mind’s reading room and climb the green staircase. Cross the canopy bridge at 32 metres and follow the path around the tree. Between Fern and Butterfly, walk onto the ferry to Geography. Board the train between Island and River for Technology.',
      );
      line(
        'The bridge to Mind leaves the north side of the Skywalk. Follow the runner into the library. Take the lift on the east side at either end to reach the underground passage. Step off towards the west.',
      );
      line(
        'At the Crown, walk inward between the mint rails to the Skywalk. The violet stairs lead to Eight Gates. Keep walking to follow the curve, or stop and turn around to go back.',
      );
      line(
        'Walk into a glowing arch to enter its WordNet room. Gold paths are stairs. The turquoise lifts come when you approach. Step onto the illuminated circle and wait, then continue across the bridge.',
      );
      line(
        'Return takes you back to your previous room. In VR, open the map and select the bottom bar to switch spaces.',
      );
      if (mode === 'map') map($('plan'));
    } else if (mode === 'stairs') {
      const rows = choices(nouns, room.id);
      line('Stairs from ' + room.name, 'h2');
      line(
        'Choose a destination to replace the current stairs. Walk up ↑ to a broader word or down ↓ to a more specific one.',
      );
      notice = listRoutes(box, rows, choose);
    } else if (mode === 'map') {
      if (
        !building.flights?.[0]?.generated &&
        floor.route.length &&
        Math.hypot(eye().position.x - floor.route[0][0], eye().position.z - floor.route[0][1]) < 24
      )
        line('The stairs on the east side lead up to Dog. The gold trail stays on level 9.');
      map($('plan'));
    } else if (mode === 'help') {
      line('A walk through Babel', 'h2');
      line(
        'Select Atrium for the open galleries. In VR, open the map, look at Enter Grand Atrium and pinch or press the trigger.',
      );
      line(
        'Choose Stairs (R) in any room to build a two-way staircase. In VR, open the map and pinch once or press the trigger. Look at a choice and pinch or press again. Start again restores the original routes.',
      );
      if (building.flights && !building.flights[0].generated)
        line(
          'In Puppy or Pug, climb the stairs along the east wall to Dog. In Dog, take the opposite wall’s stairs to Domestic Animal. Follow the up arrows across each landing to Entity. Going straight across Dog leads back down. At Entity, cross to Abstraction and follow the blue stairs down to Tango.',
        );
      if (floor.route.length)
        line(
          'Follow the paw prints from Puppy to Pug. The dashed gold line on the map shows the same route.',
        );
      line(
        'Drag to look. Tap once to walk and again to stop, or use WASD and the arrow keys. All entrances face north. The gold-rimmed arch is open. Follow the lanes around the buildings to reach the next entrance.',
      );
      line(
        'M opens the floor plan. The red arrow is you. Select the room name for its definition. Use the noun atlas to begin a walk in a different room.',
      );
      line(
        'Quest: left stick to walk, right stick to turn. B or Y opens the map. With tracked hands, pinch thumb and index finger to walk or stop. Pinch thumb and middle finger to turn. Pinch both index fingers together to toggle the map.',
      );
    } else {
      line(last.name, 'h2');
      if (!room) line('Last room visited');
      line(floor.gloss[last.i]);
      if (last.names.length > 1) line(last.names.join(' · '));
    }
    sheet.showModal();
  }
  $('close').onclick = () => sheet.close();
  $('stairs').onclick = () => modal('stairs');
  $('move').onclick = () => walk(!auto);
  $('map').onclick = $('compass').onclick = () => modal('map');
  $('title').onclick = () => modal('room');
  $('help').onclick = () => modal('help');
  $('reset').onclick = async () => {
    await replace(tower(data, originId), true);
    $('hint').hidden = true;
  };
  for (const [name, k] of [
    ['in', 0.67],
    ['out', 1.5],
  ])
    $(name).onclick = () => {
      mapRange = Math.max(6, Math.min(atrium ? 190 : 65, mapRange * k));
      map($('plan'));
    };
  let drag = null;
  world.onpointerdown = (e) => {
    if (live || drag) return;
    world.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0 };
  };
  world.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.d += Math.abs(dx) + Math.abs(dy);
    camera.rotation.y += dx * 0.005;
    camera.rotation.x = Math.max(-1.3, Math.min(1.3, camera.rotation.x + dy * 0.004));
  };
  world.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return;
    if (drag.d < 7 && !atrium?.riding) walk(!auto);
    drag = null;
  };
  world.onpointercancel = () => {
    drag = null;
    stop();
  };
  window.onkeydown = (e) => {
    if (live || e.repeat || e.target.tagName === 'INPUT') return;
    if (e.code === 'KeyR' && !atrium && !sheet.open && !$('stairs').disabled) {
      modal('stairs');
      return;
    }
    if (e.code === 'KeyM') {
      sheet.open ? sheet.close() : modal('map');
      return;
    }
    if (sheet.open) return;
    if (e.code === 'Escape') stop();
    if (/^(Key[WASD]|Arrow)/.test(e.code)) {
      e.preventDefault();
      $('hint').hidden = true;
      walk(false);
      keys.add(e.code);
    }
  };
  window.onkeyup = (e) => keys.delete(e.code);
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', stop);
  const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  const hands = new Map(),
    latches = new Map();
  function turn(dir) {
    const q = eye().rotationQuaternion;
    B.Quaternion.RotationYawPitchRoll((dir * Math.PI) / 6, 0, 0).multiplyToRef(q, q);
  }
  let panelAction, marker;
  function message(text) {
    const tex = chart.material.emissiveTexture,
      c = tex.getContext();
    c.fillStyle = '#10242c';
    c.fillRect(0, 0, 1000, 96);
    c.fillStyle = '#ffd38b';
    c.textAlign = 'center';
    c.font = '34px Source';
    c.fillText(text, 500, 53, 950);
    tex.update();
  }
  function showRoutes(rows, back) {
    const tex = chart.material.emissiveTexture;
    panelAction = routePage(tex.getContext(), rows, back, (group) => {
      if (group.length === 1) choose(group[0].noun.id);
      else showRoutes(group, () => showRoutes(rows, back));
    });
    marker.setEnabled(true);
    tex.update();
  }
  function aim(select) {
    if (!chart || !panelAction || busy) return;
    const cam = eye(),
      inverse = chart.computeWorldMatrix(true).clone().invert();
    const o = B.Vector3.TransformCoordinates(cam.position, inverse);
    const v = B.Vector3.TransformNormal(cam.getForwardRay().direction, inverse);
    const t = -o.z / v.z;
    const x = o.x + t * v.x,
      y = o.y + t * v.y;
    const hit = t > 0 && Math.abs(x) < 0.775 && Math.abs(y) < 0.62;
    marker.setEnabled(hit);
    if (!hit) return;
    marker.position.set(x, y, -0.01);
    if (select) panelAction(500 + (x * 1000) / 1.55, 400 - (y * 800) / 1.24);
  }
  function toggleChart() {
    stop();
    if (chart) {
      marker.dispose(false, true);
      panelAction = null;
      chart.dispose(false, true);
      chart = null;
      return;
    }
    const tex = new B.DynamicTexture('Plan', { width: 1000, height: 800 }, scene, false);
    const buf = document.createElement('canvas');
    buf.width = 1000;
    buf.height = 800;
    map(buf);
    tex.getContext().drawImage(buf, 0, 0);
    tex.update();
    chart = B.MeshBuilder.CreatePlane('Atlas', { width: 1.55, height: 1.24 }, scene);
    const m = new B.StandardMaterial('Atlas', scene);
    m.disableLighting = true;
    m.emissiveTexture = tex;
    m.backFaceCulling = false;
    chart.material = m;
    chart.renderingGroupId = 2;
    chart.isPickable = false;
    const cam = eye();
    chart.position.copyFrom(cam.getForwardRay().direction.scale(1.65).add(cam.position));
    chart.rotationQuaternion = cam.rotationQuaternion.clone();
    marker = B.MeshBuilder.CreateSphere('Selection', { diameter: 0.023, segments: 6 }, scene);
    marker.material = new B.StandardMaterial('Gold', scene);
    marker.material.emissiveColor = new B.Color3(1, 0.68, 0.18);
    marker.renderingGroupId = 3;
    marker.parent = chart;
    marker.setEnabled(false);
    const c = tex.getContext();
    c.fillStyle = '#15394b';
    c.fillRect(0, 700, 1000, 100);
    c.fillStyle = '#ffda91';
    c.font = '38px Source';
    c.textAlign = 'center';
    c.fillText(atrium ? 'Return to room' : 'Enter Grand Atrium', 500, 765);
    if (atrium && eye().position.z >= 94) message('Mint path  ·  Natural History north of Mind');
    else if (atrium && eye().position.z > 46)
      message('Bridge at 24 m   ·   Lifts on east side   ·   Passage at −6 m');
    else if (atrium) message('Gold stairs   ·   Turquoise lifts   ·   Mint and violet curves');
    else if (room && !building.flight)
      message('Stairs from ' + room.name + '   ·   Pinch or press trigger');
    else message('Enter a room to choose stairs');
    panelAction = (x, y) => {
      if (y >= 700) toggleAtrium();
      else if (room && !building.flight && !atrium) showRoutes(choices(nouns, room.id), toggleChart);
    };
  }
  function headset() {
    let f = 0,
      s = 0,
      tracking = false,
      pinches = 0,
      trigger = false,
      started = false;
    const manager = xr.baseExperience.sessionManager;
    if (reclining && recliner.tick(eye(), ground())) return [0, 0];
    const sources = Array.from(manager.session.inputSources);
    for (const [src, hand] of hands)
      if (!sources.includes(src)) {
        hand.dispose();
        hands.delete(src);
      }
    for (const src of sources) {
      if (src.hand) {
        if (!hands.has(src)) hands.set(src, trackedHand(scene, src));
        const state = hands
          .get(src)
          .update(
            manager,
            !!chart,
            halls.find((h, i) => building.levels[i].d === 9 && building.levels[i] === floor)?.stroke,
          );
        if (!state) continue;
        tracking = true;
        if (state.pinch) pinches++;
        if (state.start && !state.touch) started = true;
        if (state.turn && !chart) turn(state.turn);
      } else if (src.gamepad) {
        const { axes, buttons } = src.gamepad;
        const x = axes[2] ?? axes[0] ?? 0,
          y = axes[3] ?? axes[1] ?? 0;
        const press = buttons[5]?.pressed,
          prev = latches.get(src) || {};
        if (press && !prev.press) toggleChart();
        const left = src.handedness === 'left';
        const center = reclining && left && buttons[4]?.pressed;
        if (center && !prev.center) {
          if (chart) toggleChart();
          stop();
          waitForNeutral = true;
          recliner.level(eye(), ground(), heading);
        }
        const click = buttons[0]?.pressed || (!(reclining && left) && buttons[4]?.pressed);
        if (click && !prev.click) trigger = true;
        if (src.handedness === 'left') {
          s = Math.abs(x) > 0.16 ? x : 0;
          f = Math.abs(y) > 0.16 ? -y : 0;
        } else if (!chart && !prev.turned) {
          if (reclining && Math.abs(y) > 0.65 && Math.abs(y) > Math.abs(x))
            recliner.tilt(eye(), Math.sign(y));
          else if (Math.abs(x) > 0.65) turn(Math.sign(x));
        }
        latches.set(src, {
          click,
          press,
          center,
          turned: Math.abs(x) > 0.45 || (reclining && Math.abs(y) > 0.45),
        });
      }
    }
    if (started) {
      if (pinches === 2) toggleChart();
      else if (!chart && !atrium?.riding) walk(!auto);
    }
    if (chart) {
      const select = trigger || (started && pinches === 1);
      if (panelAction) aim(select);
      else if (select && room && !building.flight) showRoutes(choices(nouns, room.id), toggleChart);
    }
    if (!tracking) walk(false);
    return [f, s];
  }
  let waitForNeutral = false;
  function frame() {
    const cam = eye(),
      p = cam.position,
      dt = Math.min(0.06, engine.getDeltaTime() / 1000);
    let forward = axis('KeyW', 'KeyS') + axis('ArrowUp', 'ArrowDown'),
      side = axis('KeyD', 'KeyA');
    if (live) [forward, side] = headset();
    else camera.rotation.y += axis('ArrowRight', 'ArrowLeft') * dt * 1.7;
    heading = live ? cam.rotationQuaternion.toEulerAngles().y : camera.rotation.y;
    if (waitForNeutral) {
      if (!live || (!forward && !side)) waitForNeutral = false;
      else forward = side = 0;
    }
    if (atrium) {
      const prev = atrium.height,
        descending = atrium.curve?.sign === -1,
        x = p.x,
        z = p.z;
      if (!busy && !sheet.open && !chart) {
        if (auto) forward = 1;
        const speed = (3.35 * dt) / Math.max(1, Math.hypot(forward, side)),
          cs = Math.cos(heading),
          sn = Math.sin(heading);
        const event = atrium.move(
          p,
          (forward * sn + side * cs) * speed,
          (forward * cs - side * sn) * speed,
          dt,
          true,
        );
        if (!live) camera.rotation.y += atrium.turn;
        if (event === 'landing') {
          waitForNeutral = live && !auto;
          stop();
          hint(
            atrium.height === 36
              ? 'Eight Gates · Walk through a domain arch'
              : atrium.height === 24
                ? descending
                  ? 'Skywalk · Follow the mint stairs to the Crown'
                  : 'Skywalk · Follow the violet trail to Eight Gates'
                : 'Crown · Follow the gold stairs to the gallery',
          );
        }
        p.y += atrium.height - prev;
        const distance = Math.hypot(p.x - x, p.z - z);
        if (event === 'rail' || event === 'station') {
          stop();
          waitForNeutral = live;
          $('move').disabled = atrium.riding;
          stepSound.chime(event === 'rail');
          hint(
            event === 'rail'
              ? 'Express · ' + (p.z < 225 ? 'Technology' : 'Geography')
              : 'Walk onto the platform · Board again to return',
          );
        }
        if (atrium.link.train.running) stepSound.rail(atrium.link.train);
        if (event === 'sail' || event === 'moored') {
          stop();
          waitForNeutral = live;
          $('move').disabled = atrium.riding;
          hint(
            event === 'sail'
              ? 'Under way · Look around as you sail'
              : 'Step ashore · Board again to return',
          );
        }
        if (
          !atrium.link.train.running &&
          event !== 'station' &&
          !atrium.link.boat.sailing &&
          event !== 'moored'
        )
          stepSound(distance, false);
        if (event === 'depart' || event === 'arrived') {
          if (atrium.link.moving || p.z > 48) waitForNeutral = live && !auto;
          stop();
          $('move').disabled = atrium.riding;
          stepSound.chime(event === 'depart');
          hint(
            event === 'depart'
              ? 'Lift moving'
              : p.z > 48
                ? 'Turn around and walk out of the lift'
                : 'Walk straight off the lift',
          );
        }
        if (auto && Math.abs(p.x - canopy.x) < 1.4 && z > 92 && p.z <= 92) {
          walk(false);
          hint('Turn right to return to the red runner');
        }
        if (auto && distance < 0.05 * speed) walk(false);
        if (typeof event === 'number') {
          stop();
          hint('Opening ' + nouns.get(event).name + '…');
          replace(tower(data, event), true).catch((e) => {
            hint(e.message);
          });
          return;
        }
      }
      view.update();
      const crossing = p.z > 46 && (atrium.height === 24 || atrium.height < 0 || atrium.link.moving);
      const garden = p.z >= 94 && atrium.height > 24;
      const river = garden && p.x >= 26;
      const rail = river && p.z >= 177;
      $('name').textContent = rail
        ? p.z >= 273
          ? 'Technology'
          : 'Mountain Express'
        : river
          ? p.x >= 98
            ? 'Geography'
            : p.x <= 31
              ? 'Natural History'
              : 'River crossing'
          : garden
            ? p.z >= 144
              ? 'Natural History'
              : p.z >= 112
                ? 'Canopy bridge'
                : 'Mind'
            : crossing
              ? atrium.link.moving
                ? 'Passage lift'
                : atrium.height < 0
                  ? 'Underground passage'
                  : p.z >= 80
                    ? 'Mind'
                    : p.z > 55
                      ? 'High bridge'
                      : 'Abstraction'
              : 'Grand Atrium';
      $('level').textContent = rail
        ? p.z >= 273
          ? 'ENGINE HALL  ·  32 M'
          : atrium.link.train.running
            ? 'RAILWAY TUNNEL'
            : 'STATION'
        : river
          ? p.x >= 98
            ? 'RELIEF COURT  ·  32 M'
            : atrium.link.boat.sailing
              ? 'RIVER FERRY'
              : 'FERRY LANDING'
          : garden
            ? p.z >= 144
              ? 'CONSERVATORY  ·  32 M'
              : p.z >= 108
                ? 'CANOPY  ·  32 M'
                : 'CANOPY STAIRS'
            : crossing
              ? atrium.link.moving
                ? 'BABEL  ·  LIFT'
                : atrium.height < 0
                  ? 'BABEL  ·  −6 M'
                  : p.z > 89
                    ? 'READING ROOM  ·  24 M'
                    : 'SKYWALK  ·  24 M'
              : atrium.riding
                ? 'BABEL  ·  LIFT'
                : atrium.curve
                  ? 'BABEL  ·  CURVED STAIRS'
                  : atrium.height === 36
                    ? 'BABEL  ·  EIGHT GATES'
                    : atrium.height === 24
                      ? 'BABEL  ·  SKYWALK'
                      : ['BABEL  ·  PLAZA', 'BABEL  ·  GALLERY', 'BABEL  ·  CROWN'][
                          Math.round(atrium.height / 6)
                        ];
      if (!live && performance.now() - stamp > 60) {
        stamp = performance.now();
        map($('mini'), true);
      }
      return;
    }
    if (!busy && !sheet.open && !chart) {
      if (auto) forward = 1;
      const step = ((building.flight ? 1.52 : 2.1) * dt) / Math.max(1, Math.hypot(forward, side)),
        cs = Math.cos(heading),
        sn = Math.sin(heading);
      const x = p.x,
        z = p.z;
      const previous = building.height;
      building.move(p, (forward * sn + side * cs) * step, (forward * cs - side * sn) * step);
      p.y += building.height - previous;
      floor = building.floor;
      if (auto && floor.flights) {
        for (const f of floor.flights) {
          const up = f.high === floor;
          const mid = up
            ? f.top + f.dir * (floor.d === 8 && !f.generated ? 1.06 : 0.8)
            : f.foot - f.dir * 0.8;
          const sign = up ? f.dir : -f.dir;
          if (Math.abs(p.x - f.x) < 0.91 && (z - mid) * sign < 0 && (p.z - mid) * sign >= 0) walk(false);
        }
      }
      stepSound(Math.hypot(x - p.x, z - p.z, building.height - previous), !!room && !building.flight);
      if (auto && dt > 0 && Math.hypot(x - p.x, z - p.z) < step * 0.08) walk(false);
    }
    updateHalls(p);
    const next = floor.inside(p.x, p.z);
    if (next !== room) {
      title(next);
      $('hint').hidden = true;
    }
    $('stairs').disabled = busy || !room || !!building.flight;
    if (!live && performance.now() - stamp > 60) {
      stamp = performance.now();
      drawMap($('mini'), floor, p, heading, 11, true);
    }
  }
  if (params.has('atrium'))
    enter(
      ['bridge', 'canopy', 'river', 'train'].includes(params.get('atrium'))
        ? params.get('atrium')
        : params.get('atrium') === 'crown',
    );
  scene.onBeforeRenderObservable.add(frame);
  window.addEventListener('resize', () => engine.resize());
  scene.executeWhenReady(() => ($('loading').hidden = true));
  engine.runRenderLoop(() => scene.render());
  if (await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false)) {
    xr = await scene.createDefaultXRExperienceAsync({
      disableDefaultUI: true,
      disableNearInteraction: true,
      disableHandTracking: true,
      disableTeleportation: true,
      disablePointerSelection: true,
      inputOptions: { doNotLoadControllerMeshes: true, disableOnlineControllerRepository: true },
    });
    xr.baseExperience.onStateChangedObservable.add((state) => {
      if (state === B.WebXRState.IN_XR) {
        live = true;
        if (reclining) {
          recliner.begin(entryYaw);
          waitForNeutral = true;
        }
        xr.baseExperience.camera.maxZ = camera.maxZ;
        xr.baseExperience.camera.position.y += atrium?.height ?? building.height;
        stop();
      }
      if (state === B.WebXRState.NOT_IN_XR) {
        live = false;
        recliner.clear();
        reclining = false;
        stop();
        if (chart) toggleChart();
        for (const h of hands.values()) h.dispose();
        hands.clear();
        latches.clear();
        camera.position.y = 1.58 + (atrium?.height ?? building.height);
        camera.rotationQuaternion = null;
        camera.rotation.set(0, heading, 0);
      }
    });
    $('vr').hidden = false;
    $('recline').hidden = false;
    $('vr').onclick = () => enterVR(false);
    $('recline').onclick = () => enterVR(true);
    async function enterVR(useRecline) {
      reclining = useRecline;
      entryYaw = camera.rotation.y;
      stop();
      try {
        await xr.baseExperience.enterXRAsync('immersive-vr', 'local-floor', xr.renderTarget, {
          optionalFeatures: ['hand-tracking'],
        });
      } catch (e) {
        reclining = false;
        recliner.clear();
        alert('Could not enter VR. ' + e.message);
      }
    }
  }
}
start().catch((e) => {
  console.error(e);
  $('loading').textContent = 'Could not open this room. ' + e.message;
});
