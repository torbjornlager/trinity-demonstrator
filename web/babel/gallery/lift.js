import { reachingArm } from './reach.js';
import { speakingMouth } from './expression.js';
import { liftAudio } from './liftAudio.js';
const B = BABYLON;
const title = (name) => name[0].toUpperCase() + name.slice(1);
export function createLift(scene, route, depth, radius, getAudio, caption) {
  const root = new B.TransformNode('Babel carriage', scene);
  root.position.z = radius;
  const audio = liftAudio(scene, root, getAudio);
  const mats = new Map(),
    actions = [],
    leaves = [],
    bands = [],
    lamps = [];
  const dark = '#142527',
    wood = '#542f24',
    brass = '#bf8944',
    gold = '#ffd890',
    ivory = '#ffefd1',
    black = '#0c191a';
  function mat(hex) {
    if (!mats.has(hex)) {
      const m = new B.StandardMaterial('Car ' + hex, scene);
      m.diffuseColor = B.Color3.FromHexString(hex);
      m.specularColor.set(0.12, 0.1, 0.07);
      if (hex === gold || hex === ivory) m.emissiveColor = m.diffuseColor.scale(0.5);
      mats.set(hex, m);
    }
    return mats.get(hex);
  }
  function solid(mesh, x, y, z, color, parent = root) {
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    mesh.material = mat(color);
    mesh.isPickable = false;
    return mesh;
  }
  function box(x, y, z, w, h, d, color, parent) {
    return solid(
      B.MeshBuilder.CreateBox('Car trim', { width: w, height: h, depth: d }, scene),
      x,
      y,
      z,
      color,
      parent,
    );
  }
  function label(x, y, z, w, h, name, bg = black) {
    const m = new B.StandardMaterial('Lift lettering', scene);
    const tex = new B.DynamicTexture(
      'Lift type',
      { width: 512, height: Math.round((512 * h) / w) },
      scene,
      false,
    );
    const plane = solid(
      B.MeshBuilder.CreatePlane(name || 'Indicator', { width: w, height: h }, scene),
      x,
      y,
      z,
      bg,
    );
    mats.set(plane, m);
    plane.material = m;
    m.disableLighting = true;
    m.emissiveTexture = tex;
    const c = tex.getContext(),
      H = tex.getSize().height;
    if (name) {
      plane.isPickable = true;
      actions.push(plane);
    }
    return (str, on = false) => {
      c.fillStyle = on ? '#ffd88a' : bg;
      c.fillRect(0, 0, 512, H);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = on ? black : ivory;
      if (name?.startsWith('lift:') && name !== 'lift:exit') {
        const [num, ...words] = str.split(' ');
        const rad = Math.min(H * 0.31, 55);
        c.beginPath();
        c.arc(76, H / 2, rad, 0, Math.PI * 2);
        c.fillStyle = on ? '#203530' : '#c69752';
        c.fill();
        c.fillStyle = on ? ivory : black;
        c.font = 'bold ' + Math.floor(rad * 1.35) + 'px Source';
        c.fillText(num, 76, H / 2, rad * 1.7);
        c.fillStyle = on ? black : ivory;
        const lines =
          str.length > 13 && words.length > 1 ? [words[0], words.slice(1).join(' ')] : [words.join(' ')];
        c.font = Math.round(Math.min(98, H * (lines.length === 2 ? 0.41 : 0.56))) + 'px Source';
        lines.forEach((v, j) => c.fillText(v, 317, H * (lines.length === 1 ? 0.51 : 0.29 + j * 0.43), 348));
        tex.update();
        return;
      }
      c.font = Math.round(H * 0.67) + 'px Source';
      c.fillText(str, 256, H * 0.51, 480);
      tex.update();
    };
  }
  // The mirror is a second, reversed volume beyond the frame, so each
  // eye sees proper depth without a second full-scene render in WebXR.
  const glass = 3.5;
  // One visual copy per character, driven by the original animation.
  const reflected = new WeakSet();
  function reflectPet(pet) {
    if (pet) reflectModel(pet.body, 'Dog reflection', pet.head);
  }
  function reflectGuest(guest) {
    if (guest.isEnabled()) reflectModel(guest, guest.name + ' reflection');
  }
  function reflectModel(model, name, extra) {
    if (reflected.has(model)) return;
    reflected.add(model);
    const mirror = new B.TransformNode(name, scene);
    mirror.parent = root;
    mirror.scaling.z = -1;
    const parts = [];
    function reflect(source, parent) {
      const copy = source.clone('Reflected ' + source.name, parent, true);
      if (copy instanceof B.AbstractMesh) copy.isPickable = false;
      copy.setPivotMatrix(source.getPivotMatrix().clone(), true);
      copy.setEnabled(true);
      parts.push([source, copy]);
      for (const child of source.getChildren()) reflect(child, copy);
    }
    reflect(model, mirror);
    if (extra) reflect(extra, mirror);
    const sync = scene.onBeforeRenderObservable.add(() => {
      mirror.setEnabled(model.isEnabled() && model.isVisible !== false);
      if (!mirror.isEnabled()) return;
      mirror.position.z = root.position.z + 2 * glass;
      for (const [source, copy] of parts) {
        copy.position.copyFrom(source.position);
        copy.rotation.copyFrom(source.rotation);
        copy.scaling.copyFrom(source.scaling);
        if (source instanceof B.AbstractMesh) {
          copy.isVisible = source.isVisible;
          copy.visibility = source.visibility;
        }
      }
    });
    const cleanup = model.onDisposeObservable.addOnce(() => mirror.dispose());
    mirror.onDisposeObservable.addOnce(() => {
      scene.onBeforeRenderObservable.remove(sync);
      model.onDisposeObservable.remove(cleanup);
      reflected.delete(model);
    });
  }
  const windows = [];
  // Slotted windows and their reflections look out on the moving shaft.
  function shaft(side, z) {
    const x = 1.69 * side;
    box(x, 1.56, z, 0.045, 2.4, 1.14, black);
    for (const delta of [-0.57, 0.57]) box(x - 0.035 * side, 1.56, z + delta, 0.06, 2.43, 0.04, brass);
    for (let i = 0; i < 2; i++) {
      const beam = box(x - 0.037 * side, 1, z, 0.018, 0.12, 1.11, '#746354');
      const lamp = box(x - 0.055 * side, 1, z, 0.025, 0.18, 0.61, ivory);
      windows.push({ i, beam, lamp });
    }
    for (const delta of [-0.32, 0, 0.32]) box(x - 0.093 * side, 1.56, z + delta, 0.05, 2.38, 0.04, dark);
    for (const y of [0.27, 2.75]) box(x - 0.077 * side, y, z, 0.09, 0.24, 1.18, wood);
  }

  for (const mirrored of [false, true]) {
    const z = (t) => (mirrored ? 2 * glass - t : t);
    box(0, -0.07, z(1.75), 3.7, 0.14, 3.5, dark);
    box(0, 2.94, z(1.75), 3.7, 0.12, 3.5, wood);
    box(0, 2.85, z(1.75), 2.64, 0.06, 2.49, brass);
    box(0, 2.81, z(1.75), 2.53, 0.04, 2.39, ivory);
    for (const a of [-0.8, 0, 0.8]) box(a, 2.775, z(1.75), 0.03, 0.04, 2.4, brass);
    for (const side of [-1, 1]) {
      shaft(side, z(1.93));
      box(1.81 * side, 1.44, z(1.75), 0.1, 2.9, 3.5, wood);
      for (const a of [0.28, 0.9, 1.52, 2.14, 2.76, 3.38]) {
        box(1.745 * side, 1.42, z(a), 0.04, 2.86, 0.049, brass);
      }
      for (const y of [0.13, 0.95, 2.7]) box(1.72 * side, y, z(1.75), 0.1, 0.07, 3.5, brass);
      box(1.67 * side, 0.96, z(1.75), 0.07, 0.065, 3.12, gold);
      box(1.57 * side, 0.005, z(1.75), 0.036, 0.01, 3.45, brass);
      box(1.36 * side, 1.45, z(0.09), 0.94, 2.9, 0.13, dark);
      box(0.91 * side, 1.34, z(0.18), 0.06, 2.68, 0.04, brass);
      const door = new B.TransformNode('Sliding door', scene);
      door.parent = root;
      door.position.z = z(0.055);
      leaves.push({ side, door });
      box(0, 1.29, 0, 0.91, 2.58, 0.075, '#805837', door);
      for (const x of [-0.42, -0.33, 0, 0.33, 0.42]) box(x, 1.28, 0, 0.018, 2.54, 0.085, brass, door);
      for (const y of [0.24, 1.22, 2.32]) box(0, y, 0, 0.84, 0.026, 0.087, brass, door);
    }
    box(0, 2.75, z(0.12), 3.6, 0.37, 0.2, dark);
    box(0, 2.57, z(0.2), 1.85, 0.04, 0.05, gold);
  }
  // Mahogany surround, inset mirror and a pair of glazed shaft slots.
  box(-1.64, 1.45, 3.49, 0.33, 2.9, 0.1, wood);
  box(1.055, 1.45, 3.49, 1.65, 2.9, 0.1, wood);
  for (const y of [0.31, 2.68]) box(-0.62, y, 3.49, 1.76, y < 1 ? 0.62 : 0.5, 0.1, wood);
  for (const x of [-1.46, 0.22]) box(x, 1.535, 3.411, 0.063, 1.96, 0.07, brass);
  for (const y of [0.59, 2.48]) box(-0.62, y, 3.411, 1.74, 0.06, 0.07, brass);
  const pane = box(-0.62, 1.53, 3.49, 1.64, 1.83, 0.009, '#8dc6c3');
  pane.material.alpha = 0.12;
  for (const x of [-1.63, 1.63]) {
    box(x, 1.45, 3.405, 0.18, 2.9, 0.03, black);
    for (let i = 0; i < 4; i++) bands.push({ i, m: box(x, 0.4, 3.37, 0.125, 0.095, 0.028, gold) });
    for (const dx of [-0.096, 0.096]) box(x + dx, 1.45, 3.36, 0.017, 2.9, 0.025, brass);
  }
  box(0.89, 1.51, 3.374, 1.16, 2.1, 0.08, brass);
  box(0.89, 1.51, 3.322, 1.1, 2.04, 0.04, dark);
  const display = label(0.89, 2.05, 3.29, 1, 0.226);
  const readout = label(-0.62, 2.662, 3.41, 1.61, 0.222);
  const exit = label(0.89, 0.668, 3.285, 0.95, 0.18, 'lift:exit', '#385447');
  exit('EXIT   ·   To room');
  const cols = 3;
  const rows = Math.ceil(route.length / cols),
    spacing = 1.02 / rows,
    width = 1.04 / cols;
  route.forEach(({ name }, i) => {
    const x = 0.89 + ((i % cols) - (cols - 1) / 2) * width,
      y = 1.77 - Math.floor(i / cols) * spacing;
    const h = spacing * 0.86;
    box(x, y, 3.29, width - 0.018, h, 0.05, brass);
    const write = label(x, y, 3.257, width - 0.045, h - 0.025, 'lift:' + i);
    const key = box(x, y, 3.22, width - 0.014, h, 0.01, black);
    key.name = 'lift:' + i;
    key.visibility = 0;
    key.isPickable = true;
    actions.push(key);
    lamps.push((on) => {
      write(i + '  ' + title(name), on);
    });
  });
  // Test the visible faces, not the enlarged gaze targets in front of them.
  const buttons = actions
    .filter((m) => m instanceof B.Mesh && m.visibility > 0)
    .map((face) => ({
      face,
      bounds: face.getBoundingInfo().boundingBox.extendSize,
      rest: face.position.z,
    }));
  const fingers = new WeakMap();
  function touch(source, tip) {
    const z = tip.z - root.position.z;
    if (z < 3.19) {
      fingers.set(source, null);
      return;
    }
    if (!fingers.has(source)) return; // Approach from in front of the panel.
    if (fingers.get(source)) return 'touch';
    const button = buttons.find(
      ({ face, bounds, rest }) =>
        z >= rest - 0.006 &&
        z <= rest + 0.12 &&
        Math.abs(tip.x - face.position.x) <= bounds.x &&
        Math.abs(tip.y - face.position.y) <= bounds.y,
    );
    if (!button) return;
    fingers.set(source, button);
    if (phase !== 'idle') return 'touch';
    button.face.position.z = button.rest + 0.005;
    button.release = performance.now() + 180;
    return { key: button.face.name };
  }
  const floor = B.MeshBuilder.CreateGround('Lift floor', { width: 2.86, height: 4.34 }, scene);
  floor.parent = root;
  floor.position.set(0, 0.01, 0.98);
  floor.visibility = 0;
  // A wooden visitor with round spectacles, linked to the tracked eye pose.
  const face = new B.TransformNode('Visitor reflection', scene);
  face.parent = root;
  const body = new B.TransformNode('Reflected coat', scene);
  body.parent = root;
  function oval(parent, x, y, z, w, h, d, col) {
    const part = solid(
      B.MeshBuilder.CreateSphere(
        'Visitor',
        { diameterX: w, diameterY: h, diameterZ: d, segments: 12 },
        scene,
      ),
      x,
      y,
      z,
      col,
      parent,
    );
    const normals = part.getVerticesData(B.VertexBuffer.NormalKind),
      colors = [];
    for (let n = 0; n < normals.length; n += 3) {
      const v = 0.76 + normals[n + 1] * 0.26 - normals[n] * 0.12 - normals[n + 2] * 0.12;
      colors.push(v, v, v, 1);
    }
    part.setVerticesData(B.VertexBuffer.ColorKind, colors);
    return part;
  }
  const skin = '#d49664',
    hair = '#45281d';
  oval(body, 0, -0.465, 0, 0.61, 0.48, 0.34, '#1c5153');
  oval(body, 0, -0.22, 0, 0.16, 0.22, 0.15, skin);
  oval(body, 0, -0.32, -0.06, 0.28, 0.09, 0.19, ivory);
  oval(body, 0, -0.344, -0.148, 0.09, 0.09, 0.055, brass);
  const restingArm = [];
  box(0, -0.86, 0, 0.42, 0.67, 0.29, '#1c5153', body);
  for (const s of [-1, 1]) {
    box(s * 0.105, -1.23, 0.015, 0.19, 0.52, 0.2, dark, body);
    box(s * 0.073, -0.454, -0.174, 0.04, 0.32, 0.022, dark, body).rotation.z = -s * 0.39;
    const hand = oval(body, s * 0.26, -1.058, 0, 0.11, 0.17, 0.13, skin);
    if (s > 0) restingArm.push(hand);
  }
  for (const h of [0.59, 0.69, 0.79]) oval(body, 0, -h, -0.17, 0.029, 0.029, 0.03, brass);
  body.scaling.x = 0.85;
  face.scaling.setAll(1.11);
  for (const s of [-1, 1]) {
    const sleeve = oval(body, 0.26 * s, -0.69, 0, 0.15, 0.78, 0.23, '#1c5153');
    if (s > 0) restingArm.push(sleeve);
  }
  const arm = reachingArm(scene, body, oval);
  arm.rig.name = 'Mirror press';
  arm.rig.scaling.z = -1;
  for (const part of arm.rig.getDescendants()) part.name = 'Mirror ' + part.name;
  let press;
  function reflectPress(key, physical) {
    const button = buttons.find((b) => b.face.name === 'lift:' + key);
    if (!button) return;
    press = { button, start: performance.now(), duration: physical ? 140 : 490 };
  }
  function animatePress(now) {
    if (!press) return;
    const { button, start, duration } = press;
    const age = now - start;
    const extend =
      smooth(Math.min(1, age / duration)) - smooth(B.Scalar.Clamp((age - duration - 180) / 380, 0, 1));
    const active = extend > 0;
    for (const part of restingArm) part.setEnabled(!active);
    arm.rig.setEnabled(active);
    if (age >= duration + 560) {
      body.rotation.y = 0;
      press = null;
      return;
    }
    // The panel is alongside the glass. Aim at its reflected position,
    // limiting the reach when a distant button is selected by ray.
    const dest = button.face.position;
    const shoulder = new B.Vector3(0.199, -0.33, 0);
    const delta = new B.Vector3(
      (dest.x - body.position.x) / body.scaling.x,
      dest.y - body.position.y,
      body.position.z - (2 * glass - dest.z),
    ).subtract(shoulder);
    face.rotation.y -= extend * 0.28;
    face.rotation.x -= extend * Math.atan2(-delta.y, Math.max(0.5, delta.z)) * 0.42;
    body.rotation.y = -extend * 0.14;
    const target = shoulder.add(delta.scale(Math.min(1, 0.7 / Math.max(0.01, delta.length()))));
    arm.pose(target, true, extend, 0);
  }
  oval(face, 0, -0.018, 0, 0.345, 0.423, 0.327, skin);
  oval(face, 0, 0.129, 0.025, 0.366, 0.18, 0.333, hair);
  oval(face, -0.069, 0.12, -0.101, 0.216, 0.104, 0.131, hair).rotation.z = 0.22;
  oval(face, 0, -0.048, -0.161, 0.043, 0.058, 0.048, '#bd744c');
  for (const s of [-1, 1]) {
    oval(face, s * 0.17, -0.024, 0, 0.054, 0.084, 0.057, skin);
    oval(face, s * 0.069, 0, -0.149, 0.058, 0.049, 0.021, ivory);
    oval(face, s * 0.069, 0, -0.162, 0.028, 0.034, 0.014, black);
    const ring = solid(
      B.MeshBuilder.CreateTorus('Spectacles', { diameter: 0.116, thickness: 0.009, tessellation: 28 }, scene),
      s * 0.07,
      0,
      -0.17,
      black,
      face,
    );
    ring.rotation.x = Math.PI / 2;
    oval(face, s * 0.071, 0.068, -0.143, 0.075, 0.013, 0.018, hair).rotation.z = -s * 0.12;
  }
  box(0, 0.004, -0.17, 0.029, 0.008, 0.01, black, face);
  const speak = speakingMouth(face, oval, true);
  let current = depth,
    requested = depth,
    phase = 'boarding',
    open = 0,
    start = performance.now(),
    from = depth;
  let last = -1,
    completion,
    travelled = 0;
  function show(i) {
    if (last === i) return;
    last = i;
    const name = title(route[i].name),
      dir = requested === i ? '◆' : requested < i ? '↑' : '↓';
    display(dir + '  ' + i + '   ' + name);
    readout(phase === 'moving' ? dir + '   ' + i + '   ' + name : 'B A B E L   •   L I F T');
    caption(
      phase === 'moving' ? 'Depth ' + i + ' · ' + name : 'Select a floor',
      phase === 'moving'
        ? 'Travelling to ' + title(route[requested].name)
        : 'Step inside and press a numbered button',
    );
    if (phase !== 'moving') lamps.forEach((f, j) => f(j === requested));
  }
  function slide(v) {
    open = v;
    for (const { side, door } of leaves) door.position.x = side * (0.455 + v * 0.93);
  }
  const smooth = (t) => t * t * (3 - 2 * t);
  function ride(index, onArrive) {
    if (phase !== 'idle' || index === current) return;
    completion = onArrive;
    from = current;
    requested = index;
    phase = 'closing';
    start = performance.now();
    last = -1;
    show(current);
    caption('Doors closing', 'Destination · ' + title(route[index].name));
    audio.play('doors');
  }
  function tick(level = 0) {
    speak(level, Math.min(0.1, scene.getEngine().getDeltaTime() / 1000));
    for (const button of buttons) {
      if (button.release && performance.now() >= button.release) {
        button.face.position.z = button.rest;
        button.release = 0;
      }
    }
    const eye = scene.activeCamera;
    const pos = eye.position,
      z = pos.z - root.position.z;
    face.position.set(pos.x, pos.y, 2 * glass - z + 0.135);
    body.position.copyFrom(face.position);
    const angles = eye.rotationQuaternion?.toEulerAngles() ?? eye.rotation;
    face.rotation.set(-angles.x, -angles.y, angles.z);
    audio.update();
    const now = performance.now(),
      t = (now - start) / 1000;
    animatePress(now);
    if (phase === 'boarding' || phase === 'opening') {
      slide(smooth(Math.min(1, t / 0.95)));
      if (t >= 0.95) {
        phase = 'idle';
        caption(
          'Depth ' + current + ' · ' + title(route[current].name),
          'Choose a floor or turn around to walk out',
        );
      }
    } else if (phase === 'closing') {
      slide(1 - smooth(Math.min(1, t / 0.95)));
      if (t >= 0.95) {
        phase = 'moving';
        start = now;
        last = -1;
        audio.play('motor', Math.abs(requested - from));
        show(from);
      }
    } else if (phase === 'moving') {
      const n = Math.abs(requested - from),
        direction = Math.sign(requested - from);
      const elapsed = Math.min(t, n);
      // Ease into the first floor and brake on the last, hitting each
      // intermediate landing exactly at its whole-second mark.
      const k = Math.floor(elapsed),
        u = elapsed - k;
      travelled =
        direction * (elapsed - (k === 0 ? u * (1 - u) ** 2 : 0) + (k === n - 1 ? u * u * (1 - u) : 0));
      show(from + direction * Math.floor(elapsed));
      if (t >= n) {
        current = requested;
        phase = 'arrived';
        start = now;
        completion();
        completion = null;
        audio.play('bell');
        last = -1;
        show(current);
        caption('Arrived · ' + title(route[current].name), 'Doors opening behind you');
      }
    } else if (phase === 'arrived' && t > 0.42) {
      phase = 'opening';
      start = now;
      audio.play('doors');
    }
    for (const { i, beam, lamp } of windows) {
      const y = (i * 1.52 + travelled * 3.04 + 304.64) % 3.04;
      beam.position.y = y;
      lamp.position.y = y + 0.21;
      beam.isVisible = y > 0.32 && y < 2.66;
      lamp.isVisible = i === 1 && y > 0.16 && y < 2.45;
    }
    for (const { i, m } of bands) m.position.y = ((i + 0.5 + travelled * 4 + 1000) % 4) * 0.72;
  }
  const stopZ = () => root.position.z + glass - 1;
  function contains(x, z) {
    const d = z - root.position.z;
    if (phase !== 'idle' && d < 0.44 && phase !== 'boarding') return false;
    if (open < 0.97 && d < 0.33 && d > -0.32) return false;
    return z <= stopZ() && Math.abs(x) < (d < 0.5 ? 0.7 : 1.41);
  }
  show(depth);
  slide(0);
  audio.play('doors');
  return {
    reflectPet,
    reflectGuest,
    reflectPress,
    actions,
    touch,
    button(key) {
      const b = buttons.find((b) => b.face.name === 'lift:' + key);
      if (!b) return;
      return {
        yaw: 0,
        turn(amount) {
          b.face.position.z = b.rest + 0.006 * amount;
        },
        point() {
          return new B.Vector3(b.face.position.x, b.face.position.y, root.position.z + b.face.position.z);
        },
      };
    },
    floor,
    tick,
    ride,
    contains,
    stopZ,
    audio,
    route,
    get travelling() {
      return ['closing', 'moving', 'arrived'].includes(phase);
    },
    get idle() {
      return phase === 'idle';
    },
    get level() {
      return current;
    },
    get z() {
      return root.position.z;
    },
    dock(z) {
      root.position.z = z;
    },
    dispose() {
      audio.stop();
      root.dispose();
      for (const m of mats.values()) m.dispose(false, true);
    },
  };
}
