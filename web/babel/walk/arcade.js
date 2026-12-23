import { railway } from './railway.js';
import { river } from './river.js';
import { conservatory } from './garden.js';
import { library } from './library.js';
import { curves, domains, balconies, decks, gates, spans, point } from './atrium.js';
const B = BABYLON,
  pi = Math.PI,
  tau = 2 * pi;
const dark = '#1b2633',
  stone = '#63707a',
  trim = '#ac946e',
  gold = '#ffd994',
  light = '#fff3c8';
export function arcade(scene, nouns, motion) {
  const meshes = [],
    materials = [];
  let seed = 412;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function material(name, w, h, draw, alpha = false) {
    const m = new B.StandardMaterial(name, scene);
    m.emissiveColor = B.Color3.White();
    materials.push(m);
    m.disableLighting = true;
    m.backFaceCulling = false;
    m.fogEnabled = true;
    const tex = new B.DynamicTexture(name, { width: w, height: h }, scene, true);
    draw(tex.getContext(), w, h);
    tex.update(false);
    tex.anisotropicFilteringLevel = 4;
    tex.wrapU = tex.wrapV = B.Texture.WRAP_ADDRESSMODE;
    m.diffuseTexture = tex;
    m.useAlphaFromDiffuseTexture = tex.hasAlpha = alpha;
    return m;
  }
  function batch(name, mat) {
    const pos = [],
      indices = [],
      colors = [],
      uvs = [];
    function quad(a, b, c, d, hex, k = 1, uv = [0, 0, 1, 1]) {
      const j = pos.length / 3,
        rgb = B.Color3.FromHexString(hex);
      for (const [i, p] of [a, b, c, d].entries()) {
        const v = Array.isArray(k) ? k[i] : k;
        pos.push(...p);
        colors.push(v * rgb.r, v * rgb.g, v * rgb.b, 1);
      }
      const [u, v, r, t] = uv;
      uvs.push(u, v, r, v, r, t, u, t);
      indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
    }
    function done() {
      const mesh = new B.Mesh(name, scene),
        data = new B.VertexData();
      data.positions = pos;
      data.indices = indices;
      data.colors = colors;
      data.uvs = uvs;
      data.applyToMesh(mesh);
      mesh.material = mat;
      mesh.isPickable = false;
      meshes.push(mesh);
      return mesh;
    }
    return { quad, done };
  }
  const rock = material('Veined limestone', 256, 256, (c, w, h) => {
    const pixels = c.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const a = (x * tau) / w,
          b = (y * tau) / h;
        const f =
          213 +
          random() * 34 +
          8 * Math.sin(a * 4 + Math.cos(b * 5)) +
          10 * Math.cos(3 * b + 2 * Math.sin(a * 2)) +
          7 * Math.sin(16 * a + 7 * Math.sin(2 * b));
        pixels.data.set([f, f, f, 255], 4 * (x + y * w));
      }
    c.putImageData(pixels, 0, 0);
  });
  // Keep the central geometry together and split distant masonry into
  // sectors so the headset can cull whole sections behind the viewer.
  const center = batch('Celestial galleries', rock);
  const sectors = Array.from({ length: 16 }, (_, i) => batch('Arcade ' + i, rock));
  const world = {
    quad(a, ...rest) {
      const sector = Math.floor(((Math.atan2(a[0], a[2]) + pi) * 16) / tau) % 16;
      const section = a[0] ** 2 + a[2] ** 2 < 400 ? center : sectors[sector];
      section.quad(a, ...rest);
    },
    done() {
      center.done();
      for (const section of sectors) section.done();
    },
  };
  function P(a, r, y, x = 0) {
    const [u, v] = point(a, r, x);
    return [u, y, v];
  }
  function box(b, a, r, y, x, w, h, d, col, k = 1) {
    const pt = (i, j, l) => P(a, r + (d * l) / 2, y + (h * j) / 2, x + (w * i) / 2);
    for (const s of [-1, 1]) {
      b.quad(pt(-1, 1, s), pt(1, 1, s), pt(1, -1, s), pt(-1, -1, s), col, [
        0.77 * k,
        0.77 * k,
        0.51 * k,
        0.51 * k,
      ]);
      b.quad(pt(s, 1, -1), pt(s, 1, 1), pt(s, -1, 1), pt(s, -1, -1), col, 0.56 * k);
      b.quad(pt(-1, s, -1), pt(1, s, -1), pt(1, s, 1), pt(-1, s, 1), col, s > 0 ? k : 0.26 * k);
    }
  }
  function ring(r, t, y, h, color, k = 1, n = 120) {
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n,
        b = (tau * (i + 1)) / n;
      world.quad(P(a, r, y), P(b, r, y), P(b, t, y), P(a, t, y), color, k);
      for (const u of [r, t])
        world.quad(P(a, u, y), P(b, u, y), P(b, u, y - h), P(a, u, y - h), color, [
          k * 0.86,
          k * 0.86,
          k * 0.31,
          k * 0.31,
        ]);
    }
  }
  const sky = material('The oculus', 2048, 1024, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h);
    for (const [p, v] of [
      [0, '#fffae4'],
      [0.09, '#87a7c3'],
      [0.29, '#14294a'],
      [0.6, '#54768f'],
      [1, '#040b19'],
    ])
      grad.addColorStop(p, v);
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 1300; i++) {
      const x = random() * w,
        y = 120 + 180 * Math.sin((2 * tau * x) / w) + random() * 150,
        r = 10 + 80 * random();
      for (const u of [x, x - w, x + w]) {
        const g = c.createRadialGradient(u, y, 0, u, y, r);
        g.addColorStop(0, i % 3 ? '#3a719a17' : '#d1978317');
        g.addColorStop(1, '#05112400');
        c.fillStyle = g;
        c.fillRect(u - r, y - r, 2 * r, 2 * r);
      }
    }
    for (let i = 0; i < 7300; i++) {
      const x = random() * w,
        y = random() * h,
        s = random() ** 6 * 1.65 + 0.35;
      c.fillStyle = i % 2 ? '#ffebc1c0' : '#b9dfffcc';
      c.fillRect(x, y, s, s);
      if (s > 1.92) {
        c.fillRect(x - 3, y, 8, 0.45);
        c.fillRect(x, y - 3, 0.45, 8);
      }
    }
  });
  sky.fogEnabled = false;
  const heavens = batch('Firmament', sky);
  function dome(i, j) {
    const a = (tau * i) / 64,
      t = (pi * j) / 32;
    return P(a, 100 * Math.sin(t), 100 * Math.cos(t));
  }
  for (let i = 0; i < 64; i++)
    for (let j = 0; j < 32; j++)
      heavens.quad(dome(i, j), dome(i + 1, j), dome(i + 1, j + 1), dome(i, j + 1), '#ffffff', 1, [
        i / 64,
        j / 32,
        (i + 1) / 64,
        (j + 1) / 32,
      ]);
  heavens.done().infiniteDistance = true;
  // Cut stone voussoirs, with intrados and projecting archivolts.
  function arch(a, r, y, w, h, depth, col, k = 1, n = 16, offset = 0, target = world) {
    for (let i = 0; i < n; i++) {
      const p = (j, l, d) =>
        P(
          a,
          r + depth * d,
          y + (w + l) * Math.sin((pi * j) / n),
          offset + (w + l) * Math.cos((pi * j) / n),
        );
      for (const s of [0, 1])
        target.quad(p(i, h, s), p(i + 1, h, s), p(i + 1, 0, s), p(i, 0, s), col, k * (i % 2 ? 0.94 : 1));
      target.quad(p(i, 0, 0), p(i + 1, 0, 0), p(i + 1, 0, 1), p(i, 0, 1), col, k * 0.56);
      target.quad(p(i, h, 0), p(i + 1, h, 0), p(i + 1, h, 1), p(i, h, 1), col, k * 0.74);
    }
  }
  for (let j = -2; j < 4; j++) {
    const y = 10 * j - 2,
      r = 47 + j * 0.45,
      n = 32;
    ring(r - 1, r + 1, y, 1.15, stone, 0.95);
    ring(r - 1.14, r + 1, y - 0.19, 0.18, trim);
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n,
        b = a + pi / n,
        k = 0.57 + random() * 0.72;
      box(world, b, r, y + 4, 0, 1.45, 8, 2, dark, 1.4 * k);
      box(world, b, r - 1, y + 2.6, 0, 0.79, 5.2, 0.51, stone, k);
      for (const dy of [0.32, 5.12, 5.51]) box(world, b, r - 0.45, y + dy, 0, 2, 0.29, 2.1, trim, k);
      arch(a, r - 1, y + 5.55, 3.8, 0.87, 2, stone, k, 12);
      arch(a, r - 1.1, y + 5.55, 3.79, 0.15, 0.22, trim, k, 12);
      if ((i + j) % 3 === 0) box(world, b, r - 1.5, y + 3.45, 0, 0.15, 1.85, 0.1, gold, 1.5);
    }
  }
  for (const y of balconies) {
    ring(42, 46.6, y, 0.65, stone, 1.15, 192);
    ring(41.96, 42.15, y + 0.018, 0.2, trim, 1.35, 192);
    for (const r of [42.55, 45.92]) ring(r, r + 0.055, y + 0.02, 0.03, gold, 1, 192);
    for (let i = 0; i < 64; i++) {
      const a = (i * tau) / 64;
      box(world, a, 44.3, y + 0.013, 0, 0.026, 0.018, 4.27, trim);
    }
  }
  // A dotted arc joins each rising flight to the next across the landing.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * pi) / 4;
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      const angle = a - ((1 - t) * pi) / 15;
      box(world, angle, 43, 24.052, 0, 0.29, 0.025, 0.13, k < 8 ? '#86ffe0' : '#dfbaff', 1.45);
    }
  }
  for (const { path, stage } of curves) {
    const glowColor = stage ? '#dfbaff' : '#86ffe0';
    function edge(p, side, y) {
      return [p.x + side * Math.cos(p.yaw), y, p.z - side * Math.sin(p.yaw)];
    }
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        h = b.y;
      const strip = (u, v, y, col, k) =>
        world.quad(edge(a, u, y), edge(a, v, y), edge(b, v, y), edge(b, u, y), col, k);
      strip(-1.85, 1.85, h, stone, 1.46);
      strip(-1.85, 1.85, h - 0.4, dark, 1.25);
      world.quad(
        edge(a, -1.85, h),
        edge(a, 1.85, h),
        edge(a, 1.85, h - 0.4),
        edge(a, -1.85, h - 0.4),
        trim,
        [1.15, 1.15, 0.42, 0.42],
      );
      for (const s of [-1, 1]) {
        const u = s * 1.76;
        strip(s * 1.28, s * 1.36, h + 0.008, glowColor, 1.23);
        world.quad(
          edge(a, s * 1.85, h),
          edge(b, s * 1.85, h),
          edge(b, s * 1.85, h - 0.4),
          edge(a, s * 1.85, h - 0.4),
          stone,
          0.8,
        );
        world.quad(
          edge(a, u, a.y + 1),
          edge(b, u, b.y + 1),
          edge(b, u, b.y + 0.9),
          edge(a, u, a.y + 0.9),
          trim,
        );
        world.quad(
          edge(a, u - 0.055, a.y + 1),
          edge(b, u - 0.055, b.y + 1),
          edge(b, u + 0.055, b.y + 1),
          edge(a, u + 0.055, a.y + 1),
          gold,
          1.2,
        );
        if (i % 3 === 1 || i === path.length - 1) {
          const p = i === path.length - 1 ? b : a;
          const [x, , z] = edge(p, u, 0);
          box(world, 0, z, p.y + 0.5, x, 0.092, 1, 0.092, trim);
        }
      }
    }
  }
  for (const [d, [l, r]] of decks.entries()) {
    const y = d * 6;
    for (let t = l; t < r; t++) {
      const n = r === 10 ? 64 : r === 25 ? 128 : 192;
      for (let i = 0; i < n; i++) {
        const a = (tau * i) / n,
          e = a + tau / n;
        const m = 0.82 + random() * 0.27;
        world.quad(
          P(a, t, y),
          P(e, t, y),
          P(e, t + 1, y),
          P(a, t + 1, y),
          i % 3 ? '#889099' : '#9f9e96',
          [0.66 * m, 0.7 * m, m, m],
        );
      }
    }
    for (const u of [l, r])
      if (u) {
        ring(u - 0.075, u + 0.075, y + 0.018, 0.53, trim);
        ring(u - 0.04, u + 0.04, y - 0.6, 0.19, stone);
        ring(u + (u === r ? -0.49 : 0.42), u + (u === r ? -0.42 : 0.49), y + 0.025, 0.02, gold);
      }
    for (let i = 0; i < 24; i++) {
      const a = (i * tau) / 24;
      box(world, a, r - 1.5, y - 9, 0, 1.13, 16, 1.13, stone);
      for (let k = 0; k < 4; k++)
        box(
          world,
          a,
          r - 1.5,
          y - 0.56 - k * 0.52,
          0,
          3.45 - k * 0.63,
          0.53,
          3.45 - k * 0.63,
          k === 1 ? trim : stone,
        );
    }
  }
  for (const r of [2.4, 2.54, 4.96, 5.09, 7.3]) ring(r, r + 0.046, 0.035, 0.01, trim, 1.55);
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24;
    for (const s of [-1, 1])
      world.quad(
        P(a, 0, 0.037),
        P(a, 0.95, 0.037, s * 0.116),
        P(a, i % 3 ? 2.36 : 4.85, 0.037),
        P(a, 0, 0.037),
        s > 0 ? trim : dark,
      );
  }
  function rail(b, a, r, y, x, len, dy = 0) {
    const end = r + len;
    for (const h of [0.48, 1]) {
      for (const side of [-0.045, 0.045])
        b.quad(
          P(a, r, y + h, x + side),
          P(a, end, y + dy + h, x + side),
          P(a, end, y + dy + h - 0.07, x + side),
          P(a, r, y + h - 0.07, x + side),
          trim,
        );
      b.quad(
        P(a, r, y + h, x - 0.045),
        P(a, end, y + dy + h, x - 0.045),
        P(a, end, y + dy + h, x + 0.045),
        P(a, r, y + h, x + 0.045),
        gold,
      );
    }
    for (let i = 0, n = Math.ceil(len / 1.26); i <= n; i++) {
      box(b, a, r + (len * i) / n, y + 0.5 + (dy * i) / n, x, 0.08, 1, 0.08, trim);
      box(b, a, r + (len * i) / n, y + 1 + (dy * i) / n, x, 0.135, 0.12, 0.135, gold);
    }
  }
  const liftMeshes = [];
  for (const s of spans) {
    const { a, r, d } = s,
      y = d * 6;
    if (!s.lift) {
      for (let i = 0; i < 32; i++) {
        const z = r + ((i + 0.5) * 10) / 32,
          h = y + (6 * (i + 1)) / 32;
        box(world, a, z, h - 0.24, 0, 3.8, 0.47, 0.322, '#b1aa9c');
        box(world, a, z - 0.146, h - 0.025, 0, 3.8, 0.05, 0.043, trim, 1.3);
      }
      for (const side of [-1, 1]) rail(world, a, r, y, side * 1.78, 10, 6);
    } else {
      const car = batch('Panorama lift', rock);
      box(car, a, r + 2.32, y - 0.23, 0, 4, 0.46, 4.96, dark, 1.65);
      box(world, a, r + 7.47, y + 5.73, 0, 4, 0.54, 5.34, stone);
      for (const side of [-1, 1]) {
        rail(car, a, r, y, side * 1.9, 4.8);
        rail(world, a, r + 4.8, y + 6, side * 1.9, 5.2);
        for (const k of [0.1, 4.7]) {
          box(world, a, r + k, y + 1, side * 2.15, 0.22, 16, 0.22, trim);
          box(world, a, r + k, y + 3.1, side * 2.15, 0.065, 11, 0.27, '#91ffff', 1.45);
          box(car, a, r + k, y + 1.6, side * 1.91, 0.12, 3.2, 0.12, trim);
        }
        box(car, a, r + 2.4, y + 0.012, side * 1.68, 0.06, 0.02, 4.75, '#80faff', 1.35);
        box(car, a, r + 2.4, y + 3.22, side * 1.9, 0.13, 0.12, 4.78, trim);
      }
      for (const k of [0.1, 4.7]) {
        box(car, a, r + k, y + 3.22, 0, 4, 0.11, 0.14, trim);
        box(car, a, r + k, y + 0.008, 0, 3.65, 0.016, 0.06, '#80faff', 1.4);
      }
      for (let i = 0; i < 48; i++) {
        const p = (j, l) =>
          P(a, r + 2.4 + l * Math.sin((j * tau) / 48), y + 0.025, l * Math.cos((j * tau) / 48));
        car.quad(p(i, 1.06), p(i + 1, 1.06), p(i + 1, 1.14), p(i, 1.14), '#80ffff', 1.4);
      }
      liftMeshes.push(car.done());
    }
  }
  const label = material('Gates of Babel', 2048, 2048, (c) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const names = [
      ...gates.map((g) => nouns.get(g.id).name),
      '↑   LIFT   ↑',
      '↓   LIFT   ↓',
      ...domains.map((g) => g.label),
      '↑ Skywalk',
      '↓ Crown',
      '↑ Eight Gates',
      '↓ Skywalk',
    ];
    names.forEach((name, i) => {
      const x = (i % 4) * 512,
        y = Math.floor(i / 4) * 200;
      c.fillStyle = '#102536';
      c.fillRect(x, y, 512, 200);
      c.lineWidth = 6;
      c.strokeStyle = '#cba96f';
      c.strokeRect(x + 6, y + 7, 500, 186);
      c.font = 'bold 80px Babel';
      c.fillStyle = i < 18 ? '#ffebc5' : '#88ffff';
      c.fillText(name.toUpperCase(), x + 256, y + 103, 458);
    });
  });
  label.backFaceCulling = false;
  const signs = batch('Inscriptions', label);
  function plaque(a, r, y, i, w, h, side = 1) {
    const u = (i % 4) * 0.25,
      v = (Math.floor(i / 4) * 200) / 2048,
      x = (w / 2) * side;
    signs.quad(P(a, r, y + h, -x), P(a, r, y + h, x), P(a, r, y, x), P(a, r, y, -x), '#ffffff', 1, [
      u,
      v,
      u + 0.25,
      v + 200 / 2048,
    ]);
  }
  for (const { path, stage } of curves) {
    for (const end of [0, 1]) {
      const p = path[end ? path.length - 1 : 0],
        a = Math.atan2(p.x, p.z),
        r = Math.hypot(p.x, p.z);
      for (const side of [-1, 1]) box(world, a, r, p.y + 1.6, side * 1.85, 0.13, 3.2, 0.13, trim);
      box(world, a, r, p.y + 3, 0, 3.84, 0.66, 0.16, dark);
      for (const side of [-1, 1])
        plaque(
          a,
          r - side * 0.09,
          p.y + 2.7,
          28 + stage * 2 + (side === 1 ? 1 - end : end),
          3.8,
          0.61,
          side,
        );
    }
  }
  for (const s of spans)
    if (s.lift) {
      plaque(s.a, s.r + 0.1, s.d * 6 + 2.65, 18, 2, 0.56);
      plaque(s.a, s.r + 4.7, s.d * 6 + 8.65, 19, 2, 0.56, -1);
      plaque(s.a, s.r + 4.68, s.d * 6 + 8.65, 18, 2, 0.56);
      plaque(s.a, s.r + 0.12, s.d * 6 + 2.65, 19, 2, 0.56, -1);
    }
  const aura = material(
    'Luminous mist',
    256,
    256,
    (c, w, h) => {
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, '#fffadaec');
      g.addColorStop(0.4, '#ffb46166');
      g.addColorStop(1, '#ffb15100');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    },
    true,
  );
  aura.alphaMode = B.Engine.ALPHA_ADD;
  const glow = batch('Lanterns', aura);
  const glass = material('Opaline glass', 256, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    for (const [k, v] of [
      [0, '#fff6bc'],
      [0.25, '#b28778'],
      [0.58, '#6b5770'],
      [0.9, '#ffba80'],
      [1, '#fff9ce'],
    ])
      g.addColorStop(k, v);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 800; i++) {
      c.fillStyle = '#fff9da99';
      c.fillRect(random() * w, random() * h, random() * 3, random() * 4);
    }
  });
  const windows = batch('Thresholds', glass);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 16; i++) {
      const a = ((i * 2 + (j % 2)) * tau) / 32,
        r = 48 + j * 0.45,
        y = j * 10 - 2;
      if (j === 2 && i === 0) continue;
      glow.quad(
        P(a, r, y + 9, -5),
        P(a, r, y + 9, 5),
        P(a, r, y - 1, 5),
        P(a, r, y - 1, -5),
        '#ffdfb4',
        0.87,
      );
      if ((i + j) % 3 === 0) {
        windows.quad(
          P(a, r, y + 4.5, -1.2),
          P(a, r, y + 4.5, 1.2),
          P(a, r, y, 1.2),
          P(a, r, y, -1.2),
          '#ffdcac',
        );
        arch(a, r - 0.2, y + 4.5, 1.2, 0.26, 0.4, trim, 1.4, 8);
      }
    }
  for (const [i, g] of [...gates, ...domains].entries()) {
    const { a, r } = g,
      y = g.d * 6,
      k = 1.48,
      h = y + 3.26;
    arch(a, r - 0.27, h, k, 0.57, 0.6, stone, 1.43);
    arch(a, r - 0.32, h, k - 0.01, 0.085, 0.67, light, 1.65);
    arch(a, r - 0.34, h, k + 0.39, 0.105, 0.71, trim, 1.3);
    arch(a, r - 0.25, h, k + 0.58, 0.14, 0.56, dark, 1.4);
    for (const side of [-1, 1]) {
      box(world, a, r, y + 1.63, side * 1.81, 0.69, 3.26, 0.69, stone);
      box(world, a, r, y + 1.63, side * 1.45, 0.082, 3.26, 0.76, light, 1.55);
      for (const t of [0.18, 0.47, 3.15, 3.34])
        box(world, a, r, y + t, side * 1.83, 0.87, 0.17, 0.9, t === 0.18 ? stone : trim, 1.25);
      for (let j = 0; j < 3; j++)
        box(world, a, r - 0.39, y + 1.76, side * (1.64 + 0.16 * j), 0.09, 2.52, 0.11, trim);
    }
    windows.quad(
      P(a, r, h, -k),
      P(a, r, h, k),
      P(a, r, y, k),
      P(a, r, y, -k),
      '#ffffff',
      1,
      [0, 0.32, 1, 1],
    );
    for (let j = 0; j < 24; j++) {
      const x1 = k * (j / 12 - 1),
        x2 = k * ((j + 1) / 12 - 1);
      const high = (x) => P(a, r, h + Math.sqrt(Math.max(0, k * k - x * x)), x);
      windows.quad(high(x1), high(x2), P(a, r, h, x2), P(a, r, h, x1), '#ffffff', 1, [
        j / 24,
        0,
        (j + 1) / 24,
        0.32,
      ]);
    }
    glow.quad(
      P(a, r - 0.5, y + 6, -4),
      P(a, r - 0.5, y + 6, 4),
      P(a, r - 0.5, y - 2, 4),
      P(a, r - 0.5, y - 2, -4),
      '#ffe3bd',
      0.52,
    );
    glow.quad(
      P(a, r + 1.45, y + 0.055, -2.8),
      P(a, r + 1.45, y + 0.055, 2.8),
      P(a, r - 3.85, y + 0.055, 2.8),
      P(a, r - 3.85, y + 0.055, -2.8),
      '#ffd9a1',
      0.84,
    );
    box(world, a, r, y + 5.59, 0, 3.85, 0.88, 0.36, dark);
    for (const s of [-1, 1]) plaque(a, r - s * 0.19, y + 5.18, i >= 18 ? i + 2 : i, 3.8, 0.82, s);
  }
  const updateLibrary = library(
    { batch, material, rock, box, arch, windows, glow, random },
    motion.link,
  );
  updateLibrary();
  const startGarden = meshes.length;
  conservatory({ batch, material, rock, box, random });
  const garden = meshes.slice(startGarden);
  const firstRiver = meshes.length;
  const updateBoat = river({ batch, material, rock, box, random }, motion.link.boat);
  const gorge = meshes.slice(firstRiver);
  const firstRail = meshes.length;
  const updateRail = railway({ batch, material, rock, box }, motion.link.train);
  const railwayMeshes = meshes.slice(firstRail);
  world.done();
  windows.done();
  signs.done();
  glow.done();
  const exterior = meshes.filter(
    (m) =>
      m.name.startsWith('Arcade ') ||
      [
        'Celestial galleries',
        'Firmament',
        'Reading room',
        'Mind rotunda',
        'Book stacks',
        'Thresholds',
        'Inscriptions',
        'Terrace',
      ].includes(m.name),
  );
  let underground = false;
  return {
    update() {
      if (underground !== motion.height < -3) {
        underground = motion.height < -3;
        for (const m of exterior) m.setEnabled(!underground);
      }
      const z = scene.activeCamera.position.z;
      for (const m of garden) m.setEnabled(z > 42);
      for (const m of gorge) m.setEnabled(z > 88);
      for (const m of railwayMeshes) m.setEnabled(scene.activeCamera.position.x > 42);
      updateRail();
      updateBoat();
      updateLibrary();
      liftMeshes.forEach((m, i) => (m.position.y = motion.lifts[i].y));
    },
    dispose() {
      for (const m of meshes) m.dispose();
      for (const m of materials) m.dispose(false, true);
    },
  };
}
