import { footsteps } from './steps.js';
import { tower } from './stairs.js';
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
  const building = tower(await load('../atlas/data/tower.json'), id);
  let floor = building.floor;
  if (floor.d === 0) $('hint').textContent = 'Blue stairs to Tango · Red stairs to Puppy';
  if (id === puppy) $('hint').textContent = 'Stairs to Dog on your right · Paw prints to Pug';
  const glosses = [];
  await Promise.all(
    building.levels.map(async (level) => {
      glosses[level.d] ??= load('../atlas/data/' + level.d + '.json');
      level.gloss = await glosses[level.d];
    }),
  );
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
  const halls = building.levels.map((level) => architecture(scene, level, level.gloss, mat));
  const stepSound = footsteps();
  function updateHalls(p) {
    const music = floor.d === 0 ? p.x < floor.origin.cx : floor.music;
    for (const [i, hall] of halls.entries()) {
      const level = building.levels[i];
      hall.update(p, level === floor, level.d === 0 || level.music === music, floor.d === 0);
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
    if (mode === 'map') {
      if (
        floor.route.length &&
        Math.hypot(eye().position.x - floor.route[0][0], eye().position.z - floor.route[0][1]) < 24
      )
        line('The stairs on the east side lead up to Dog. The gold trail stays on level 9.');
      drawMap($('plan'), floor, eye().position, heading, mapRange);
    } else if (mode === 'help') {
      line('A walk through Babel', 'h2');
      if (building.flights)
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
  $('move').onclick = () => walk(!auto);
  $('map').onclick = $('compass').onclick = () => modal('map');
  $('title').onclick = () => modal('room');
  $('help').onclick = () => modal('help');
  $('reset').onclick = () => {
    sheet.close();
    building.reset();
    floor = building.floor;
    title(floor.origin);
    camera.position.set(0, building.height + 1.58, -Math.min(2.42, floor.origin.h * 0.36));
    camera.rotation.setAll(0);
    camera.rotationQuaternion = null;
    heading = 0;
  };
  for (const [name, k] of [
    ['in', 0.67],
    ['out', 1.5],
  ])
    $(name).onclick = () => {
      mapRange = Math.max(6, Math.min(65, mapRange * k));
      drawMap($('plan'), floor, eye().position, heading, mapRange);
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
    if (drag.d < 7) walk(!auto);
    drag = null;
  };
  world.onpointercancel = () => {
    drag = null;
    stop();
  };
  window.onkeydown = (e) => {
    if (live || e.repeat) return;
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
  function toggleChart() {
    stop();
    if (chart) {
      chart.dispose(false, true);
      chart = null;
      return;
    }
    const tex = new B.DynamicTexture('Plan', { width: 1000, height: 800 }, scene, false);
    const buf = document.createElement('canvas');
    buf.width = 1000;
    buf.height = 800;
    drawMap(buf, floor, eye().position, heading, mapRange);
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
  }
  function headset() {
    let f = 0,
      s = 0,
      tracking = false,
      pinches = 0,
      started = false;
    const manager = xr.baseExperience.sessionManager;
    const sources = Array.from(manager.session.inputSources);
    for (const [src, hand] of hands)
      if (!sources.includes(src)) {
        hand.dispose();
        hands.delete(src);
      }
    for (const src of sources) {
      if (src.hand) {
        if (!hands.has(src)) hands.set(src, trackedHand(scene, src));
        const state = hands.get(src).update(manager, !!chart, halls[0].stroke);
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
        if (src.handedness === 'left') {
          s = Math.abs(x) > 0.16 ? x : 0;
          f = Math.abs(y) > 0.16 ? -y : 0;
        } else if (!chart && Math.abs(x) > 0.65 && !prev.turned) turn(Math.sign(x));
        latches.set(src, { press, turned: Math.abs(x) > 0.45 });
      }
    }
    if (started) {
      if (pinches === 2) toggleChart();
      else if (!chart) walk(!auto);
    }
    if (!tracking) walk(false);
    return [f, s];
  }
  function frame() {
    const cam = eye(),
      p = cam.position,
      dt = Math.min(0.06, engine.getDeltaTime() / 1000);
    let forward = axis('KeyW', 'KeyS') + axis('ArrowUp', 'ArrowDown'),
      side = axis('KeyD', 'KeyA');
    if (live) [forward, side] = headset();
    else camera.rotation.y += axis('ArrowRight', 'ArrowLeft') * dt * 1.7;
    heading = live ? cam.rotationQuaternion.toEulerAngles().y : camera.rotation.y;
    if (!sheet.open && !chart) {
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
          const mid = up ? f.top + f.dir * (floor.d === 8 ? 1.06 : 0.8) : f.foot - f.dir * 0.8;
          const sign = up ? f.dir : -f.dir;
          if (Math.abs(p.x - f.x) < 0.91 && (z - mid) * sign < 0 && (p.z - mid) * sign >= 0) walk(false);
        }
      }
      stepSound(Math.hypot(x - p.x, z - p.z, building.height - previous), !!room && !building.flight);
      if (auto && dt > 0 && Math.hypot(x - p.x, z - p.z) < step * 0.08) walk(false);
    }
    updateHalls(p);
    const next = floor.inside(p.x, p.z);
    if (next !== room) title(next);
    if (!live && performance.now() - stamp > 60) {
      stamp = performance.now();
      drawMap($('mini'), floor, p, heading, 11, true);
    }
  }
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
        xr.baseExperience.camera.position.y += building.height;
        stop();
      }
      if (state === B.WebXRState.NOT_IN_XR) {
        live = false;
        stop();
        if (chart) toggleChart();
        for (const h of hands.values()) h.dispose();
        hands.clear();
        latches.clear();
        camera.position.y = 1.58 + building.height;
        camera.rotationQuaternion = null;
        camera.rotation.set(0, heading, 0);
      }
    });
    $('vr').hidden = false;
    $('vr').onclick = async () => {
      stop();
      try {
        await xr.baseExperience.enterXRAsync('immersive-vr', 'local-floor', xr.renderTarget, {
          optionalFeatures: ['hand-tracking'],
        });
      } catch (e) {
        alert('Could not enter VR. ' + e.message);
      }
    };
  }
}
start().catch((e) => {
  console.error(e);
  $('loading').textContent = 'Could not open this room. ' + e.message;
});
