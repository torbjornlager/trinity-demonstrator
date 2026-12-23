import { speakingMouth, attention } from './expression.js';
import { conversation } from './conversation.js';
import { visitorModel } from './visitor.js';
import { contactShadow } from './footing.js';
const B = BABYLON;
const colors = ['#267e7c', '#ba4932', '#5458ad', '#bf882b'];
const names = ['Jade', 'Ember', 'Iris', 'Amber'];
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function guest(scene, id) {
  const { root, head, arms, legs, oval } = visitorModel(scene, colors[id]);
  root.name = 'Guest ' + names[id];
  root.setEnabled(false);
  oval(head, 0, -0.045, 0.154, 0.041, 0.054, 0.047, '#b67349');
  for (const s of [-1, 1]) {
    oval(head, s * 0.057, -0.014, 0.135, 0.036, 0.043, 0.018, '#fff2dc');
    oval(head, s * 0.057, -0.014, 0.145, 0.019, 0.027, 0.012, '#28201d');
    oval(head, s * 0.057, -0.014, 0.13, 0.102, 0.089, 0.012, '#e1ba7d');
    oval(head, s * 0.057, -0.014, 0.137, 0.087, 0.072, 0.012, '#ce905e');
  }
  const speak = speakingMouth(head, oval),
    look = attention();
  let headPitch = 0;
  const shadow = contactShadow(scene);
  let phase = 0;
  return {
    root,
    hide() {
      root.setEnabled(false);
      shadow(null);
    },
    draw(state, room, eye, dt, now, level, target) {
      const [, where, x, y, z, yaw, pitch, wave] = state;
      if (!room || where !== room || Math.hypot(x - eye.x, z - eye.z) < 0.43) {
        this.hide();
        return;
      }
      const p = root.position,
        d = Math.hypot(x - p.x, z - p.z);
      const snap = !root.isEnabled() || d > 2;
      const t = snap ? 1 : 1 - Math.exp(-dt * 12);
      root.setEnabled(true);
      const step = snap ? 0 : d * t;
      phase += (step * Math.PI) / 0.61;
      const gait = Math.min(1, step / Math.max(0.001, dt));
      const swing = Math.sin(phase) * gait;
      p.x += (x - p.x) * t;
      p.z += (z - p.z) * t;
      p.y += (y + 1.566 + 0.024 * swing * swing - p.y) * t;
      if (Math.abs(y) < 0.001) shadow(p, null, 0.015, 1);
      else shadow(null);
      root.rotation.y += angle(yaw - root.rotation.y) * t;
      headPitch += (pitch - headPitch) * t;
      speak(level, dt);
      look(head, root, target, dt, headPitch);
      for (const { hip, knee, foot, s } of legs) {
        hip.rotation.x = -s * 0.39 * swing;
        knee.rotation.x = 0.48 * gait * Math.max(0, s * Math.cos(phase));
        foot.rotation.x = -hip.rotation.x - knee.rotation.x;
        const arm = arms[s > 0 ? 1 : 0];
        arm.rotation.x = s * 0.38 * swing;
        arm.rotation.z = wave && s > 0 ? 2.45 + 0.32 * Math.sin(now * 0.013) : s * 0.08;
      }
      return p;
    },
  };
}

