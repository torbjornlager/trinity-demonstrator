import { gallery } from './hall.js';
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
    fetch('/babel/rooms.json').then((r) => r.json()),
    art.decode().catch(() => {}),
    document.fonts.load('36px Babel'),
    document.fonts.load('16px Source'),
  ]);
  const engine = new B.Engine(canvas, true, { stencil: true });
  const scene = new B.Scene(engine);
  scene.clearColor = new B.Color4(0.075, 0.052, 0.045, 1);
  const camera = new B.FreeCamera('Visitor', new B.Vector3(0, 1.59, -1.68), scene);
  camera.minZ = 0.03;
  camera.maxZ = 40;
  const light = new B.HemisphericLight('Room', B.Vector3.Up(), scene);
  light.groundColor = B.Color3.White();
  light.specular = B.Color3.Black();
  const hall = gallery(scene, art, (key) => {
    // Pointer taps are a fallback for inputs without a gamepad.
    if (immersive && !xr.input.controllers.some((c) => c.inputSource.gamepad)) choose(key);
  });
  let here = 'puppy',
    lift = false,
    rubbing = false,
    won = false,
    busy = false,
    xr,
    immersive = false;
  let audio,
    sound = false,
    drag,
    destination;
  const keys = new Set();
  const resetView = () => {
    destination = null;
    keys.clear();
    camera.position.set(0, 1.59, -1.68);
    camera.rotation.set(-0.055, 0, 0);
    if (immersive) {
      const eye = xr.baseExperience.camera;
      eye.position.x = 0;
      eye.position.z = -1.68;
      eye.setTarget(new B.Vector3(0, eye.position.y, 3.6));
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
  function note(notes) {
    if (!sound) return;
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
  $('sound').onclick = () => {
    audio ??= new AudioContext();
    sound = !sound;
    $('waves').setAttribute('d', sound ? 'M16 8q4 4 0 8m3-11q7 7 0 14' : 'm16 10 5 5m0-5-5 5');
    $('sound').title = sound ? 'Turn sound off' : 'Turn sound on';
    $('sound').setAttribute('aria-label', $('sound').title);
    note([392, 523.25]);
  };
  function refresh() {
    $('place').textContent = lift ? 'Lift' : rooms[here].name;
    $('chapter').textContent = won
      ? 'Riddle solved'
      : rubbing
        ? 'Rubbing collected'
        : lift
          ? 'The lift'
          : 'The riddle';
    $('quest').textContent = won
      ? 'You brought the name Andiron home.'
      : rubbing
        ? 'Bring the rubbing back to Puppy.'
        : clue;
    const hint = lift
      ? 'Choose another meaning of “dog”.'
      : here === 'iron' && !rubbing
        ? 'Select the brass nameplate to take a rubbing.'
        : here === 'puppy'
          ? touch
            ? 'Drag to look · Tap a door to enter · Tap the floor to move'
            : 'Drag to look · WASD to walk · Click a door to enter'
          : here === 'dog'
            ? 'Look around for more doors. The lift connects meanings of the same word.'
            : here === 'iron'
              ? 'Take the lift back to the animal.'
              : rooms[here].gloss.split(';')[0] + '.';
    $('hint').textContent = won ? 'A firedog is a metal support for logs in a fireplace.' : hint;
    $('replay').hidden = !won;
    document.title = 'Babel · ' + $('place').textContent;
    return hall.build(rooms, here, lift, rubbing, won, immersive);
  }
  function show(caption, title, body, options) {
    keys.clear();
    destination = null;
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
  $('help').onclick = () => {
    show(
      'Babel',
      'How to play',
      'Each room is a meaning of a word. Go up to a broader term or down to a more specific one. The lift takes you to other senses of the same word.\n\n' +
        'Find the object in the riddle, take a rubbing of its nameplate and bring it back to Puppy.\n\n' +
        'Drag to look. Click or tap doors and the floor. Use WASD to walk, arrows to turn, or G for the room guide. In VR, point with either controller and pull the trigger, or aim the gold dot with your head and press A or X. Use the thumbstick to teleport.',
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
    const data = rooms[here],
      actions = [];
    if (lift) actions.push(['Cancel', () => choose('cancel')]);
    if (!lift && here === 'iron' && !rubbing) actions.push(['Take a rubbing', () => choose('take')]);
    for (const { target, relation } of data.exits) {
      if ((relation === 'lift') !== lift) continue;
      actions.push([
        (lift ? '' : relation === 'up' ? '↑  ' : '↓  ') + rooms[target].name,
        () => choose(target),
      ]);
    }
    if (!lift && data.exits.some((e) => e.relation === 'lift'))
      actions.push(['Lift · Other senses of dog', () => choose('lift')]);
    actions.push(['Face the doors', resetView]);
    show(
      lift ? 'Lift' : 'WordNet  ·  ' + data.synset_id,
      lift ? 'Other senses of dog' : data.name,
      lift ? 'Choose a destination.' : data.gloss,
      actions,
    );
  }
  $('room').onclick = guide;
  $('again').onclick = () =>
    show('Babel', 'Restart the riddle?', 'Return to Puppy and start over.', [
      ['Restart', () => choose('restart')],
      ['Keep exploring', () => {}],
    ]);
  $('replay').onclick = () => choose('restart');
  function choose(key) {
    if (busy || panel.open) return;
    if (key === 'face') {
      resetView();
      return;
    }
    if (key === 'book') {
      if (!immersive) guide();
      return;
    }
    if (won && key !== 'restart') return;
    if (key === 'take' && rubbing) return;
    busy = true;
    drag = null;
    if (!immersive) canvas.style.opacity = '.08';
    setTimeout(
      () => {
        if (key === 'lift') lift = true;
        else if (key === 'cancel') lift = false;
        else if (key === 'take') rubbing = true;
        else if (key === 'restart') {
          rubbing = lift = won = false;
          here = 'puppy';
        } else if (rooms[here].exits.some((e) => e.target === key)) {
          here = key;
          lift = false;
          won = here === 'puppy' && rubbing;
        }
        resetView();
        refresh();
        note(
          won
            ? [330, 392, 494, 660, 784]
            : key === 'take'
              ? [523, 659, 784]
              : lift
                ? [440, 660]
                : [293.66, 392],
        );
        canvas.style.opacity = '1';
        canvas.style.cursor = 'grab';
        busy = false;
      },
      immersive ? 30 : 155,
    );
  }
  const floor = refresh();
  const pick = (e) => scene.pick(e.clientX, e.clientY, (m) => hall.actions.includes(m) || m === floor);
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || busy || immersive || panel.open) return;
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, a: camera.rotation.y, b: camera.rotation.x, moved: false };
    destination = null;
  };
  canvas.onpointermove = (e) => {
    if (!e.isPrimary || immersive) return;
    if (!drag) {
      const target = pick(e).pickedMesh;
      canvas.style.cursor = target === floor ? 'crosshair' : target ? 'pointer' : 'grab';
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
    const p = pick(e);
    if (p.pickedMesh === floor) destination = p.pickedPoint;
    else if (p.hit) choose(p.pickedMesh.name);
  };
  window.onkeydown = (e) => {
    if (panel.open || immersive || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'KeyG') guide();
    else if (e.code === 'KeyH') $('help').click();
    else {
      keys.add(e.code);
      destination = null;
    }
  };
  window.onkeyup = (e) => keys.delete(e.code);
  window.onblur = () => {
    keys.clear();
    drag = null;
  };
  function move() {
    const dt = Math.min(0.05, engine.getDeltaTime() * 0.001),
      p = camera.position;
    const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
    camera.rotation.y += axis('ArrowRight', 'ArrowLeft') * dt * 1.65;
    camera.rotation.x = B.Scalar.Clamp(camera.rotation.x + axis('ArrowDown', 'ArrowUp') * dt, -1.18, 1.18);
    const a = camera.rotation.y,
      fw = axis('KeyW', 'KeyS'),
      side = axis('KeyD', 'KeyA');
    let dx = fw * Math.sin(a) + side * Math.cos(a),
      dz = fw * Math.cos(a) - side * Math.sin(a);
    if (destination) {
      dx = destination.x - p.x;
      dz = destination.z - p.z;
      if (Math.hypot(dx, dz) < 0.08) destination = null;
    }
    const step = Math.min(destination ? 1 : dt * 2, (dt * 2) / (Math.hypot(dx, dz) || 1));
    p.x = B.Scalar.Clamp(p.x + dx * step, -3.22, 3.22);
    p.z = B.Scalar.Clamp(p.z + dz * step, -3.16, here === 'iron' || here === 'frank' ? 1.36 : 2.31);
  }
  canvas.style.transition = 'opacity .15s ease';
  engine.runRenderLoop(() => {
    if (!immersive && !busy && !panel.open) move();
    scene.render();
  });
  scene.executeWhenReady(() => ($('loading').hidden = true));
  if (await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false)) {
    xr = await scene.createDefaultXRExperienceAsync({
      disableDefaultUI: true,
      pointerSelectionOptions: { enablePointerSelectionOnAllControllers: true },
      disableNearInteraction: true,
      disableHandTracking: true,
      floorMeshes: [floor],
      inputOptions: { doNotLoadControllerMeshes: true, disableOnlineControllerRepository: true },
    });
    // Quest controllers can operate independently. Read button edges once
    // per frame so a held trigger never opens the next room as well.
    const held = new WeakMap();
    const ray = new B.Ray(B.Vector3.Zero(), B.Vector3.Forward());
    const aimed = (r) => scene.pickWithRay(r, (m) => hall.actions.includes(m));
    const dot = B.MeshBuilder.CreateSphere('Head aim', { diameter: 0.012, segments: 8 }, scene);
    dot.isPickable = false;
    dot.material = new B.StandardMaterial('Head aim', scene);
    dot.material.disableLighting = true;
    dot.material.emissiveColor = new B.Color3(1, 0.73, 0.19);
    dot.setEnabled(false);
    scene.onBeforeRenderObservable.add(() => {
      if (!immersive) return;
      const gaze = aimed(xr.baseExperience.camera.getForwardRay());
      dot.setEnabled(gaze.hit);
      if (gaze.hit) {
        dot.position.copyFrom(gaze.pickedPoint);
        dot.scaling.setAll(Math.max(0.5, gaze.distance));
      }
      for (const controller of xr.input.controllers) {
        const buttons = controller.inputSource.gamepad?.buttons;
        if (!buttons) continue;
        const trigger = !!buttons[0]?.pressed;
        const face = !!buttons[4]?.pressed;
        const previous = held.get(controller) || {};
        held.set(controller, { trigger, face });
        if (face && !previous.face && gaze.hit) choose(gaze.pickedMesh.name);
        else if (trigger && !previous.trigger) {
          controller.getWorldPointerRayToRef(ray);
          const target = aimed(ray);
          if (target.hit) choose(target.pickedMesh.name);
        }
      }
    });
    xr.baseExperience.onStateChangedObservable.add((state) => {
      if (state === B.WebXRState.IN_XR) {
        immersive = true;
        refresh();
      }
      if (state === B.WebXRState.NOT_IN_XR) {
        immersive = false;
        dot.setEnabled(false);
        resize();
        resetView();
        refresh();
      }
    });
    $('vr').hidden = false;
    $('vr').onclick = async () => {
      resetView();
      try {
        await xr.baseExperience.enterXRAsync('immersive-vr', 'local-floor', xr.renderTarget);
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
