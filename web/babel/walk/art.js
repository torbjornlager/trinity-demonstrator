import { rise, steps } from './stairs.js';
import { hound, stand } from '../gallery/dog.js';
import { puppy } from './floor.js';
const B = BABYLON,
  H = 4.25;
const brass = '#e1b273',
  dark = '#362218',
  gold = '#ffd589';
function paint(c, color, x, y, w, h) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function border(c, color, x, y, w, h, n) {
  c.strokeStyle = color;
  c.lineWidth = n;
  c.strokeRect(x, y, w, h);
}
function gradient(c, ...stops) {
  const g = c.createLinearGradient(0, 0, 0, 1024);
  for (const [p, k] of stops) g.addColorStop(p, k);
  return g;
}
function glow(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, '#ffb93400');
  paint(c, g, x - r, y - r, 2 * r, 2 * r);
}
function diamond(c, x, y, size, color, weight) {
  c.save();
  c.translate(x, y);
  c.rotate(Math.PI / 4);
  border(c, color, -size / 2, -size / 2, size, size, weight);
  c.restore();
}
// Four seamless surfaces and one white swatch for solid coloured trim.
function atlas(c) {
  let seed = 812;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function tile(i, fn) {
    c.save();
    c.translate((i % 2) * 1024, Math.floor(i / 2) * 1024);
    c.beginPath();
    c.rect(0, 0, 1024, 1024);
    c.clip();
    fn();
    const data = c.getImageData((i % 2) * 1024, Math.floor(i / 2) * 1024, 1024, 1024);
    for (let j = 0; j < data.data.length; j += 4) {
      const n = (random() - 0.5) * 17;
      for (let k = 0; k < 3; k++) data.data[j + k] += n;
    }
    c.putImageData(data, (i % 2) * 1024, Math.floor(i / 2) * 1024);
    c.restore();
  }
  tile(0, () => {
    paint(
      c,
      gradient(
        c,
        [0, '#2f211b'],
        [0.11, '#856944'],
        [0.4, '#ecd19c'],
        [0.68, '#b89868'],
        [0.7, '#977449'],
        [1, '#3b2518'],
      ),
      0,
      0,
      1024,
      1024,
    );
    for (let x = 0; x < 1024; x += 128) {
      border(c, '#765c362b', x + 6, 115, 116, 570, 3);
      for (let y = 150; y < 660; y += 80) {
        diamond(c, x + 64, y, 18, '#70512b25', 3);
        diamond(c, x + 64, y, 7, '#775b3730', 2);
      }
    }
    paint(c, '#193d3b', 0, 700, 1024, 324);
    for (let x = 0; x < 1024; x += 256) {
      for (const [inset, col, line] of [
        [10, '#0e2322', 7],
        [17, '#528277', 3],
        [27, '#102a26', 5],
        [33, '#c0965477', 2],
      ])
        border(c, col, x + inset, 720 + inset, 256 - inset * 2, 260 - inset * 2, line);
      diamond(c, x + 128, 850, 33, '#bf965f99', 3);
    }
    for (const [y, h, col] of [
      [0, 80, dark],
      [38, 6, brass],
      [69, 6, '#936e43'],
      [80, 20, '#14423c'],
      [100, 5, brass],
      [700, 24, dark],
      [702, 5, brass],
      [730, 4, '#9b7649'],
      [972, 52, '#372319'],
      [977, 5, brass],
    ])
      paint(c, col, 0, y, 1024, h);
    const ambient = c.createLinearGradient(0, 0, 1024, 0);
    for (const [x, col] of [
      [0, '#27170655'],
      [0.25, '#00000000'],
      [0.75, '#00000000'],
      [1, '#27170655'],
    ])
      ambient.addColorStop(x, col);
    paint(c, ambient, 0, 0, 1024, 1024);
    glow(c, 512, 440, 440, '#ffd5824d');
    paint(c, gradient(c, [0, '#00000000'], [0.88, '#00000000'], [1, '#00000099']), 0, 0, 1024, 1024);
  });
  tile(1, () => {
    paint(c, '#362117', 0, 0, 1024, 1024);
    for (let y = 0; y < 1024; y += 64)
      for (let x = ((y / 64) % 2) * 256 - 512; x < 1024; x += 512) {
        paint(
          c,
          'hsl(' + (26 + random() * 6) + ' 43% ' + (36 + random() * 12) + '%)',
          x + 1,
          y + 1,
          510,
          62,
        );
        for (let i = 0; i < 36; i++)
          paint(
            c,
            random() < 0.5 ? '#38150822' : '#ffce9226',
            x + random() * 220,
            y + random() * 62,
            random() * 280,
            1 + random() * 2,
          );
      }
  });
  tile(2, () => {
    paint(c, '#893832', 0, 0, 1024, 1024);
    for (let x = 0; x <= 1024; x += 64)
      for (let y = 0; y <= 1024; y += 64) diamond(c, x, y, 40, '#d27a4e66', 4);
    for (const [i, w, col] of [
      [8, 16, '#3c2220'],
      [22, 6, brass],
      [60, 66, '#163e40'],
      [95, 4, brass],
      [116, 6, '#d69557'],
      [132, 2, gold],
    ])
      border(c, col, i, i, 1024 - 2 * i, 1024 - 2 * i, w);
    for (let i = 0; i < 4; i++) {
      for (let j = 64; j < 995; j += 64) {
        diamond(c, j, 60, 31, brass, 4);
        diamond(c, j, 60, 12, '#ba5840', 6);
      }
      c.translate(1024, 0);
      c.rotate(Math.PI / 2);
    }
    for (let i = 0; i < 8; i++) {
      c.translate(512, 512);
      c.rotate(Math.PI / 4);
      c.translate(-512, -512);
      diamond(c, 512, 365, 167, '#e1a564', 7);
      diamond(c, 512, 365, 141, '#492523', 5);
    }
    diamond(c, 512, 512, 112, gold, 9);
    diamond(c, 512, 512, 67, brass, 8);
  });
  tile(3, () => {
    paint(c, '#564638', 0, 0, 1024, 1024);
    for (let x = 0; x < 1024; x += 128)
      for (let y = 0; y < 1024; y += 128) {
        const light = (x + y) % 256 === 0;
        paint(c, light ? '#bbaa8c' : '#a7977e', x + 2, y + 2, 124, 124);
        border(c, '#f1deb966', x + 4, y + 4, 120, 120, 2);
        c.save();
        c.translate(x + 64, y + 64);
        c.rotate(Math.PI / 4);
        paint(c, '#324849', -20, -20, 40, 40);
        border(c, brass, -18, -18, 36, 36, 3);
        c.restore();
      }
  });
  paint(c, 'white', 0, 0, 24, 24);
}
function material(scene, name, w, h, draw) {
  const mat = new B.StandardMaterial(name, scene);
  mat.disableLighting = true;
  mat.emissiveColor = B.Color3.White();
  mat.backFaceCulling = false;
  const tex = new B.DynamicTexture(name, { width: w, height: h }, scene, true);
  draw(tex.getContext());
  tex.update(false);
  tex.anisotropicFilteringLevel = 4;
  mat.diffuseTexture = tex;
  return mat;
}
// Coordinates are supplied clockwise from the top left of each inscription.
function batch(scene, mat, name) {
  let positions = [],
    indices = [],
    uvs = [],
    colors = [];
  function face(a, b, d, e, color, light = 1, uv = [0.005, 0.005, 0.006, 0.006]) {
    const n = positions.length / 3,
      rgb = B.Color3.FromHexString(color);
    let i = 0;
    for (const p of [a, b, d, e]) {
      positions.push(...p);
      const k = typeof light === 'number' ? light : light[i++];
      colors.push(rgb.r * k, rgb.g * k, rgb.b * k, 1);
    }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    const [u, v, s, t] = uv;
    uvs.push(u, v, s, v, s, t, u, t);
  }
  function done(part = name) {
    const m = new B.Mesh(part, scene),
      data = new B.VertexData();
    Object.assign(data, { positions, colors, indices, uvs });
    data.applyToMesh(m);
    m.material = mat;
    m.isPickable = false;
    positions = [];
    colors = [];
    indices = [];
    uvs = [];
    return m;
  }
  function box(x, y, z, w, h, d, col) {
    const l = x - w / 2,
      r = x + w / 2,
      t = y + h / 2,
      b = y - h / 2,
      f = z - d / 2,
      k = z + d / 2;
    face([l, t, f], [r, t, f], [r, b, f], [l, b, f], col);
    face([l, t, k], [r, t, k], [r, b, k], [l, b, k], col, 0.88);
    for (const a of [l, r]) face([a, t, f], [a, t, k], [a, b, k], [a, b, f], col, 0.74);
    for (const v of [b, t]) face([l, v, k], [r, v, k], [r, v, f], [l, v, f], col, v === b ? 0.68 : 1);
  }
  return { face, box, done };
}
const uv = (i) => [
  (i % 2) * 0.5 + 0.002,
  Math.floor(i / 2) * 0.5 + 0.002,
  (i % 2) * 0.5 + 0.498,
  Math.floor(i / 2) * 0.5 + 0.498,
];
function surface(b, l, n, r, s, y, tile, color = '#ffffff', shade = 1) {
  b.face([l, y, n], [r, y, n], [r, y, s], [l, y, s], color, shade, uv(tile));
}
// Split only patches crossed by the openings. The slab, parquet and
// ceiling must all agree on the same pair of rectangular voids.
function pierced(b, holes, l, n, r, s, ...args) {
  const cut = holes?.find((h) => h.left < r && h.right > l && h.s < n && h.n > s);
  if (!cut) return surface(b, l, n, r, s, ...args);
  const left = Math.max(l, cut.left),
    right = Math.min(r, cut.right);
  if (l < left) pierced(b, holes, l, n, left, s, ...args);
  if (r > right) pierced(b, holes, right, n, r, s, ...args);
  if (n > cut.n) pierced(b, holes, left, n, right, cut.n, ...args);
  if (s < cut.s) pierced(b, holes, left, cut.s, right, s, ...args);
}
function wall(b, x, z, X, Z, shade = 1, tint = '#ffffff') {
  const pieces = Math.ceil(Math.hypot(X - x, Z - z) / 4.5);
  for (let i = 0; i < pieces; i++) {
    const a = x + ((X - x) * i) / pieces,
      h = z + ((Z - z) * i) / pieces,
      u = x + ((X - x) * (i + 1)) / pieces,
      v = z + ((Z - z) * (i + 1)) / pieces;
    b.face([a, H, h], [u, H, v], [u, 0, v], [a, 0, h], tint, shade, uv(0));
  }
}
function opening(b, q) {
  const { cx: x, n: z, door: r } = q,
    spring = 2.03;
  for (const sign of [-1, 1]) {
    const a = x + sign * (r + 0.09);
    b.box(a, 1, z, 0.18, 2.08, 0.27, dark);
    b.box(a, 1, z, 0.036, 2.08, 0.28, brass);
    for (const y of [0.13, 1.96]) b.box(a, y, z, 0.27, 0.25, 0.32, dark);
    for (const y of [0.23, 2.02]) b.box(a, y, z, 0.28, 0.036, 0.34, brass);
  }
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 24,
      h = ((i + 1) * Math.PI) / 24;
    const pt = (t, r, d) => [x + r * Math.cos(t), spring + r * Math.sin(t), z + d];
    const top = (t) => [x + r * Math.cos(t), H, z];
    const u = (t) => 0.25 + 0.22 * Math.cos(t),
      v = (t) => ((H - spring - r * Math.sin(t)) / H) * 0.5;
    b.face(top(a), top(h), pt(h, r, 0), pt(a, r, 0), '#ffffff', 1, [u(a), 0.002, u(h), v(h)]);
    b.face(pt(a, r, -0.135), pt(h, r, -0.135), pt(h, r, 0.135), pt(a, r, 0.135), dark);
    for (const side of [-0.135, 0.135])
      for (const [inset, w, col] of [
        [0, 0.028, gold],
        [0.028, 0.138, dark],
        [0.166, 0.018, brass],
      ])
        b.face(
          pt(a, r + inset, side),
          pt(h, r + inset, side),
          pt(h, r + inset + w, side),
          pt(a, r + inset + w, side),
          col,
        );
  }
}
function shell(scene, mat, q, elevation) {
  const b = batch(scene, mat, 'Room ' + q.id);
  const { l, r, s, n, cx: x, cz: z, door, w, h } = q;
  const hue = ['#fff2dc', '#fff8e0', '#efe3c9', '#efe2cc'][q.id % 4];
  const tone = ['#ffe9db', '#fffdf1', '#d5e8ff', '#f2d5a5', '#c1ece1', '#f5dacd'][q.id % 6];
  wall(b, l, n, x - door, n, 1, tone);
  wall(b, x + door, n, r, n, 1, tone);
  wall(b, l, s, r, s, 0.87, tone);
  wall(b, l, s, l, n, 0.83, tone);
  wall(b, r, s, r, n, 0.79, tone);
  opening(b, q);
  const nx = Math.ceil(w / 3.5),
    nz = Math.ceil(h / 3.5);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const a = l + (i * w) / nx,
        d = a + w / nx,
        e = n - (j * h) / nz,
        f = e - h / nz;
      const light = (x, z) => Math.min(1.13, 0.53 + 0.38 * Math.min(x - l, r - x, z - s, n - z));
      pierced(b, q.flights, a, e, d, f, 0.008, 1, hue, [
        light(a, e),
        light(d, e),
        light(d, f),
        light(a, f),
      ]);
      pierced(b, q.flight ? [q.flight] : null, a, e, d, f, H - 0.015, 1, '#624f3e', 0.78);
    }
  const rw = q.flights ? 0.69 : Math.min(w * 0.53, h * 0.65, 3.8) / 2;
  const rugX = x;
  surface(
    b,
    rugX - rw,
    z + rw,
    rugX + rw,
    z - rw,
    0.018,
    2,
    ['#ffebc8', '#f3c390', '#96dfff', '#ffe3cc'][q.id % 4],
  );
  for (const sign of [-1, 1]) {
    const u = x + sign * (door + 0.51);
    for (const side of [-1, 1]) {
      const v = n + side * 0.18;
      b.box(u, 2.52, v, 0.12, 0.43, 0.13, '#fff2bf');
      b.box(u, 2.52, n + side * 0.08, 0.16, 0.52, 0.11, dark);
      for (const y of [2.28, 2.76]) b.box(u, y, v, 0.21, 0.062, 0.21, brass);
      for (const k of [-0.058, 0.058]) b.box(u + k, 2.52, v, 0.018, 0.45, 0.14, brass);
    }
  }
  for (const sign of [-1, 1]) {
    b.box(x + sign * (w / 2 - 0.14), H - 0.16, z, 0.32, 0.32, h, dark);
    if (sign !== q.flight?.dir) b.box(x, H - 0.16, z + sign * (h / 2 - 0.14), w, 0.32, 0.32, dark);
    b.box(x + sign * (w / 2 - 0.42), H - 0.07, z, 0.05, 0.14, h, brass);
    if (sign !== q.flight?.dir) b.box(x, H - 0.07, z + sign * (h / 2 - 0.42), w, 0.14, 0.05, brass);
    b.box(x + sign * (w / 2 - 0.09), 0.11, z, 0.18, 0.22, h, '#332519');
    for (const dz of [n, s]) {
      const px = x + sign * (w / 2 - 0.07);
      b.box(px, H / 2, dz, 0.22, H, 0.21, dark);
      b.box(px, H / 2, dz, 0.23, H - 0.6, 0.044, '#a8824e');
    }
  }
  // A pendant with a brass frame and warm glass.
  b.box(x, 3.97, z, 0.05, 0.65, 0.05, dark);
  b.box(x, 3.54, z, 0.6, 0.36, 0.6, '#fff2be');
  for (const y of [3.34, 3.73]) b.box(x, y, z, 0.72, 0.05, 0.72, brass);
  for (const xx of [-0.27, 0.27])
    for (const zz of [-0.27, 0.27]) b.box(x + xx, 3.54, z + zz, 0.04, 0.39, 0.04, dark);
  const m = b.done();
  m.position.y = elevation;
  m.freezeWorldMatrix();
  return m;
}
function words(c, text, x, y, size, w, font = 'Source', color = '#ffe7a9') {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.font = size + 'px ' + font;
  c.fillText(text, x, y, w);
}
function signs(scene, q, definition, elevation) {
  const mat = material(scene, 'Inscription ' + q.id, 1024, 512, (c) => {
    paint(c, '#122c2e', 0, 0, 1024, 512);
    for (const [x, y, w, h] of [
      [0, 0, 1024, 164],
      [0, 166, 512, 346],
      [514, 166, 510, 346],
    ]) {
      border(c, brass, x + 6, y + 6, w - 12, h - 12, 7);
      border(c, '#ab8651', x + 16, y + 16, w - 32, h - 32, 2);
      for (const a of [x + 29, x + w - 29])
        for (const b of [y + 29, y + h - 29]) diamond(c, a, b, 11, brass, 3);
    }
    words(c, q.name, 512, 84, 119, 920, 'Babel');
    words(c, 'Nº  ' + q.id, 256, 216, 25, 400);
    const description = definition.split(';')[0];
    let lines = [],
      size = 39;
    for (; size >= 13; size -= 2) {
      lines = [''];
      c.font = size + 'px Source';
      for (const word of description.split(' ')) {
        const i = lines.length - 1,
          str = (lines[i] + ' ' + word).trim();
        if (lines[i] && c.measureText(str).width > 426) lines.push(word);
        else lines[i] = str;
      }
      if (lines.length * size * 1.12 < 211) break;
    }
    lines.forEach((s, i) =>
      words(c, s, 256, 349 + (i - (lines.length - 1) / 2) * size * 1.12, size, 432, 'Source', '#fff1d2'),
    );
    words(c, q.name, 768, 278, 75, 431, 'Babel');
    words(c, 'NORTH  ENTRANCE', 768, 370, 32, 418);
    words(c, 'AROUND THE CORNER', 768, 427, 25, 390);
  });
  const b = batch(scene, mat, 'Signs');
  function board(x, y, z, w, h, dx, dz, uv) {
    const corner = (s, v) => [x + (s * dx * w) / 2, y + (v * h) / 2, z + (s * dz * w) / 2];
    b.face(corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1), '#ffffff', 1, uv);
  }
  const { cx: x, cz: z, s, l, r, n, w, door } = q,
    title = [0, 0, 1, 0.32],
    desc = [0, 0.324, 0.5, 1],
    direction = [0.502, 0.324, 1, 1];
  for (const sign of [-1, 1])
    board(x, 3.54, n - sign * 0.16, Math.min(w - 0.35, 3.2), 0.53, sign, 0, title);
  board(x, 1.58, s - 0.025, 1.48, 0.99, 1, 0, direction);
  board(x, 2.52, s + 0.04, 3.1, 0.51, -1, 0, title);
  board(x, 1.48, s + 0.035, 1.92, 1.29, -1, 0, desc);
  for (const dir of [-1, 1]) {
    const edge = dir < 0 ? l : r;
    board(edge + dir * 0.025, 1.65, z, 1.32, 0.89, 0, dir, direction);
    board(edge - dir * 0.02, 1.85, z, 2.3, 1.55, 0, -dir, desc);
    const side = w / 2 - door - 0.56;
    if (side > 1.0) {
      const u = x + dir * (door + 0.23 + side / 2);
      board(u, 1.65, n + 0.03, Math.min(1.7, side), Math.min(1.14, side * 0.67), -1, 0, desc);
      if (
        !(q.flight?.low.music && q.flight.dir === -1 && dir === -1) &&
        !q.flights?.some((f) => f.dir === 1 && Math.sign(f.x - x) === dir) &&
        !(dir === 1 && q.flight) &&
        (dir === 1 || q.id !== puppy)
      )
        board(u, 1.65, n - 0.03, Math.min(2.42, side), Math.min(1.62, side * 0.67), 1, 0, desc);
    }
  }
  const mesh = b.done();
  mesh.position.y = elevation;
  mesh.freezeWorldMatrix();
  return mesh;
}
function puppyModel(scene, mat, q) {
  const b = batch(scene, mat, 'Puppy plinth'),
    parts = [];
  let body;
  for (let i = 0; i < 32; i++) {
    const point = (k, r) => [
      q.cx + stand.x + r * Math.sin((k * Math.PI) / 16),
      0.024,
      q.cz + stand.z + r * Math.cos((k * Math.PI) / 16),
    ];
    b.face(
      point(i, 0.51),
      point(i + 1, 0.51),
      point(i + 1, 0.71),
      point(i, 0.71),
      '#41291c',
      [0.4, 0.4, 1.15, 1.15],
    );
  }
  const dog = hound(
    () => {},
    (a, d, e, f, col, brightness, _, u, v, local) => {
      const p = ([x, y, z]) => (local ? [x, y, z] : [x + q.cx + stand.x, y, z + q.cz + stand.z]);
      b.face(p(a), p(d), p(e), p(f), col, brightness);
    },
    (name) => {
      const m = b.done(name);
      parts.push(m);
      if (name === 'Hound body') body = m;
      return m;
    },
  );
  body.position.x += q.cx;
  body.position.z += q.cz;
  return { dog, parts };
}
// Inlaid, alternating paw marks point to the next turn. No collision or teleport.
function trail(scene, mat, route) {
  const b = batch(scene, mat, 'Paw prints');
  let side = 1;
  for (let i = 1; i < route.length; i++) {
    const [x, z] = route[i - 1],
      [u, v] = route[i],
      len = Math.hypot(u - x, v - z);
    const sn = (u - x) / len,
      cs = (v - z) / len,
      count = Math.round(len / 0.62);
    for (let j = 0; j < count; j++) {
      const along = (len * (j + 0.5)) / count;
      function oval(a, d, w, h) {
        function vertex(k) {
          const dx = a + side * 0.067 + Math.cos((k * Math.PI) / 6) * w,
            dz = d + along + Math.sin((k * Math.PI) / 6) * h;
          return [x + sn * dz + cs * dx, 0.026, z + cs * dz - sn * dx];
        }
        for (let n = 1; n < 11; n += 2)
          b.face(vertex(0), vertex(n), vertex(n + 1), vertex(n + 2), '#5a331b');
      }
      oval(0, -0.045, 0.082, 0.061);
      for (const k of [-1, 1]) {
        oval(k * 0.032, 0.057, 0.027, 0.039);
        oval(k * 0.089, 0.015, 0.022, 0.032);
      }
      side *= -1;
    }
  }
  return b.done();
}
export function galleryMaterial(scene) {
  return material(scene, 'Gallery surfaces', 2048, 2048, atlas);
}
export function architecture(scene, level, definitions, mat) {
  const elevation = level.height;
  const holes = level.flights || [];
  const up = holes.filter((f) => f.low === level),
    down = holes.filter((f) => f.high === level);
  const stairs = up.length ? buildStairs(scene, mat, up, elevation) : [];
  const { l, r, s, n } = level.limit;
  const b = batch(scene, mat, 'Perimeter');
  wall(b, l, s, l, n, 0.68);
  wall(b, r, s, r, n, 0.68);
  wall(b, l, s, r, s, 0.68);
  wall(b, l, n, r, n, 0.68);
  const perimeter = b.done();
  perimeter.position.y = elevation;
  perimeter.freezeWorldMatrix();
  const tracks = level.route.length ? trail(scene, mat, level.route) : null;
  if (tracks) {
    tracks.position.y = elevation;
    tracks.freezeWorldMatrix();
  }
  const active = new Map();
  let wasCurrent,
    lastX = Infinity,
    lastZ = Infinity,
    pet;
  function update(p, current, visible, summit) {
    perimeter.setEnabled(visible);
    for (const m of stairs) m.setEnabled(visible || (summit && level.d === 1));
    const hidden =
      !visible ||
      (!current &&
        (Math.abs(p.y - elevation) > 7 || !holes.some((f) => Math.hypot(p.x - f.x, p.z - f.top) < 19)));
    if (hidden) {
      if (!slab) return;
      slab.dispose();
      slab = null;
      lastX = Infinity;
    }
    if (slab && current === wasCurrent && Math.hypot(lastX - p.x, lastZ - p.z) < 1.4) return;
    wasCurrent = current;
    lastX = p.x;
    lastZ = p.z;
    const sx = Math.round(p.x / 6) * 6,
      sz = Math.round(p.z / 6) * 6;
    if (!hidden && (!slab || sx !== lastGridX || sz !== lastGridZ)) {
      lastGridX = sx;
      lastGridZ = sz;
      slab?.dispose();
      slab = buildSlab(sx, sz);
    }
    const near = new Set(hidden ? [] : level.near(p.x, p.z, current ? 24 : 12));
    for (const [q, item] of active)
      if (!near.has(q)) {
        item.shell.dispose();
        item.sign?.dispose(false, true);
        if (item.model) {
          for (const mesh of item.model.parts) mesh.dispose();
          pet = null;
        }
        active.delete(q);
      }
    for (const q of near) {
      if (!active.has(q)) {
        const item = { shell: shell(scene, mat, q, elevation) };
        if (q.id === puppy) {
          item.model = puppyModel(scene, mat, q);
          for (const part of item.model.parts) if (!part.parent) part.position.y += elevation;
          pet = item.model.dog;
        }
        active.set(q, item);
      }
      const item = active.get(q);
      if (!item.sign && Math.hypot(p.x - q.cx, p.z - q.cz) < 15)
        item.sign = signs(scene, q, definitions[q.i], elevation);
    }
  }
  // Reuse a grid aligned to world coordinates, even on the widest level.
  let slab, lastGridX, lastGridZ;
  function buildSlab(sx, sz) {
    const ground = batch(scene, mat, 'Walkways');
    for (let x = sx - 30; x < sx + 30; x += 6)
      for (let z = sz - 30; z < sz + 30; z += 6) {
        pierced(ground, down, x, z + 6, x + 6, z, 0, 3);
        pierced(ground, up, x, z + 6, x + 6, z, H + 0.01, 1, '#755639', 0.67);
      }
    const mesh = ground.done();
    mesh.position.y = elevation;
    mesh.freezeWorldMatrix();
    return mesh;
  }
  function dispose() {
    update({ x: 0, y: 0, z: 0 }, false, false, false);
    perimeter.dispose();
    tracks?.dispose();
    for (const mesh of stairs) mesh.dispose(false, mesh.material !== mat);
  }
  return { dispose, update, stroke: (source, tip) => pet?.(source, tip) };
}