export function join(scene, camera, getAudio, startAudio) {
  let key = location.hash.slice(1);
  if (!/^[a-f0-9]{32}$/.test(key)) {
    key = crypto.randomUUID().replaceAll('-', '');
    history.replaceState(null, '', '#' + key);
  }
  const bar = document.createElement('aside');
  bar.id = 'party';
  bar.style.cssText =
    'position:fixed;z-index:3;top:max(86px,calc(env(safe-area-inset-top) + 70px));left:3vw;background:#100e10df;border:1px solid #edc78055;padding:5px 10px;border-radius:12px;display:flex;align-items:center;gap:10px;font-size:15px;max-width:94vw';
  bar.innerHTML = '<span role="status">Connecting…</span><button>Copy invite</button><button>Wave</button>';
  document.body.append(bar);
  const [status, copy, wave] = bar.children;
  for (const button of [copy, wave])
    button.style.cssText = 'padding:6px 9px;font:inherit;color:#edc780;white-space:nowrap';
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      copy.textContent = 'Copied';
      setTimeout(() => (copy.textContent = 'Copy invite'), 1800);
    } catch {
      prompt('Share this link', location.href);
    }
  };
  let waving = 0;
  wave.onclick = () => {
    waving = performance.now() + 2000;
    wave.textContent = 'Waving';
    setTimeout(() => (wave.textContent = 'Wave'), 2000);
  };
  const guests = new Map();
  let socket,
    seat,
    started = false,
    ready = false,
    peers = [],
    retry,
    closed = false,
    room = 0;
  let trip = [],
    command = [],
    door = 0;
  const connected = () => socket?.readyState === 1 && seat !== undefined;
  const chat = conversation(scene, bar, getAudio, startAudio, (data) => {
    if (connected() && socket.bufferedAmount < 6400 && peers.some((r) => r[1] === room)) socket.send(data);
  });
  const point = new B.Vector3();
  // A socket is bound to one PC. Reset the delta baseline on reconnect.
  let stroke,
    reaction,
    puddle,
    companion = [];
  let previous = {},
    actor;
  function connect() {
    const ws = (socket = new WebSocket('wss://' + location.host + '/babel/api/together'));
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => ws.send(key);
    ws.onmessage = (e) => {
      if (socket !== ws) return;
      if (e.data instanceof ArrayBuffer) return chat.receive(e.data);
      const data = JSON.parse(e.data);
      if (data.full) {
        status.textContent = 'Group full';
        closed = true;
        ws.close();
        return;
      }
      if (data.peers) {
        peers = data.peers;
        companion = data.companion ?? [];
        if (data.puddle) {
          const [room, x, z, left] = data.puddle;
          if (
            !puddle ||
            puddle.room !== room ||
            puddle.x !== x ||
            puddle.z !== z ||
            puddle.until <= performance.now()
          )
            puddle = { room, x, z, until: performance.now() + left };
        } else puddle = undefined;
        trip = data.trip;
        if (data.dog) reaction = data.dog;
        if (trip.length && command.length === 2) command = [];

        for (const row of peers) if (!guests.has(row[0])) guests.set(row[0], guest(scene, row[0]));
        for (const [id, g] of guests)
          if (!peers.some((r) => r[0] === id)) {
            g.hide();
            chat.remove(id);
          }
      } else {
        seat = data.seat;
        actor = data.pc;
        previous = {};
        if (actor) bar.dataset.pc = actor;
        if (!started && camera.position.x === 0 && camera.position.z === -1.68 && camera.rotation.y === 0) {
          const a = [0, Math.PI, Math.PI / 2, -Math.PI / 2][seat];
          camera.position.set(-1.68 * Math.sin(a), 1.59, -1.68 * Math.cos(a));
          camera.rotation.y = a;
        }
        started = true;
      }
      const here = peers.filter((r) => room && r[1] === room).length;
      const text =
        'You: ' +
        names[seat] +
        ' · ' +
        (peers.length
          ? here + ' here' + (here < peers.length ? ' · ' + (peers.length - here) + ' away' : '')
          : 'Waiting for friends');
      if (status.textContent !== text) status.textContent = text;
      ready = true;
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      chat.clear();
      chat.stop();
      ready = false;
      peers = [];
      trip = [];
      command = [];
      stroke = reaction = puddle = undefined;
      companion = [];
      seat = undefined;
      delete bar.dataset.pc;
      for (const g of guests.values()) g.hide();
      if (!closed) {
        status.textContent = 'Reconnecting…';
        retry = setTimeout(connect, 2500);
      }
    };
  }
  connect();
  window.addEventListener('pagehide', () => {
    chat.stop();
    chat.clear();
    closed = true;
    clearTimeout(retry);
    socket.close();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      closed = false;
      connect();
    }
  });
  let last = 0;
  let focus = null,
    hold = 0,
    target = null;
  const levels = [0, 0, 0, 0],
    speaker = new B.Vector3();
  return {
    chat,
    get focus() {
      return target;
    },
    get place() {
      return [-0.37, 0.37, -0.63, 0.63][seat];
    },
    get trip() {
      return trip;
    },
    get riding() {
      return trip[4]?.includes(seat);
    },
    get connected() {
      return connected();
    },
    get puddle() {
      return puddle;
    },
    get companion() {
      return companion;
    },
    get followed() {
      return companion.length > 0 && companion[0] === seat;
    },
    pet(side) {
      if (!connected() || !actor) return false;
      stroke = { side, time: performance.now() };
      return true;
    },
    takeReaction() {
      const event = reaction;
      reaction = undefined;
      return event;
    },
    select(floor, target) {
      command = [floor, target];
    },
    cancel() {
      command = [];
    },
    open(target) {
      door = target;
    },
    async waitForCar(id) {
      const deadline = performance.now() + 15500;
      command = [id];
      while (connected() && trip[0] === id && performance.now() < deadline) {
        if (trip[5] === 'go') {
          command = [];
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 35));
      }
      command = [];
      throw Error('Shared ride cancelled');
    },
    update(view, eye, floor, car, lift, passage, bodyYaw) {
      const now = performance.now(),
        p = eye.position;
      room = view.room.synset_id;
      if (ready && now - last >= 100 && socket.readyState === 1) {
        ready = false;
        last = now;
        const f = eye.getForwardRay().direction;
        const pose = [
          p.x,
          floor(p),
          p.z,
          bodyYaw === undefined ? Math.atan2(f.x, f.z) : Math.atan2(Math.sin(bodyYaw), Math.cos(bodyYaw)),
          -Math.asin(B.Scalar.Clamp(f.y, -1, 1)),
        ].map((n) => Math.round(n * 1000) / 1000);
        const wave = Number(now < waving);
        const voice = chat.mode;
        if (actor) {
          const state = { radius: view.radius, room, pose, wave, car, door, voice };
          const update = {};
          for (const k of ['radius', 'room', 'wave', 'car', 'door', 'voice'])
            if (state[k] !== previous[k]) update[k] = state[k];
          if (pose.some((value, i) => value !== previous.pose?.[i])) update.pose = pose;
          // Even an empty update requests a new snapshot of our neighbours.
          const pet = stroke && now - stroke.time < 400 && car < 2 && !command.length;
          socket.send(JSON.stringify({ update, command: pet ? ['pet', stroke.side] : command }));
          stroke = undefined;
          previous = state;
        } else socket.send(JSON.stringify([room, ...pose, wave, car, door, command, voice]));
      }
      const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
      const nearby = peers.filter((r) => r[1] === room && (r[8] === 3) === (car === 3));
      levels.fill(0);
      if (seat !== undefined) levels[seat] = chat.level();
      for (const row of nearby) levels[row[0]] = chat.level(row[0]);
      // Keep the current speaker through syllable gaps and overlapping voices.
      const loudest = levels.indexOf(Math.max(...levels));
      if (focus !== seat && !nearby.some((r) => r[0] === focus)) focus = null;
      if (levels[focus] > 0.18) hold = now + 430;
      if (focus === null || now > hold) {
        focus = levels[loudest] > 0.18 ? loudest : null;
        hold = now + 430;
      }
      const talking = nearby.find((r) => r[0] === focus);
      target = talking ? speaker.set(talking[2], talking[3] + 1.56, talking[4]) : null;
      for (const r of peers) {
        const separate = (car === 3) !== (r[8] === 3);
        const player = guests.get(r[0]);
        // The adjoining hall shares our axes. Translate the visual pose only,
        // keeping voice, door commands and cabin membership in the actual room.
        let pose = r;
        if (
          passage &&
          passage.progress !== 0 &&
          !lift &&
          r[8] < 2 &&
          r[1] !== room &&
          r[1] === passage.nextView.room.synset_id
        ) {
          const { x, y, z } = passage.offset;
          pose = r.slice();
          pose[1] = room;
          pose[2] += x;
          pose[3] += y;
          pose[4] += z;
        }
        const mouth = player.draw(
          pose,
          separate ? 0 : room,
          p,
          dt,
          now,
          levels[r[0]],
          focus === r[0] ? null : focus === seat ? p : target,
        );
        lift?.reflectGuest(player.root);
        chat.position(r[0], separate || r[1] !== room ? null : (mouth ?? point.set(r[2], r[3] + 1.56, r[4])));
      }
      return peers.filter((r) => r[1] === room);
    },
  };
}
