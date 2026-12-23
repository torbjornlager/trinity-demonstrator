import { floorPlan } from './floorPlan.js';
// One drawing and one set of hit regions for the flat display and the headset.
export function createAtlas(scene, toggleVoice, replay, voiceOn, voice, soundOn, avatar, getChat) {
  const B = BABYLON,
    width = 1440,
    height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.style.cssText = 'display:block;width:100%;height:auto;touch-action:none;cursor:pointer';
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-label', 'WordNet map and travel history');
  dialog.style.cssText =
    'padding:0;width:min(96vw,122dvh,1000px);max-width:96vw;max-height:96dvh;border:none;border-radius:10px';
  dialog.append(canvas);
  document.body.append(dialog);
  const c = canvas.getContext('2d'),
    gold = '#f5cb83',
    ivory = '#fff4dc',
    mint = '#84d7c3';
  const plane = B.MeshBuilder.CreatePlane('Atlas', { width: 2.08, height: 1.56 }, scene);
  const tex = new B.DynamicTexture('Atlas labels', { width, height }, scene, false);
  const mat = new B.StandardMaterial('Atlas', scene);
  tex.update();
  mat.emissiveTexture = tex;
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  plane.material = mat;
  plane.renderingGroupId = 3;
  plane.setEnabled(false);
  let plan,
    screen,
    picking = false,
    page = 0;
  let current,
    history,
    buttons = [],
    offsets = [0, 0],
    xr = false;
  function text(str, x, y, size, color = ivory, font = 'Source', align = 'left', max = 620) {
    c.fillStyle = color;
    c.font = size + 'px ' + font;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillText(str, x, y, max);
  }
  function line(x, y, x2, y2, col = '#5c685c', w = 2) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
  }
  function circle(x, y, r, col) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = col;
    c.fill();
  }
  function button(x, y, w, h, title, action) {
    c.fillStyle = '#213a34';
    c.strokeStyle = '#aa9366';
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(x, y, w, h, 10);
    c.fill();
    c.stroke();
    text(title, x + w / 2, y + h / 2, 31, gold, 'Source', 'center', w - 20);
    buttons.push({ x, y, w, h, action });
  }
  function column(n, rows, title, subtitle, color) {
    const x = 62 + n * 690,
      end = rows.length - offsets[n],
      start = Math.max(0, end - 10);
    text(title, x, 211, 49, color, 'Babel');
    text(subtitle, x, 259, 27, '#c7cdbc');
    rows.slice(start, end).forEach(({ name, tag }, i) => {
      const y = 313 + i * 59,
        here = start + i === rows.length - 1;
      if (here) {
        c.fillStyle = '#334a3d';
        c.fillRect(x - 9, y - 28, 617, 56);
      }
      if (i) line(x + 21, y - 48, x + 21, y - 12, color, 3);
      if (here) circle(x + 21, y, 17, color);
      circle(x + 21, y, here ? 8 : 9, here ? '#162824' : color);
      text(name, x + 56, y, 36, here ? color : ivory, 'Source', 'left', 365);
      text(
        here && n === 0 ? 'You are here' : tag,
        x + 589,
        y,
        26,
        here ? color : '#b0c1b6',
        'Source',
        'right',
        157,
      );
    });
    if (start > 0)
      button(x, 890, 164, 64, '↑ Earlier', () => {
        offsets[n] += 10;
        draw();
      });
    if (offsets[n])
      button(x + 430, 890, 164, 64, 'Later ↓', () => {
        offsets[n] = Math.max(0, offsets[n] - 10);
        draw();
      });
    text(start + 1 + '–' + end + ' of ' + rows.length, x + 294, 924, 27, '#c6c5a9', 'Source', 'center');
  }
  function drawVoices() {
    const list = voice.choices(),
      selected = voice.selected(list);
    const last = Math.ceil(list.length / 6) - 1;
    page = Math.min(page, last);
    text('B A B E L    /    V O I C E', 62, 62, 24, gold);
    text('Choose a voice', 62, 122, 60, ivory, 'Babel');
    button(1010, 57, 190, 82, '← Settings', () => {
      picking = false;
      draw();
    });
    button(1222, 57, 162, 82, 'Close ×', close);
    line(52, 164, 1386, 164);
    text(
      soundOn()
        ? 'Select a voice to hear “' + current.name + '”. Your choice applies to future rooms.'
        : 'Sound is muted. Turn sound on to hear a preview.',
      62,
      219,
      34,
      ivory,
      'Source',
      'left',
      1300,
    );
    list.slice(page * 6, page * 6 + 6).forEach(({ key, label, voice: local }, i) => {
      const y = 275 + i * 104,
        active = key === selected.key;
      c.fillStyle = active ? '#345646' : '#1a342e';
      c.fillRect(60, y, 1320, 90);
      circle(112, y + 45, 17, active ? mint : gold);
      circle(112, y + 45, active ? 7 : 14, '#10231f');
      text(label, 166, y + 45, 38, active ? mint : ivory, 'Source', 'left', 840);
      text(
        active ? 'Selected' : local ? 'On device' : key === 'auto' ? 'Default' : 'Babel',
        1325,
        y + 45,
        30,
        active ? mint : gold,
        'Source',
        'right',
      );
      buttons.push({
        x: 60,
        y,
        w: 1320,
        h: 90,
        action: () => {
          voice.choose(key);
          voice.speak(current);
          draw();
        },
      });
    });
    if (page)
      button(60, 929, 210, 82, '← Previous', () => {
        page--;
        draw();
      });
    if (page < last)
      button(1170, 929, 210, 82, 'More →', () => {
        page++;
        draw();
      });
    text('Page ' + (page + 1) + ' of ' + (last + 1), 720, 970, 30, ivory, 'Source', 'center');
  }
  window.speechSynthesis?.addEventListener?.('voiceschanged', () => {
    if (picking && (dialog.open || plane.isEnabled())) draw();
  });
  function draw() {
    buttons = [];
    c.fillStyle = '#10231f';
    c.fillRect(0, 0, width, height);
    c.strokeStyle = '#bc9d65';
    c.lineWidth = 3;
    c.strokeRect(14, 14, width - 28, height - 28);
    if (picking) drawVoices();
    else if (screen === 'settings') {
      text('B A B E L    /    S E T T I N G S', 62, 62, 24, gold);
      text('Settings', 62, 117, 64, ivory, 'Babel');
      button(1222, 57, 162, 82, 'Close ×', close);
      line(52, 164, 1386, 164);
      text('Player', 70, 254, 46, mint, 'Babel');
      button(665, 209, 700, 88, 'PC view · ' + avatar.label(), () => {
        avatar.cycle(xr ? plane.rotation.y : undefined);
        draw();
      });
      text('Room pronunciation', 70, 413, 46, mint, 'Babel');
      button(665, 367, 700, 88, voiceOn() ? 'Voice on' : 'Voice off', () => {
        toggleVoice();
        draw();
      });
      button(665, 482, 700, 88, 'Choose voice', () => {
        picking = true;
        const list = voice.choices();
        page = Math.floor(list.indexOf(voice.selected(list)) / 6);
        draw();
      });
      text(voice.selected(voice.choices()).label, 70, 525, 32, ivory, 'Source', 'left', 550);
      button(665, 597, 700, 88, 'Say name again', () => {
        replay();
        draw();
      });
      text(current.name, 70, 640, 32, ivory, 'Source', 'left', 550);
      line(52, 742, 1386, 742);
      const chat = getChat?.();
      if (chat) {
        text('Multiplayer', 70, 842, 46, mint, 'Babel');
        button(665, 798, 700, 88, chat.label, async () => {
          const pending = chat.toggle();
          draw();
          await pending;
          if (plane.isEnabled() || dialog.open) draw();
        });
      }
    } else {
      text('F L O O R   P L A N    /    DEPTH ' + current.depth, 62, 54, 24, gold);
      text(current.name, 62, 116, 60, ivory, 'Babel', 'left', 690);
      button(810, 57, 380, 82, screen === 'plan' ? 'Hierarchy & journey' : '← Floor plan', () => {
        screen = screen === 'plan' ? 'history' : 'plan';
        draw();
      });
      button(1222, 57, 162, 82, 'Close ×', close);
      if (screen === 'plan') {
        plan.draw();
        circle(76, 996, 12, '#ff3838');
        text('You', 102, 996, 30);
        text('▲  Uphill', 210, 996, 29, gold);
        text('D = depth', 405, 996, 29, mint);
        const metres = plan.scale > 30 ? 2 : plan.scale > 12 ? 5 : 10;
        const end = 615 + metres * plan.scale;
        line(615, 1015, end, 1015, ivory, 3);
        for (const x of [615, end]) line(x, 1005, x, 1020, ivory, 3);
        text(metres + ' m', (615 + end) / 2, 980, 26, ivory, 'Source', 'center');
        button(818, 954, 245, 88, 'Find me', plan.centre);
        button(1084, 954, 136, 88, '−', () => plan.zoom(1 / 1.45));
        button(1242, 954, 136, 88, '+', () => plan.zoom(1.45));
      } else {
        line(52, 164, 1386, 164);
        line(716, 190, 716, 947);
        const chain = current.ancestry
          .slice()
          .reverse()
          .map(({ name }, i) => ({ name: name[0].toUpperCase() + name.slice(1), tag: 'Depth ' + i }));
        column(0, chain, 'WordNet hierarchy', 'One shortest path from Entity', gold);
        column(1, history, 'Your journey', 'Rooms visited, including return trips', mint);
      }
    }
    if (xr) {
      tex.getContext().drawImage(canvas, 0, 0);
      tex.update();
    }
  }
  const touches = new Map();
  let dragged = false;
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * width) / r.width, y: ((e.clientY - r.top) * height) / r.height };
  }
  function inside(x, y) {
    if (screen !== 'plan') return false;
    const b = plan.box;
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }
  function activate(x, y) {
    if (inside(x, y)) plan.focus(x, y);
    else buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)?.action();
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    dragged = touches.size > 0;
    touches.set(e.pointerId, point(e));
  };
  canvas.onpointermove = (e) => {
    const a = touches.get(e.pointerId);
    if (!a || !inside(a.x, a.y)) return;
    const p = point(e),
      dx = p.x - a.x,
      dy = p.y - a.y;
    if (!dragged && Math.hypot(dx, dy) < 7) return;
    dragged = true;
    const other = [...touches.values()].find((t) => t !== a);
    if (other) {
      const dist = (t) => Math.max(1, Math.hypot(t.x - other.x, t.y - other.y));
      plan.zoom(dist(p) / dist(a), other.x, other.y);
    } else plan.pan(dx, dy);
    touches.set(e.pointerId, p);
  };
  canvas.onpointerup = (e) => {
    if (!touches.delete(e.pointerId) || dragged) return;
    const { x, y } = point(e);
    activate(x, y);
  };
  canvas.onpointercancel = (e) => touches.delete(e.pointerId);
  canvas.onwheel = (e) => {
    const { x, y } = point(e);
    if (!inside(x, y)) return;
    e.preventDefault();
    plan.zoom(Math.exp(-Math.sign(e.deltaY) * 0.15), x, y);
  };
  function cleanup() {
    touches.clear();
    plan?.close();
    plan = null;
  }
  dialog.oncancel = cleanup;
  function close() {
    cleanup();
    plane.setEnabled(false);
    dialog.close();
  }
  function toggle(view, trail, steps, immersive, settings) {
    if (plane.isEnabled() || dialog.open) {
      close();
      return;
    }
    picking = false;
    screen = settings ? 'settings' : 'plan';
    dialog.setAttribute('aria-label', settings ? 'Babel settings' : 'WordNet floor plan and travel history');
    if (!settings) plan = floorPlan(c, view, trail, () => scene.activeCamera, draw);
    const room = view.room;
    current = room;
    history = steps;
    offsets = [0, 0];
    xr = immersive;
    if (xr) {
      const eye = scene.activeCamera,
        dir = eye.getForwardRay().direction;
      const yaw = Math.atan2(dir.x, dir.z);
      plane.position
        .copyFrom(eye.position)
        .addInPlace(new B.Vector3(1.63 * Math.sin(yaw), -0.06, 1.63 * Math.cos(yaw)));
      plane.rotation.y = yaw;
      plane.setEnabled(true);
    } else dialog.showModal();
    draw();
  }
  function select(ray) {
    const hit = scene.pickWithRay(ray, (m) => m === plane);
    if (!hit?.hit) return;
    const uv = hit.getTextureCoordinates();
    if (uv) activate(uv.x * width, (1 - uv.y) * height);
  }
  return {
    update() {
      if (screen === 'plan') plan?.update();
    },
    toggle,
    close,
    select,
    plane,
    get open() {
      return plane.isEnabled() || dialog.open;
    },
  };
}