function buildStairs(scene, mat, flights, elevation) {
  const b = batch(scene, mat, 'Stairs to ' + flights[0].parent.name);
  const arrival = flights[0].parent;
  const music = flights[0].low.music;
  const child = flights[0].child;
  const titles = [flights[0].parent.name, ...flights.map((f) => f.child.name)];
  if (flights.length === 1 && !flights[0].generated)
    titles.push(
      arrival.flight
        ? music
          ? '←  ' + arrival.flight.parent.name
          : arrival.flight.parent.name + '  →'
        : music
          ? '←  Physical entity'
          : 'Abstraction  →',
    );
  if (music) titles.push(child.flights ? child.flights[0].child.name + '  →' : '♪  Tango  ♪');
  const labels = material(scene, 'Stair destinations', 768, 680, (c) => {
    for (const [i, title] of titles.entries()) {
      const y = i * 170;
      paint(c, music ? '#163760' : '#143c3c', 0, y, 768, 170);
      border(c, brass, 7, y + 6, 754, 158, 6);
      for (const x of [44, 724]) diamond(c, x, y + 85, 23, gold, 3);
      words(
        c,
        (i >= 2 && flights.length === 1 ? '' : i ? '↓  ' : '↑  ') + title,
        384,
        y + 85,
        110,
        610,
        'Babel',
      );
    }
  });
  const signs = batch(scene, labels, 'Stair labels');
  for (const [index, f] of flights.entries()) {
    const { x, dir, foot, top, cut, run } = f;
    function plaque(y, z, dx, dz, i, centre = x, width = 1.65) {
      const point = (k, h) => [centre + (k * dx * width) / 2, y + h * 0.19, z + (k * dz * width) / 2];
      signs.face(point(-1, 1), point(1, 1), point(1, -1), point(-1, -1), '#ffffff', 1, [
        0,
        (i * 170) / 680,
        1,
        ((i + 1) * 170) / 680,
      ]);
    }
    if (flights.length === 1 && !flights[0].generated) {
      const wallZ = dir === 1 ? arrival.n - 0.065 : arrival.s + 0.065;
      b.box(x, rise + 1.57, wallZ, 1.17, 0.41, 0.07, dark);
      plaque(rise + 1.57, wallZ - dir * 0.04, dir, 0, 2, x, 1.15);
    }
    if (music) {
      const wallZ = dir === 1 ? child.s + 0.065 : child.n - 0.065;
      b.box(x, 1.57, wallZ, 1.12, 0.41, 0.07, dark);
      plaque(1.57, wallZ + dir * 0.04, -dir, 0, 3, x, 1.1);
    }
    const tread = run / steps,
      step = rise / steps;
    for (let i = 0; i < steps; i++) {
      const y = (i + 1) * step,
        z = foot + dir * (i + 0.5) * tread;
      b.box(x, y / 2, z, 1.82, y, tread + 0.001, '#673c27');
      b.box(x, y - 0.027, z, 1.85, 0.054, tread + 0.013, '#c38b54');
      b.box(x, y - 0.006, z - dir * tread * 0.47, 1.85, 0.012, 0.023, brass);
      b.box(
        x,
        y - 0.082,
        z - dir * (tread * 0.5 + 0.004),
        1.25,
        step - 0.04,
        0.012,
        music ? '#193967' : '#814237',
      );
      b.box(x, y + 0.005, z, 1.25, 0.01, tread - 0.008, music ? '#2869a0' : '#a04536');
      for (const side of [-1, 1]) {
        b.box(x + side * 0.57, y + 0.012, z, 0.028, 0.005, tread, gold);
        if (i % 2 === 0) b.box(x + side * 0.845, y + 0.45, z, 0.05, 0.97, 0.05, brass);
      }
    }
    // The open landing has guard rails around three sides of each void.
    for (const side of [-1, 1]) {
      const u = x + side * 0.845;
      for (const dx of [-0.047, 0.047]) {
        const px = u + dx;
        b.face([px, 1, foot], [px, rise + 1, top], [px, rise + 0.9, top], [px, 0.9, foot], brass);
      }
      for (const offset of [0.9, 1]) {
        b.face(
          [u - 0.048, offset, foot],
          [u + 0.048, offset, foot],
          [u + 0.048, rise + offset, top],
          [u - 0.048, rise + offset, top],
          offset === 1 ? gold : dark,
        );
      }
      b.box(u, 0.53, foot, 0.12, 1.06, 0.12, dark);
      b.box(u, 1.08, foot, 0.15, 0.09, 0.15, brass);
      const edge = x + side * 0.94;
      b.box(edge, rise - 0.125, (cut + top) / 2, 0.035, 0.275, Math.abs(top - cut), dark);
      b.box(edge, rise + 0.98, (cut + top) / 2, 0.09, 0.09, Math.abs(top - cut), brass);
      for (let i = 0; i <= 8; i++)
        b.box(edge, rise + 0.5, cut + ((top - cut) * i) / 8, 0.056, 1, 0.056, dark);
      b.box(u, 1.38, foot, 0.054, 2.76, 0.054, brass);
      b.box(edge, rise + 1.37, top, 0.077, 2.74, 0.077, brass);
    }
    b.box(x, rise - 0.125, cut, 1.89, 0.275, 0.04, dark);
    b.box(x, rise + 0.98, cut, 1.9, 0.09, 0.09, brass);
    for (let i = -3; i <= 3; i++) b.box(x + i * 0.23, rise + 0.5, cut, 0.045, 1, 0.045, dark);
    b.box(x, 2.64, foot, 1.86, 0.46, 0.085, dark);
    plaque(2.64, foot - dir * 0.05, dir, 0, 0);
    b.box(x, rise + 2.64, top, 1.96, 0.46, 0.085, dark);
    plaque(rise + 2.64, top - dir * 0.05, dir, 0, 0);
    plaque(rise + 2.64, top + dir * 0.05, -dir, 0, index + 1);
    plaque(rise + 0.66, cut + dir * 0.07, -dir, 0, index + 1);
    // Visible from the middle of the lower room.
    const side = Math.sign(x - f.child.cx);
    plaque(1.05, foot + dir * run * 0.5, 0, -side, 0, x - side * 0.93, 1.44);
  }
  const meshes = [b.done(), signs.done()];
  for (const mesh of meshes) {
    mesh.position.y = elevation;
    mesh.freezeWorldMatrix();
  }
  return meshes;
}
