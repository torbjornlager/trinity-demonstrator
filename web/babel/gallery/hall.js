import { tread as stepSize } from './footing.js';
import { passageLength, flight as escalatorSize, entity } from './explore.js';
import { vault } from './vault.js';
import { hound, dogRoom } from './dog.js';
// Static architecture is batched per texture. Local coordinates face the wall,
// with +z away from the visitor. Bake colour falloff into the vertices.
const B = BABYLON,
  { sin, cos, PI } = Math;
const black = '#201719';
// Trim, panelling and metalwork share a palette throughout each chamber.
const styles = {
  forest: ['#c19c52', '#ffdf91', '#79532e', '#223927'],
  concert: ['#e5b551', '#ffe7ac', '#822838', '#281423'],
  library: ['#db9a48', '#ffdb88', '#995535', '#432316'],
  observatory: ['#b5dce7', '#deffff', '#60849b', '#142944'],
  arcade: ['#e69b61', '#ffe0a4', '#c66b49', '#652c27'],
  garden: ['#dfb768', '#fff2ab', '#477a65', '#123837'],
};
// Match the closest themed synset on the same path that the map displays.
// IDs distinguish senses such as a living plant and an industrial plant.
const branches = new Map();
for (const [theme, roots] of Object.entries({
  forest: [100015388], // animal
  concert: [
    107071942,
    107020895,
    107037465, // genres, music and compositions
    100100253,
    100543233,
    105718556,
    106814870, // performance, sound and notation
    103800933,
    108246613,
    110339966,
    110340312, // instruments, groups and musicians
  ],
  garden: [100017222, 100004475, 100019128], // plants, organisms and natural objects
  arcade: [100021265, 107555863, 100021939, 100029378, 100007846], // food, artifacts, events, people
  library: [100002137, 100033020, 100031264], // abstractions, communication and groups
  observatory: [100001930, 100027167], // physical entities and places
}))
  for (const root of roots) branches.set(root, theme);
function branchStyle(room) {
  for (const { id } of room.ancestry) if (branches.has(id)) return branches.get(id);
  return 'observatory';
}
const compress = (v) => (v < 0.72 ? v : 0.72 + 0.28 * (1 - Math.exp(-3.57 * (v - 0.72))));

// One flight for each hypernym. Both side passages at Dog stay level.
export const route = [
  'puppy',
  'dog',
  'domestic',
  'animal',
  'organism',
  'living',
  'whole',
  'object',
  'physical',
  'entity',
  'abstraction',
  'communication',
  'style',
  'genre',
  'popular',
  'jazz',
];
const { count: steps, rise, run } = stepSize,
  height = steps * rise,
  start = 7 - (steps * run) / 2;
export function floorHeight(z) {
  z = Math.min(z, 252 - z);
  const n = Math.max(0, Math.min(8, Math.floor(z / 14)));
  return n * height + Math.max(0, Math.min(height, ((z - n * 14 - start) * rise) / run));
}

export function gallery(scene, art, choose, shared = new Map(), preview = false) {
  let style = 'library',
    [brass, light, oak, dark] = styles.library;
  function setStyle(name) {
    style = name;
    [brass, light, oak, dark] = styles[name];
  }
  const materials = new Map(),
    doors = [],
    passages = [],
    groundMeshes = [],
    batches = new Map(),
    objects = [],
    actions = [];
  let yaw, dx, dz, random, cool, room, lamps, floor, flame, wallpaper;
  const place = (x, z, angle = 0) => {
    yaw = angle;
    dx = x;
    dz = z;
  };
  let level = 0,
    flight = 0;
  // Reflect the stair assembly beyond the summit, including the pick planes.
  const reverse = () => flight >= 9;
  const worldZ = (z) => (reverse() ? (flight + 1) * 14 - z : flight * 14 + z);
  const base = () => height * (reverse() ? 17 - flight : flight);
  const point = (x, y, z) => [
    dx + x * cos(yaw) + z * sin(yaw),
    y + level + base(),
    worldZ(dz + z * cos(yaw) - x * sin(yaw)),
  ];
  function material(id, w, h, paint, alpha = false) {
    if (materials.has(id)) return materials.get(id);
    if (shared.has(id)) {
      materials.set(id, shared.get(id));
      return shared.get(id);
    }
    const m = new B.StandardMaterial(id, scene);
    m.specularColor = B.Color3.Black();
    m.backFaceCulling = false;
    if (paint) {
      const scale = preview && id.includes('|') ? 0.25 : 1;
      const t = new B.DynamicTexture(
        id,
        { width: Math.ceil(w * scale), height: Math.ceil(h * scale) },
        scene,
        true,
      );
      t.getContext().scale(scale, scale);
      paint(t.getContext(), w, h);
      t.hasAlpha = alpha;
      t.update();
      t.anisotropicFilteringLevel = 4;
      m.diffuseTexture = t;
      m.useAlphaFromDiffuseTexture = alpha;
    }
    if (!id.includes('|')) shared.set(id, m);
    materials.set(id, m);
    return m;
  }
  material('plain');
  material('wood', 512, 512, (c, w, h) => {
    c.fillStyle = '#efece7';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i++) {
      const x = Math.random() * w,
        y = Math.random() * h;
      c.strokeStyle = 'rgba(54,27,17,' + Math.random() * 0.17 + ')';
      c.lineWidth = Math.random() * 3;
      c.beginPath();
      c.moveTo(x, y - 180);
      c.bezierCurveTo(x + 1, y, x + 8, y + 7, x + 2, y + 180);
      c.stroke();
    }
  });
  material('paper', 256, 256, (c, w, h) => {
    c.fillStyle = '#dedbd0';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#fffcf4';
    c.lineWidth = 3;
    for (let x = 0; x <= w; x += 128)
      for (let y = 0; y <= h; y += 128) {
        c.save();
        c.translate(x, y);
        for (let j = 0; j < 4; j++) {
          c.rotate(PI / 2);
          c.beginPath();
          c.moveTo(0, 5);
          c.bezierCurveTo(-40, 50, 0, 34, 0, 64);
          c.bezierCurveTo(0, 34, 40, 50, 0, 5);
          c.stroke();
          c.beginPath();
          c.moveTo(10, 10);
          c.lineTo(54, 54);
          c.stroke();
        }
        c.restore();
      }
  });
  material('runner', 512, 1024, (c, w, h) => {
    c.fillStyle = '#8c2530';
    c.fillRect(0, 0, w, h);
    function diamond(x, y, r, col) {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(x - r, y);
      c.lineTo(x, y - r);
      c.lineTo(x + r, y);
      c.lineTo(x, y + r);
      c.fill();
    }
    for (const x of [0, 512]) {
      for (const [size, col] of [
        [89, '#d49150'],
        [84, '#551c21'],
        [74, '#e1a95e'],
        [70, '#20393b'],
        [14, '#dc9e53'],
        [10, '#69262b'],
      ]) {
        c.fillStyle = col;
        c.fillRect(x - size, 0, 2 * size, h);
      }
      for (let y = 0; y < h; y += 64) {
        const a = x === 0 ? 43 : 469;
        diamond(a, y, 24, '#cb8747');
        diamond(a, y, 13, '#6e2929');
      }
    }
    for (let y = 0; y < h; y += 256) {
      diamond(256, y, 125, '#ab4140');
      diamond(256, y, 114, '#872231');
      for (const x of [125, 387]) diamond(x, y, 15, '#cb7544');
      diamond(256, y, 76, '#b55d3b');
      diamond(256, y, 67, '#681b27');
      diamond(256, y, 41, '#cd7747');
      diamond(256, y, 32, '#852530');
    }
    for (let i = 0; i < h; i += 3) {
      c.fillStyle = '#20080822';
      c.fillRect(0, i, w, 1);
    }
  });
  material(
    'halo',
    128,
    128,
    (c) => {
      const g = c.createRadialGradient(64, 64, 1, 64, 64, 64);
      g.addColorStop(0, '#ffec9bef');
      g.addColorStop(0.21, '#ffb03252');
      g.addColorStop(1, '#ff6a0000');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    },
    true,
  ).alphaMode = B.Engine.ALPHA_ADD;

  function shade([x, y, z], col, amount) {
    y -= level + base();
    z = reverse() ? (flight + 1) * 14 - z : z - flight * 14;
    const t = parseInt(col.slice(1), 16);
    let r = 0.57,
      g = 0.53,
      b = 0.56;
    if (cool) {
      r = 0.46;
      g = 0.55;
      b = 0.74;
    }
    for (const [a, h, d, p] of lamps) {
      const power = p / (0.65 + (a - x) ** 2 + (h - y) ** 2 + (d - z) ** 2);
      r += power;
      g += power * 0.72;
      b += power * 0.33;
    }
    const ao = amount * (0.68 + Math.min(1, Math.max(0, y) * 1.6) * 0.32) * (1 - Math.max(0, y - 3.1) * 0.23);
    return [
      compress((r * ao * (t >> 16)) / 255),
      compress((g * ao * ((t >> 8) & 255)) / 255),
      compress((b * ao * (t & 255)) / 255),
      1,
    ];
  }
  function quad(a, b, c, d, col, amount = 1, mat = 'plain', u = 1, v = 1, local = false) {
    if (!batches.has(mat)) batches.set(mat, { positions: [], indices: [], colors: [], uvs: [] });
    const mesh = batches.get(mat),
      n = mesh.positions.length / 3;
    for (const vert of [a, b, c, d]) {
      const pos = point(...vert);
      mesh.positions.push(...(local ? vert : pos));
      mesh.colors.push(...(amount === 0 ? [1, 1, 1, 1] : shade(pos, col, amount)));
    }
    mesh.indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    mesh.uvs.push(0, 0, u, 0, u, v, 0, v);
  }
  function box(x, y, z, w, h, d, col, mat = 'plain', k = 1) {
    const l = x - w / 2,
      r = x + w / 2,
      a = y - h / 2,
      b = y + h / 2,
      f = z - d / 2,
      t = z + d / 2;
    const A = [l, a, f],
      C = [r, a, f],
      D = [r, b, f],
      E = [l, b, f],
      F = [l, a, t],
      G = [r, a, t],
      H = [r, b, t],
      I = [l, b, t];
    quad(A, C, D, E, col, k, mat);
    quad(G, F, I, H, col, k * 0.8, mat);
    quad(A, E, I, F, col, k * 0.71, mat);
    quad(C, G, H, D, col, k * 0.8, mat);
    quad(E, D, H, I, col, k * 1.35, mat);
    quad(F, G, C, A, col, k * 0.45, mat);
  }
  function ring(x, y, z, inner, outer, start, end, col, n = 32, amount = 1) {
    function p(a, r) {
      return [x + r * cos(a), y + r * sin(a), z];
    }
    for (let i = 0; i < n; i++) {
      const a = start + (i * (end - start)) / n,
        b = start + ((i + 1) * (end - start)) / n;
      quad(p(a, inner), p(a, outer), p(b, outer), p(b, inner), col, amount * (1 + 0.2 * sin(a * 3)));
    }
  }
  function panel(x, y, z, w, h, col, mat = 'plain', amount = 1, u = 1, v = 1) {
    quad(
      [x - w / 2, y - h / 2, z],
      [x + w / 2, y - h / 2, z],
      [x + w / 2, y + h / 2, z],
      [x - w / 2, y + h / 2, z],
      col,
      amount,
      mat,
      u,
      v,
    );
  }
  function flush() {
    for (const [id, data] of batches) {
      const mesh = new B.Mesh(id, scene),
        vd = new B.VertexData();
      Object.assign(vd, data);
      vd.normals = [];
      B.VertexData.ComputeNormals(vd.positions, vd.indices, vd.normals);
      vd.applyToMesh(mesh);
      mesh.material = materials.get(id);
      mesh.isPickable = false;
      mesh.freezeWorldMatrix();
      objects.push(mesh);
    }
    batches.clear();
  }
  // Separate pick volumes keep the books and mouldings out of controller rays.
  function hit(x, y, z, w, h, key) {
    if (preview) return;
    const mesh = B.MeshBuilder.CreateBox(key, { width: w, height: h, depth: 0.065 }, scene);
    mesh.position.set(...point(x, y, z));
    mesh.rotation.y = yaw;
    mesh.visibility = 0;
    mesh.actionManager = new B.ActionManager(scene);
    mesh.actionManager.registerAction(
      new B.ExecuteCodeAction(B.ActionManager.OnPickTrigger, () => choose(key)),
    );
    actions.push(mesh);
    objects.push(mesh);
  }
  function plaque(x, y, z, w, h, title, small = '', id = '', bg = '#122c2a') {
    const label = [title, small, bg].join('|');
    material(label, 768, Math.round((768 * h) / w), (c, W, H) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, W, H);
      c.strokeStyle = '#e2ae61';
      c.lineWidth = 6;
      c.strokeRect(5, 5, W - 10, H - 10);
      c.lineWidth = 2;
      c.strokeRect(17, 17, W - 34, H - 34);
      c.fillStyle = '#fac476';
      for (const a of [23, W - 23])
        for (const b of [23, H - 23]) {
          c.beginPath();
          c.arc(a, b, 8, 0, 7);
          c.fill();
        }
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      if (small) {
        c.font = Math.min(H * 0.16, 50) + 'px Source';
        c.fillText(small.toUpperCase(), W / 2, H * 0.26, W * 0.88);
      }
      c.font = Math.min(H * (small ? 0.48 : 0.6), 150) + 'px Babel,Georgia';
      c.fillStyle = '#fff0c8';
      c.fillText(title, W / 2, H * (small ? 0.62 : 0.5), W * 0.86);
    });
    box(x, y, z, w + 0.055, h + 0.055, 0.07, dark);
    panel(x, y, z - 0.038, w, h, '', label, 0);
    if (id) hit(x, y, z - 0.08, w + 0.08, h + 0.07, id);
  }
  function column(x, z) {
    box(x, 2.25, z, 0.21, 4.5, 0.29, dark, 'wood');
    box(x, 2.24, z - 0.16, 0.135, 4.4, 0.08, oak, 'wood');
    for (const yy of [0.17, 0.39, 1.04, 3.8, 4.01, 4.32]) {
      box(x, yy, z - 0.03, 0.31, 0.14, 0.4, dark, 'wood');
      box(x, yy + 0.06, z - 0.03, 0.33, 0.026, 0.415, brass);
    }
  }
  function wall(w) {
    panel(0, 2.25, 0, w, 4.5, wallpaper, style === 'library' ? 'paper' : 'plain', 1.45, w * 1.3, 6);
    if (style !== 'library') {
      const count = Math.round(w / 0.7),
        unit = w / count;
      box(0, 0.5, -0.05, w, 1, 0.1, dark);
      for (let j = 0; j < count; j++) {
        const x = (j + 0.5) * unit - w / 2;
        box(x, 0.52, -0.11, unit - 0.045, 0.75, 0.04, oak);
        if (style === 'forest') {
          // Branches rise above the signs, with pairs of overlapping leaves.
          box(x, 2.4, -0.038, 0.052, 2.76, 0.06, oak, 'wood');
          for (const side of [-1, 1]) {
            for (const y of [1.25, 3.35, 3.59]) {
              const tip = x + side * 0.28;
              quad(
                [x, y, -0.083],
                [tip, y + 0.21, -0.083],
                [x + side * 0.18, y + 0.05, -0.083],
                [x, y, -0.083],
                side === 1 ? '#abbe64' : '#789b59',
              );
              quad(
                [x, y, -0.083],
                [x + side * 0.09, y + 0.17, -0.083],
                [tip, y + 0.21, -0.083],
                [x, y, -0.083],
                '#d2ba62',
              );
            }
          }
        } else if (style === 'concert') {
          // Paired ranks of organ pipes above a piano-key dado.
          for (let t = 0; t < 3; t++) {
            const px = x + ((t - 1) * unit) / 3,
              h = 1.55 + 0.97 * Math.abs(Math.cos((j * 3 + t) * 0.56));
            box(px, 1.14 + h / 2, -0.045, 0.16, h, 0.08, brass);
            box(px - 0.035, 1.14 + h / 2, -0.092, 0.025, h, 0.018, light);
            box(px, 1.04 + h, -0.104, 0.13, 0.06, 0.02, dark);
          }
          for (let t = 0; t < 4; t++) {
            const px = x + ((t - 1.5) * unit) / 4;
            box(px, 0.54, -0.145, unit / 4 - 0.012, 0.61, 0.024, '#fae2b9');
            if (![2, 6].includes((j * 4 + t) % 7)) box(px + unit / 8, 0.66, -0.18, 0.085, 0.38, 0.04, black);
          }
        } else if (style === 'arcade') {
          ring(x, 3.32, -0.055, unit * 0.42, unit * 0.5, 0, PI, light, 14);
          box(x - unit * 0.46, 2.18, -0.045, 0.04, 2.3, 0.04, light);
        } else if (style === 'garden') {
          box(x, 2.4, -0.035, 0.035, 2.8, 0.04, oak);
          for (const y of [1.32, 3.42]) ring(x, y, -0.066, 0.18, 0.204, 0, 2 * PI, brass, 16);
        } else {
          for (const side of [-1, 1]) box(x + side * 0.06, 3.56, -0.05, 0.035, 0.48, 0.06, brass);
        }
      }
      for (const y of [0.12, 1, 3.88, 4.35]) {
        box(0, y, -0.08, w, 0.17, 0.19, dark);
        box(0, y, -0.185, w, 0.035, 0.03, brass);
      }
      for (const x of [-w / 2 + 0.13, w / 2 - 0.13]) column(x, -0.1);
      return;
    }
    box(0, 0.52, -0.035, w, 1.04, 0.07, dark, 'wood');
    for (let i = 0.4; i < w; i += 0.8) {
      box(i - w / 2, 0.56, -0.075, 0.73, 0.77, 0.07, oak, 'wood');
      box(i - w / 2, 0.56, -0.117, 0.61, 0.65, 0.025, '#68371f', 'wood');
    }
    for (const yy of [0.11, 1.06, 3.87, 4.17, 4.42]) {
      box(0, yy, -0.075, w, 0.17, 0.18, dark, 'wood');
      box(0, yy + 0.077, -0.09, w, 0.033, 0.2, brass);
    }
    for (let x = -w / 2 + 0.24; x < w / 2; x += 0.31) box(x, 4.29, -0.12, 0.14, 0.15, 0.19, oak);
    for (const x of [-w / 2 + 0.13, w / 2 - 0.13]) column(x, -0.1);
  }
  function lamp(x, y = 2.18, z = -0.36) {
    box(x, y - 0.07, z + 0.13, 0.23, 0.7, 0.14, black);
    box(x, y, z, 0.27, 0.5, 0.25, '#fff0ad', 'plain', 2.2);
    for (const s of [-1, 1]) {
      box(x + s * 0.124, y, z - 0.131, 0.024, 0.52, 0.025, dark);
      box(x, y + s * 0.27, z, 0.36, 0.065, 0.33, brass);
      box(x, y + s * 0.33, z, 0.24, 0.055, 0.23, dark);
      box(x, y + s * 0.39, z, 0.1, 0.09, 0.11, brass);
    }
    panel(x, y, z - 0.2, 1.9, 1.9, '', 'halo', 0);
  }
  function shelf(x, w = 1.72, h = 3.68, z = -0.13) {
    const colors = ['#8b302a', '#bc7a3d', '#36535c', '#477562', '#6e2b32', '#b85b42', '#cfac68', '#41334b'];
    box(x, h / 2, z, w, h, 0.14, '#261315');
    for (const a of [-1, 1]) box(x + (a * w) / 2, h / 2, z - 0.18, 0.105, h, 0.4, oak, 'wood');
    for (let j = 0; j <= 7; j++) {
      const y = 0.18 + (j * (h - 0.22)) / 7;
      box(x, y, z - 0.18, w + 0.13, 0.086, 0.43, oak, 'wood');
      box(x, y + 0.017, z - 0.402, w + 0.11, 0.012, 0.02, brass);
      if (j === 7) break;
      for (let i = -w / 2 + 0.075; i < w / 2 - 0.14;) {
        const bw = 0.055 + random() * 0.085,
          bh = (0.59 + random() * 0.36) * ((h - 0.22) / 7 - 0.08),
          bz = z - 0.215 + random() * 0.057;
        box(
          x + i + bw / 2,
          y + 0.045 + bh / 2,
          bz,
          bw - 0.008,
          bh,
          0.27,
          colors[Math.floor(random() * colors.length)],
          'wood',
        );
        for (const t of [0.22, 0.86])
          box(x + i + bw / 2, y + 0.045 + bh * t, bz - 0.136, bw - 0.011, 0.016, 0.005, brass);
        i += bw;
      }
    }
    box(x, h + 0.05, z - 0.18, w + 0.26, 0.12, 0.52, dark, 'wood');
    box(x, h + 0.11, z - 0.18, w + 0.3, 0.04, 0.55, brass);
  }
  function portrait(x, y, size, index) {
    const id = 'picture' + index;
    material(id, 512, 512, (c, w, h) => {
      const s = art.width / 2;
      if (art.naturalWidth)
        c.drawImage(art, (index % 2) * s + 4, Math.floor(index / 2) * s + 4, s - 8, s - 8, 0, 0, w, h);
      else {
        c.fillStyle = '#76361a';
        c.fillRect(0, 0, w, h);
      }
    });
    frame(x, y, size, size, id);
  }
  function painting(k) {
    const id = 'Entity landscape';
    const m = material(id);
    if (!m.diffuseTexture) {
      m.diffuseTexture = new B.Texture(new URL('entity.png', import.meta.url).href, scene);
      m.diffuseTexture.anisotropicFilteringLevel = 4;
    }
    const width = 1.58;
    // Chamber scaling changes the two horizontal dimensions only.
    frame(-2.76, 2.28, width, (width * k * 1630) / 2296, id);
  }
  function frame(x, y, w, h, id) {
    for (const [extra, z, col] of [
      [0.33, -0.1, dark],
      [0.28, -0.15, brass],
      [0.23, -0.18, light],
      [0.18, -0.2, '#763b19'],
      [0.09, -0.22, brass],
      [0.04, -0.24, light],
    ]) {
      box(x, y, z, w + extra, h + extra, 0.065, col);
    }
    panel(x, y, -0.28, w, h, '', id, 0);
  }
  // One small animated texture, independent of the static hearth geometry.
  let lastFrame = 0;
  function animateFire() {
    const t = performance.now() / 1000;
    if (!flame || t - lastFrame < 1 / 24) return;
    lastFrame = t;
    const c = flame.getContext();
    c.clearRect(0, 0, 384, 256);
    for (let i = 0; i < 32; i++) {
      const x = 17 + i * 11,
        y = 215,
        h = (94 + 52 * sin(t * 4 + i * 54) + 30 * cos(8 * t + i * 3)) * (1.15 - Math.abs(x - 192) / 310);
      const sway = 18 * sin(i + t * 6);
      c.fillStyle = i % 3 ? '#fb6614' : '#ffd02b';
      c.beginPath();
      c.moveTo(x - 26, y);
      c.bezierCurveTo(x - 28, y - 0.52 * h, x + 22, y - 0.49 * h, x + sway, y - h);
      c.bezierCurveTo(x + 32, y - 0.71 * h, x + 12, y - 0.35 * h, x + 25, y);
      c.fill();
      c.fillStyle = '#ffe198';
      c.fillRect(x + sway, 196 - ((i * 87 + t * 104) % 185), 2, 4);
    }
    flame.update();
  }
  function hearth() {
    scene.onBeforeRenderObservable.add(animateFire);
    box(0, 1.8, -0.25, 3, 3.6, 0.5, '#46525e');
    box(0, 1.07, -0.52, 2.52, 2, 0.08, '#221418');
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 2; j++)
        box((j === 0 ? -1 : 1) * 1.44, 0.15 + i * 0.286, -0.52, 0.38, 0.27, 0.68, '#837d76', 'wood');
    box(0, 2.34, -0.6, 3.55, 0.18, 0.98, '#a89884');
    box(0, 0.15, -0.99, 3.15, 0.3, 1.82, '#75797d');
    flame = material('flames', 384, 256, () => {}, true).diffuseTexture;
    panel(0, 1.22, -0.95, 2.24, 1.65, '', 'flames', 0);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 5; i++)
        box(
          (i - 2) * 0.595,
          2.58 + 0.29 * j,
          -0.525,
          0.58,
          0.276,
          0.09,
          j % 2 ? '#606065' : '#52525a',
          'wood',
        );
    panel(0, 1, -1.02, 3.1, 2.5, '', 'halo', 0);
    for (let j = 0; j < 3; j++)
      box(0, 0.67 + j * 0.17, -1.25, 2.25 - j * 0.13, 0.15, 0.23, '#4e2014', 'wood');
    for (const x of [-0.69, 0.69]) {
      box(x, 0.57, -1.25, 0.12, 0.1, 0.91, black);
      for (const s of [-1, 1]) box(x + s * 0.115, 0.415, -1.68, 0.083, 0.23, 0.12, black);
      box(x, 0.59, -1.68, 0.38, 0.13, 0.16, black);
      box(x, 1.025, -1.68, 0.102, 0.8, 0.125, '#312a25');
      for (const y of [0.76, 1.24, 1.33]) box(x, y, -1.68, 0.18, 0.05, 0.19, brass);
      ring(x, 1.5, -1.75, 0, 0.137, 0, 2 * PI, brass);
      ring(x, 1.5, -1.76, 0.086, 0.117, 0, 2 * PI, light);
    }
  }
  function supper() {
    box(0, 0.6, -1.1, 2.13, 1.2, 1.1, '#702c24', 'wood');
    box(0, 1.2, -1.1, 2.3, 0.12, 1.21, brass);
    box(0, 1.29, -1.1, 2.04, 0.07, 0.87, '#f3edc6');
    box(0, 1.5, -1.1, 1.85, 0.29, 0.26, '#b53815');
    for (const z of [-1.34, -0.86]) box(0, 1.46, z, 1.57, 0.3, 0.22, '#eca951');
    for (let i = 0; i < 15; i++)
      box(i * 0.1 - 0.7, 1.66, -1.11 + 0.073 * sin(i * 1.6), 0.105, 0.046, 0.16, '#ffd400');
    plaque(0, 2.37, -0.36, 2.6, 0.77, 'Hot dog', 'A sausage in a bun');
  }
  // Consecutive rooms share a six metre passage. Each end has a labelled portal.
  const belts = [];
  function clear() {
    belts.length = 0;
    pet = null;
    for (const m of [...objects, ...groundMeshes]) m.dispose();
    actions.length = objects.length = groundMeshes.length = doors.length = passages.length = 0;
    for (const [id, m] of materials)
      if (!shared.has(id)) {
        m.dispose(false, true);
        materials.delete(id);
      }
    level = flight = 0;
  }
  function stonePassage(edge) {
    cool = true;
    lamps = [5, 7, 9, 11, 13, 15].flatMap((z) => [-1, 1].map((x) => [x, 0.56, z, 0.9]));
    vault({ place, box, quad, panel, ring, material }, edge.arches, passageLength(edge));
  }
  function build(rooms, view) {
    if (view) clear();
    let seed = 327;
    random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    if (preview.corridor) {
      stonePassage(preview.corridor);
      for (const z of [4, 16]) panel(0, 1.9, z, 2.4, 3.8, '#1c322f');
      flush();
      for (const m of objects) {
        m.unfreezeWorldMatrix();
        m.rotation.y = preview.angle;
        m.freezeWorldMatrix();
      }
      return objects;
    }
    const floors = groundMeshes;
    function landing(x, z, w, d) {
      if (preview) return;
      const m = B.MeshBuilder.CreateGround('walk', { width: w, height: d }, scene);
      m.position.set(x, level + base(), worldZ(z));
      m.visibility = 0;
      floors.push(m);
    }
    function carpet(length) {
      for (let j = 0; j < length; j++) {
        const z = j - length / 2;
        quad(
          [-0.86, 0.018, z],
          [0.86, 0.018, z],
          [0.86, 0.018, z + 1],
          [-0.86, 0.018, z + 1],
          '#ffffff',
          1.45,
          'runner',
          1,
          0.5,
        );
      }
    }
    function portal(x, z, a, target, edge) {
      for (const sign of [-1, 1]) {
        place(x + sign * 2.6 * cos(a), z - sign * 2.6 * sin(a), a);
        wall(2.8);
      }
      place(x, z, a);
      box(0, 3.7, 0, 2.4, 1.6, 0.24, dark, 'wood');
      for (const side of [-1, 1]) {
        column(side * 1.16, -0.15);
        box(side * 1.035, 1.47, -0.15, 0.048, 2.95, 0.25, brass);
        lamp(side * 1.57);
      }
      for (let j = 0; j < 13; j++)
        ring(0, 2.24, -0.36, 1.03, 1.27, (j * PI) / 13, ((j + 1) * PI) / 13 - 0.007, j % 2 ? oak : brass, 5);
      ring(0, 2.24, -0.37, 1, 1.035, 0, PI, light);
      plaque(
        0,
        3.18,
        -0.43,
        2.11,
        0.63,
        edge ? edge.name : rooms[target].name,
        edge
          ? edge.label
          : Math.abs(sin(a)) > 0.1
            ? target === 'dog'
              ? 'The animal'
              : 'Another sense of dog'
            : z < 126 === cos(a) > 0
              ? '↑ Broader term'
              : '↓ More specific',
      );
    }
    function escalator() {
      const { height: h, run: length, top } = escalatorSize,
        end = start + length;
      place(0, 0);
      cool = true;
      lamps = [4.5, 7, 10, 13, 16].map((z) => [
        0,
        1.9 + Math.min(h, Math.max(0, ((z - start) * rise) / run)),
        z,
        3.8,
      ]);
      for (const lane of [-1, 1]) {
        const mid = lane * 0.54;
        flush();
        const first = objects.length;
        for (let i = -1; i < steps * 2; i++) {
          const z = start + (i + 0.5) * run,
            y = (i + 1) * rise;
          box(mid, y - 0.098, z, 0.99, 0.19, run, '#273540');
          for (const d of [-0.47, 0.47])
            box(mid + d, y, z, 0.025, 0.008, run - 0.004, '#ffc540', 'plain', 1.55);
          box(mid, y, z - run / 2 + 0.014, 0.98, 0.008, 0.025, '#ffc540', 'plain', 2);
          for (let j = -11; j <= 11; j++)
            box(mid + j * 0.04, y - 0.002, z + 0.012, 0.014, 0.006, run - 0.032, '#74828b');
        }
        // Batch rubber seams with each lane so they share its exact belt phase.
        const x = lane * 1.08;
        for (let i = 0; i < steps * 2 - 1; i++) {
          const z = start + (i + 0.5) * run,
            y = 0.943 + (i + 0.5) * rise;
          quad(
            [x - 0.047, y, z],
            [x + 0.047, y, z],
            [x + 0.047, y + 0.004, z + 0.009],
            [x - 0.047, y + 0.004, z + 0.009],
            '#455761',
          );
        }
        flush();
        const belt = objects[first];
        belt.lane = lane;
        belts.push(belt);
      }
      for (const x of [-1.08, 0, 1.08]) {
        for (const a of [x - 0.04, x + 0.04]) {
          quad([a, -0.25, start], [a, 0.94, start], [a, h + 0.94, end], [a, h - 0.25, end], '#456276');
          for (const y of [0.09, 0.81])
            quad(
              [a * 1.001 + 0.001, y, start],
              [a * 1.001 + 0.001, y + 0.028, start],
              [a * 1.001 + 0.001, h + y + 0.028, end],
              [a * 1.001 + 0.001, h + y, end],
              '#adeee6',
              2,
            );
        }
        quad(
          [x - 0.05, 0.94, start],
          [x + 0.05, 0.94, start],
          [x + 0.05, h + 0.94, end],
          [x - 0.05, h + 0.94, end],
          '#162028',
        );
        for (const [z, y] of [
          [start, 0],
          [end, h],
        ])
          box(x, y + 0.45, z, 0.1, 0.97, 0.1, brass);
      }
      for (const side of [-1, 1]) {
        const x = side * 1.2;
        quad(
          [x, -0.3, start],
          [x, 3.2, start],
          [x, h + 3.2, end],
          [x, h - 0.3, end],
          '#284449',
          1.4,
          'paper',
          8,
          3,
        );
      }
      quad([-1.2, 3, start], [1.2, 3, start], [1.2, h + 3, end], [-1.2, h + 3, end], dark);
      for (let j = 0; j <= 6; j++)
        box(0, 2.95 + (h * j) / 6, start + (length * j) / 6, 2.39, 0.07, 0.085, '#f8ebbb', 'plain', 2);
      level = h / 2;
      landing(0, (start + end) / 2, 1.85, Math.hypot(length, h));
      floors.at(-1).rotation.x = -Math.atan2(h, length);
      for (const upper of [false, true]) {
        const len = upper ? top : start - 4,
          z = upper ? end + len / 2 : 4 + len / 2;
        level = upper ? h : 0;
        landing(0, z + (upper ? 0.65 : -0.65), 1.85, len + 1.3);
        box(0, -0.065, z, 2.4, 0.13, len, '#526770');
        box(0, 3.08, z, 2.4, 0.16, len, dark);
        for (const x of [-1.2, 1.2]) box(x, 1.5, z, 0.06, 3, len, '#334f57', 'paper');
        const edge = upper ? end + 0.22 : start - 0.22;
        box(0, 0.006, edge, 2.17, 0.012, 0.08, brass);
        place(0, 0);
      }
      level = 0;
    }
    function staircase() {
      cool = false;
      wallpaper = '#435751';
      place(0, 0);
      // A continuous pick surface covers both the steps and their vertical faces.
      function tread(z, d, h) {
        level = h;
        lamps = [[0, 1.7, z, 2.1]];
        box(0, -0.1, z, 2.4, 0.2, d, oak, 'wood');
        box(0, -0.027, z - d / 2, 2.36, 0.044, 0.032, brass);
        quad(
          [-0.81, 0.012, z - d / 2],
          [0.81, 0.012, z - d / 2],
          [0.81, 0.012, z + d / 2],
          [-0.81, 0.012, z + d / 2],
          '#ffffff',
          1.45,
          'runner',
          1,
          d / 2,
        );
      }
      level = height / 2;
      landing(0, 7, 1.55, Math.hypot(height, steps * run));
      if (!preview) floors[floors.length - 1].rotation.x = (reverse() ? 1 : -1) * Math.atan2(rise, run);
      // Pick planes reach into the room for collision continuity. Visible
      // landings end at the wall so they never share a plane with the floor.
      level = 0;
      landing(0, (start + 2.7) / 2, 1.55, start - 2.7);
      tread((start + 4) / 2, start - 4, 0);
      for (let i = 0; i < steps; i++) {
        const z = start + (i + 0.5) * run;
        tread(z, run, (i + 1) * rise);
        for (const side of [-1, 1]) {
          box(0.94 * side, 0.44, z, 0.055, 0.88, 0.055, brass);
          box(0.94 * side, 0.82, z, 0.09, 0.07, 0.09, light);
        }
      }
      tread(14 - (start + 4) / 2, start - 4, height);
      landing(0, 14 - (start + 2.7) / 2, 1.55, start - 2.7);
      level = 0;
      for (const side of [-1, 1]) {
        const x = side * 0.94;
        for (const offset of [-0.045, 0.045]) {
          const a = x + offset;
          quad(
            [a, 0.85, start],
            [a, 0.94, start],
            [a, height + 0.94, 14 - start],
            [a, height + 0.85, 14 - start],
            oak,
          );
        }
        quad(
          [x - 0.05, 0.94, start],
          [x + 0.05, 0.94, start],
          [x + 0.05, height + 0.94, 14 - start],
          [x - 0.05, height + 0.94, 14 - start],
          brass,
        );
        place(side * 1.2, 7, (side * PI) / 2);
        panel(0, 2.5, 0, 6, 5, wallpaper, 'paper', 1.65, 8, 6);
        for (const t of [-1.65, 0, 1.65]) {
          level = floorHeight(7 - t * side);
          lamps = [[side, 2.1, 7 - t * side, 1.4]];
          lamp(t, 2.07, -0.12);
        }
        level = 0;
        place(0, 0);
      }
      for (let i = 0; i < 8; i++) {
        level = floorHeight(4 + i * 0.75);
        box(0, 3.04, 4.375 + i * 0.75, 2.41, 0.2, 0.76, dark, 'wood');
        box(0, 2.94, 4 + i * 0.75, 2.41, 0.22, 0.15, oak);
      }
      level = height;
    }
    function passage(x, z, a) {
      place(x, z, a);
      lamps = [[x, 1.9, z, 2.9]];
      wallpaper = '#435751';
      box(0, -0.056, 0, 2.4, 0.11, 6, oak, 'wood');
      box(0, 2.98, 0, 2.4, 0.16, 6, dark, 'wood');
      carpet(6);
      for (const t of [-2.9, -1.5, 0, 1.5, 2.9]) {
        box(0, 2.83, t, 2.4, 0.15, 0.18, oak);
        for (const side of [-1, 1]) {
          box(side * 1.12, 1.42, t, 0.13, 2.84, 0.16, oak, 'wood');
          box(side * 1.12, 2.66, t, 0.22, 0.07, 0.24, brass);
        }
      }
      for (const side of [-1, 1]) {
        place(x + side * 1.2 * cos(a), z - side * 1.2 * sin(a), a + (side * PI) / 2);
        panel(0, 1.5, 0, 6, 3, wallpaper, 'paper', 1.5, 8, 4);
        for (const h of [0.12, 0.87, 2.74]) box(0, h, -0.04, 6, 0.1, 0.08, brass);
        lamp(0, 2.12, -0.14);
      }
      landing(x, z, a ? 8.6 : 1.55, a ? 1.55 : 8.6);
    }
    function emblem(x, n) {
      const y = 2.24;
      ring(x, y, -0.24, 0, 0.94, 0, 2 * PI, '#15242b', 56);
      ring(x, y, -0.25, 0.87, 0.92, 0, 2 * PI, brass, 56);
      ring(x, y, -0.26, 0.78, 0.79, 0, 2 * PI, light, 56);
      if (style === 'forest') {
        ring(x, y - 0.19, -0.27, 0, 0.32, 0, 2 * PI, light);
        for (const i of [-3, -1, 1, 3])
          ring(x + i * 0.153, y + (Math.abs(i) === 1 ? 0.37 : 0.16), -0.27, 0, 0.134, 0, 2 * PI, light, 16);
        return;
      }
      if (style === 'concert') {
        for (const side of [-1, 1]) {
          const xx = x + side * 0.3;
          ring(xx - 0.12, y - 0.29, -0.27, 0, 0.165, 0, 2 * PI, light);
          box(xx, y + 0.08, -0.28, 0.074, 0.81, 0.032, light);
        }
        box(x, y + 0.43, -0.29, 0.67, 0.15, 0.035, light);
        return;
      }
      for (let j = 0; j <= n; j++) {
        const a = (2 * PI * j) / (n + 1);
        ring(x + 0.34 * cos(a), y + 0.34 * sin(a), -0.27, 0.34, 0.363, 0, 2 * PI, light, 32);
      }
      ring(x, y, -0.28, 0, 0.105, 0, 2 * PI, brass);
    }
    function chamber(key, x, z, exits, picture) {
      level = floorHeight(z);
      const index = route.indexOf(key);
      const upper = index >= 2;
      cool = key === 'iron';
      wallpaper = { puppy: '#395e51', dog: '#354d66', iron: '#42566a', frank: '#873b28' }[key];
      if (upper)
        wallpaper = ['#865034', '#556135', '#235952', '#395569', '#454166', '#6e3f54', '#396172', '#886733'][
          index - 2
        ];
      if (index > 9)
        wallpaper = ['#284f76', '#383568', '#594276', '#6c305c', '#843443', '#482040'][index - 10];
      lamps = [
        [x, 2, z, 3.8],
        [x - 1.6, 2, z + 3.45, 0.85],
        [x + 1.6, 2, z + 3.45, 0.85],
        [x, 2, z - 3.5, 2],
        [x - 3, 2, z, 1.8],
        [x + 3, 2, z, 1.8],
      ];
      place(x, z);
      landing(x, z, 6.6, key === 'iron' || key === 'frank' ? 5.8 : 6.6);
      for (let i = 0; i < 20; i++)
        for (let j = 0; j < 4; j++)
          box(
            i * 0.4 - 3.8,
            -0.051,
            j * 2 - 3,
            0.397,
            0.1,
            1.995,
            cool ? '#768296' : '#b97c51',
            'wood',
            1 + random() * 0.4,
          );
      carpet(8);
      box(0, 4.55, 0, 8, 0.1, 8, oak, 'wood');
      for (let i = -3; i <= 3; i++) box(0, 4.35, i * 1.18, 8, 0.3, 0.2, dark);
      for (let i = 0; i < 4; i++) {
        const a = (i * PI) / 2,
          X = x + 4 * sin(a),
          Z = z + 4 * cos(a);
        place(X, Z, a);
        if (exits[i]) {
          portal(X, Z, a, exits[i]);
          if (i === 0) {
            if (key === 'puppy') portrait(-2.78, 2.14, 1.55, picture);
            else if (upper) emblem(-2.78, index);
            else portrait(-2.78, 2.14, 1.55, picture);
            plaque(-2.78, 0.9, -0.28, 1.6, 0.4, rooms[key].name);
            if (key === 'puppy') plaque(2.77, 2.1, -0.28, 1.85, 0.64, 'Elevator →', 'Express to Entity');
            else if (upper)
              plaque(
                2.77,
                2.1,
                -0.28,
                1.82,
                0.73,
                index === 9 ? 'Jazz' : String(index < 9 ? 9 - index : 15 - index),
                index < 9 ? 'Flights to Entity' : index === 9 ? 'Descend to' : 'Flights to Jazz',
              );
            else shelf(2.81, 1.58);
          }
        } else {
          wall(8);
          if (i === 1 && (key === 'puppy' || key === 'entity')) {
            const up = key === 'puppy';
            box(0, 1.63, -0.23, 2.52, 3.26, 0.24, dark, 'wood');
            for (const sign of [-1, 1]) {
              box(sign * 0.55, 1.49, -0.38, 1.08, 2.97, 0.1, '#986035', 'wood');
              for (const x of [0.06, 0.21, 0.9, 1.05]) box(sign * x, 1.49, -0.45, 0.036, 2.95, 0.05, brass);
            }
            plaque(0, 2.66, -0.48, 2.12, 0.54, 'Express elevator', 'Babel');
            plaque(
              0,
              1.61,
              -0.48,
              1.69,
              0.67,
              up ? 'Entity' : 'Puppy',
              up ? '↑ Ride to summit' : '↓ Ride to entrance',
            );
            hit(0, 1.55, -0.58, 2.3, 3, up ? 'ascend' : 'descend');
          } else if (key === 'jazz' && i === 0) {
            for (let j = -15; j <= 15; j++)
              box(j * 0.23, 2, -0.25, 0.214, 3.94, 0.26, j % 2 ? '#711735' : '#57152f', 'wood');
            plaque(0, 2.72, -0.46, 2.94, 0.94, 'Jazz', 'The blue room');
            box(0, 1.08, -0.78, 3.32, 0.82, 0.67, black);
            box(0, 0.42, -0.75, 3.22, 0.84, 0.59, '#38241e', 'wood');
            for (const x of [-1.52, 1.52]) {
              box(x, 0.52, -1.23, 0.14, 1.04, 0.24, black);
              box(x, 0.13, -1.23, 0.16, 0.07, 0.26, brass);
            }
            box(0, 1, -1.2, 3.31, 0.16, 0.58, black);
            box(0, 0.91, -1.2, 3.32, 0.028, 0.59, brass);
            hit(0, 1.11, -1.55, 3.32, 0.64, 'play');
            for (let j = 0; j < 21; j++) {
              const x = (j - 10) * 0.15;
              box(x, 1.14, -1.23, 0.14, 0.12, 0.43, '#ffefd2');
              if (![2, 6].includes(j % 7) && j < 20) box(x + 0.075, 1.23, -1.15, 0.095, 0.1, 0.26, black);
            }
            plaque(0, 1.76, -0.85, 2.17, 0.42, 'Play a tune', '', 'play');
          } else if (upper) {
            emblem(0, index);
            plaque(
              0,
              0.92,
              -0.27,
              2.78,
              0.57,
              rooms[key].name,
              key === 'entity' ? 'Summit · Depth 0' : 'WordNet · Depth ' + rooms[key].depth,
            );
            if (key === 'entity' && i === 0)
              plaque(0, 3.54, -0.27, 3.1, 0.52, 'Nine flights from Puppy', 'The apex of the noun hierarchy');
          } else if (i === 0 && cool) {
            hearth();
            plaque(0, 2.31, -1.16, 2.56, 0.63, 'Andiron', 'Take a rubbing', 'take');
          } else if (i === 0 && key === 'frank') supper();
          else {
            portrait(0, 2.23, 1.51, picture);
            plaque(0, 0.92, -0.27, 2, 0.42, rooms[key].name);
            if (i === 2 && key === 'puppy') plaque(0, 3.54, -0.27, 2, 0.42, 'Play again', '', 'restart');
          }
          lamp(-1.61);
          lamp(1.61);
          if (!upper && i !== 0) shelf(2.85, 1.57);
        }
      }
    }
    if (view) {
      const { room, slots, page, pages, back, notice } = view;
      seed = room.synset_id;
      const palette = ['#335449', '#484575', '#754431', '#345470', '#4e5632', '#703650', '#2c5366'];
      setStyle(branchStyle(room));
      const color =
        {
          forest: ['#345638', '#405937', '#254b3b'][seed % 3],
          concert: ['#761c38', '#641b32', '#521835'][seed % 3],
          observatory: '#23476c',
          arcade: '#dcad78',
          garden: '#458978',
        }[style] ?? palette[room.synset_id % palette.length];
      cool = style === 'observatory' || style === 'garden';
      lamps = [
        [0, 2, 0, 4],
        ...[0, 1, 2, 3].map((i) => [3.1 * sin((i * PI) / 2), 2, 3.1 * cos((i * PI) / 2), 1.9]),
      ];
      place(0, 0);
      const { radius } = view,
        k = radius / 4;
      landing(0, 0, 2 * radius - 1.4, 2 * radius - 1.4);
      if (
        (radius > 4 && !['concert', 'forest'].includes(style)) ||
        style === 'arcade' ||
        style === 'observatory'
      ) {
        for (let x = -4; x < 4; x++)
          for (let z = -4; z < 4; z++)
            box(
              x + 0.5,
              -0.055,
              z + 0.5,
              0.998,
              0.11,
              0.998,
              style === 'arcade'
                ? (x + z) % 2
                  ? '#b86242'
                  : '#e7b67c'
                : (x + z) % 2
                  ? '#475965'
                  : '#adb4af',
            );
        for (const x of [-3.65, 3.65]) {
          box(x, 0.004, 0, 0.045, 0.008, 7.34, brass);
          box(0, 0.004, x, 7.34, 0.008, 0.045, brass);
        }
      } else
        for (let j = 0; j < 20; j++)
          box(
            j * 0.4 - 3.8,
            -0.055,
            0,
            0.398,
            0.11,
            8,
            style === 'concert' ? '#6e3532' : style === 'forest' ? '#966b3e' : cool ? '#758596' : '#b37b50',
            'wood',
            1 + random() * 0.4,
          );
      if (['library', 'garden', 'concert'].includes(style)) carpet(8);
      box(0, 4.55, 0, 8, 0.1, 8, oak, 'wood');
      if (['observatory', 'garden', 'forest'].includes(style)) {
        // A glazed ceiling with contrasting ribs and alternating panes.
        const panes =
          style === 'forest'
            ? ['#b8d77d', '#79af67']
            : style === 'garden'
              ? ['#cff8be', '#80d7bd']
              : ['#7fbaff', '#b5ddff'];
        for (let x = -3; x < 3; x++)
          for (let z = -3; z < 3; z++)
            box(x + 0.5, 4.43, z + 0.5, 0.94, 0.06, 0.94, panes[(x + z + 6) % 2], 'plain', 2.4);
        for (let j = -3; j <= 3; j++) {
          box(j, 4.32, 0, 0.09, 0.16, 8, dark);
          box(0, 4.29, j, 8, 0.14, 0.09, dark);
        }
      } else {
        for (let j = -3; j <= 3; j++) {
          box(0, 4.35, j * 1.18, 8, 0.3, 0.2, dark);
          if (style === 'arcade') box(j * 1.18, 4.33, 0, 0.2, 0.3, 8, dark);
        }
      }
      for (let i = 0; i < 4; i++) {
        const a = (i * PI) / 2,
          x = 4 * sin(a),
          z = 4 * cos(a),
          edge = view.lift && i === 0 ? { name: 'Elevator', label: 'Step inside' } : slots[i];
        place(x, z, a);
        wallpaper = color;
        if (edge) {
          portal(x, z, a, null, edge);
          if (preview && edge.relation !== 'arcade' && !preview.stair(i, edge)) {
            // Terminate distant exits in shadow. No nested arcade previews.
            panel(0, 1.55, 0.09, 2.4, 3.1, '#172323');
            for (const side of [-1, 1]) box(side * 0.96, 1.4, 0.04, 0.05, 2.8, 0.05, brass);
          }
          if (edge.relation === 'arcade') {
            hit(0, 1.55, 0.99 / k, 2.1, 3.1, 'door' + i);
            hit(0, 3.18, -0.52, 2.18, 0.72, 'door' + i);
          } else if (view.lift && i === 0) hit(0, 3.18, -0.52, 2.18, 0.72, 'lift:board');
          else {
            hit(0, 3.18, -0.52, 2.18, 0.72, 'door' + i);
            hit(
              0,
              (edge.relation === 'up' ? 1 : edge.relation === 'down' ? -1 : 0) *
                (edge.escalator ? escalatorSize.height : height) +
                1.55,
              (passageLength(edge) - 0.25) / k,
              2.2,
              3.1,
              'door' + i,
            );
          }
        } else {
          wall(8);
          lamp(-1.57);
          lamp(1.57);
        }
        if (i === 0) {
          if (room.synset_id === entity) painting(k);
          else if (room.art != null) portrait(-2.78, 2.1, 1.53, room.art);
          else emblem(-2.78, 2 + (room.synset_id % 9));
          plaque(
            -2.78,
            room.synset_id === dogRoom ? 3.32 : 0.91,
            -0.26,
            1.94,
            0.61,
            room.name,
            'Map · B / Y',
            'map',
          );
          plaque(2.71, 2.95, -0.29, 1.84, 0.5, 'Settings', 'Voice · PC view', 'settings');
          if (pages > 1) {
            plaque(2.71, 2.23, -0.29, 1.84, 0.62, 'Next doors →', page + 1 + ' / ' + pages, 'next');
            plaque(2.71, 1.6, -0.29, 1.84, 0.46, '← Previous', '', 'prev');
          }
          plaque(
            2.71,
            0.94,
            -0.29,
            1.84,
            0.45,
            view.lift ? 'Cancel lift' : 'Elevator',
            view.lift ? 'Restore stairs' : 'Call car',
            'summit',
          );
          if (pages === 1) {
            if (slots[3])
              plaque(2.71, 2.28, -0.29, 1.84, 0.54, '← ' + slots[3].name, slots[3].label, 'door3');
            if (slots[1])
              plaque(2.71, 1.64, -0.29, 1.84, 0.54, slots[1].name + ' →', slots[1].label, 'door1');
          }
        } else if (i === 2) {
          plaque(-2.79, 2.13, -0.29, 1.92, 0.59, 'Home · Puppy', 'Restart', 'home');
          plaque(
            2.79,
            2.13,
            -0.29,
            1.92,
            0.59,
            back ? 'Retrace step' : 'Entrance',
            'Travel history',
            back ? 'back' : '',
          );
        } else {
          if (i === 1) shelf(-2.61, 1.25);
          else {
            // A readable in-world definition for headsets, independent of the DOM.
            const id = 'gloss|' + room.synset_id;
            material(id, 640, 768, (c, w, h) => {
              c.fillStyle = '#182a2a';
              c.fillRect(0, 0, w, h);
              c.strokeStyle = '#c19756';
              c.lineWidth = 7;
              c.strokeRect(8, 8, w - 16, h - 16);
              c.textAlign = 'center';
              c.fillStyle = '#f6c171';
              c.font = '54px Babel';
              c.fillText(room.name, w / 2, 104, w - 76);
              c.fillStyle = '#fff0c8';
              const words = room.gloss.split(';')[0].split(/\s+/);
              let lines,
                size = 40;
              do {
                c.font = size + 'px Source';
                lines = [''];
                for (const word of words) {
                  const line = (lines.at(-1) + ' ' + word).trim();
                  if (c.measureText(line).width > w - 86) lines.push(word);
                  else lines[lines.length - 1] = line;
                }
                if (lines.length * size * 1.24 < 555 || size <= 18) break;
                size -= 2;
              } while (true);
              lines.forEach((text, j) => c.fillText(text, w / 2, 188 + j * size * 1.24, w - 76));
            });
            panel(-2.71, 2.1, -0.28, 1.8, 2.16, '', id, 0);
          }
          plaque(2.78, 2.28, -0.29, 1.94, 0.61, room.name, 'Depth ' + room.depth);
          if (pages > 10)
            plaque(
              2.78,
              0.84,
              -0.29,
              1.86,
              0.45,
              i === 1 ? 'Skip 10 →' : '← Back 10',
              '',
              i === 1 ? 'fast' : 'rewind',
            );
          if (pages > 1)
            plaque(2.78, 1.5, -0.29, 1.86, 0.51, 'More doors →', page + 1 + ' / ' + pages, 'next');
        }
        if (!edge) {
          emblem(0, (room.depth % 8) + 2);
          plaque(0, 0.92, -0.28, 2.55, 0.55, room.name, 'WordNet · ' + room.synset_id);
        }
      }
      if (notice) {
        place(0, 0);
        plaque(0, 1.65, 1.3, 1.72, 0.35, notice);
      }
      flush();
      setStyle('library');
      // Resize only the chamber, keeping every stair and landing at human scale.
      for (const m of objects) {
        m.unfreezeWorldMatrix();
        m.position.x *= k;
        m.position.z *= k;
        m.scaling.set(k, 1, k);
        m.freezeWorldMatrix();
      }
      if (room.synset_id === dogRoom) makePet(true);

      if (view.lift) {
        const reflected = [];
        for (const m of objects) {
          if (m.isPickable || m.parent || m.name.startsWith('Hound ')) continue;
          const copy = m.clone('Landing reflection', null, true);
          copy.unfreezeWorldMatrix();
          copy.position.z = 2 * (radius + 3.5) - m.position.z;
          copy.scaling.z *= -1;
          copy.freezeWorldMatrix();
          reflected.push(copy);
        }
        objects.push(...reflected);
      }
      for (const [i, edge] of slots.entries()) {
        if (!edge || (view.lift && i === 0) || (preview && !preview.stair(i, edge))) continue;
        const first = objects.length,
          ground = floors.length;
        const down = edge.relation === 'down',
          arcade = edge.relation === 'arcade',
          flat = edge.relation === 'sense' || arcade;
        flight = 0;
        level = 0;
        if (arcade) {
          place(0, 0);
          lamps = [[0, 1.7, 4.35, 2.8]];
          landing(0, 4, 1.55, 2.6);
          box(0, -0.055, 4.7, 2.45, 0.11, 1.4, dark, 'wood');
          box(0, 3.05, 4.7, 2.45, 0.1, 1.4, dark);
          for (const side of [-1, 1]) {
            box(side * 1.18, 1.51, 4.7, 0.1, 3.02, 1.4, dark);
          }
          panel(0, 1.52, 5.32, 2.4, 3.04, '#163446');
        } else if (flat) {
          const length = passageLength(edge);
          stonePassage(edge);
          for (const side of [-1, 1])
            for (let bay = 0; bay < length / 2; bay++) {
              landing(side * 1.49, 5 + 2 * bay, 1.58, 0.74);
              const opening = B.MeshBuilder.CreateBox(
                'Arcade opening',
                { width: 0.05, height: 2.48, depth: 1.04 },
                scene,
              );
              opening.position.set(side * 1.17, 1.24, 5 + 2 * bay);
              opening.visibility = 0;
              opening.arch = { slot: i, bay, side };
              objects.push(opening);
              actions.push(opening);
            }
          landing(0, 4 + length / 2, 1.55, length + 2.6);
        } else if (edge.escalator) escalator();
        else staircase();
        const climb = edge.escalator ? escalatorSize.height : height;
        level = flat ? 0 : down ? 0 : climb;
        if (flat && !arcade) {
          // The next chamber will meet this door at the end of the landing.
          place(0, down ? 4 : 4 + passageLength(edge), down ? PI : 0);
          for (const side of [-1, 1]) box(side * 1.18, 1.53, -0.075, 0.09, 3.1, 0.18, dark, 'wood');
        }
        flush();
        const angle = (i * PI) / 2 + (down ? PI : 0),
          ox = ((down ? 8 + passageLength(edge) : 0) + radius - 4) * sin((i * PI) / 2),
          oz = ((down ? 8 + passageLength(edge) : 0) + radius - 4) * cos((i * PI) / 2);
        for (const m of [...objects.slice(first), ...floors.slice(ground)]) {
          m.unfreezeWorldMatrix();
          const { x, y, z } = m.position;
          m.position.set(
            ox + x * cos(angle) + z * sin(angle),
            y - (down ? climb : 0),
            oz + z * cos(angle) - x * sin(angle),
          );
          m.rotation.y += angle;
          m.computeWorldMatrix(true);
          m.freezeWorldMatrix();
        }
        if (arcade) {
          passages[i] = objects.slice(first);
          continue;
        }
        if (edge.escalator)
          for (const belt of belts) {
            belt.unfreezeWorldMatrix();
            belt.name = belt.lane === 1 ? 'Escalator up' : 'Escalator down';
            belt.axis = new B.Vector3(sin(angle) * run, rise, cos(angle) * run);
            belt.phase = 0;
          }
        if (!flat) {
          passages[i] = objects.slice(first);
          continue;
        }
        // Local x=0 is the hinge. Keep the plaque, trim and latch on the moving leaf.
        const firstLeaf = objects.length;
        place(1.19, 0);
        level = 0;
        lamps = [[1.19, 1.75, -1.45, 3.6]];
        box(0, 1.54, 0.06, 2.38, 3.1, 0.12, '#273b37', 'wood');
        for (const x of [-1.04, 1.04]) box(x, 1.5, -0.028, 0.04, 2.86, 0.05, brass);
        for (const y of [0.12, 1.1, 2.26, 2.9]) box(0, y, -0.028, 2.09, 0.04, 0.05, brass);
        box(0.956, 1.22, -0.09, 0.14, 0.38, 0.07, dark);
        box(0.956, 1.24, -0.154, 0.068, 0.068, 0.138, brass);
        plaque(0, 1.7, -0.11, 1.79, 0.65, edge.name, 'Enter');
        // The visitor can see the reverse face as the door swings shut.
        place(1.19, 0.12, PI);
        for (const x of [-1.04, 1.04]) box(x, 1.5, -0.028, 0.04, 2.86, 0.05, brass);
        for (const y of [0.12, 1.1, 2.26, 2.9]) box(0, y, -0.028, 2.09, 0.04, 0.05, brass);
        box(-0.956, 1.22, -0.09, 0.14, 0.38, 0.07, dark);
        box(-0.956, 1.24, -0.154, 0.068, 0.068, 0.138, brass);
        plaque(0, 1.7, -0.11, 1.79, 0.65, room.name, 'Return');
        flush();
        const leaf = objects.slice(firstLeaf);
        const dir = (i * PI) / 2,
          dist = radius + passageLength(edge);
        for (const m of leaf) {
          m.unfreezeWorldMatrix();
          m.name = 'Door ' + i;
          m.position.set(
            dist * sin(dir) - 1.19 * cos(dir),
            flat ? 0 : down ? -climb : climb,
            dist * cos(dir) + 1.19 * sin(dir),
          );
          m.rotation.y = dir;
        }
        // Both levers rotate about the same spindle in the moving leaf.
        const handles = [-0.22, 0.34].map((z) => {
          const lever = B.MeshBuilder.CreateBox(
            'Door lever ' + i,
            { width: 0.27, height: 0.052, depth: 0.053 },
            scene,
          );
          lever.bakeTransformIntoVertices(B.Matrix.Translation(-0.109, 0, 0));
          lever.parent = leaf[0];
          lever.position.set(1.19 + 0.956, 1.24, z);
          lever.material = material('Lever brass');
          lever.material.diffuseColor = B.Color3.FromHexString('#d8a554');
          lever.material.specularColor.set(0.48, 0.35, 0.15);
          lever.isPickable = false;
          objects.push(lever);
          return lever;
        });
        passages[i] = objects.slice(first);
        doors[i] = (fraction) => {
          for (const m of leaf) m.rotation.y = dir - fraction * 1.73;
        };
        doors[i].hinge = leaf[0];
        doors[i].grip = {
          yaw: dir,
          turn(amount) {
            for (const lever of handles) lever.rotation.z = amount * 0.59;
          },
          point() {
            return B.Vector3.TransformCoordinates(
              new B.Vector3(-0.155, 0, 0),
              handles[0].computeWorldMatrix(true),
            );
          },
        };
      }
      level = 0;
      status = () => {};
      return preview ? objects : floors;
    }
    // Enclosed lift interior outside the walking area.
    lamps = [[0, 2, -22, 4]];
    place(0, -22);
    box(0, -0.055, 0, 4, 0.1, 4, oak, 'wood');
    box(0, 3.25, 0, 4, 0.12, 4, dark);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      place(2 * sin(a), -22 + 2 * cos(a), a);
      box(0, 1.6, 0, 4, 3.2, 0.1, dark, 'wood');
      for (let j = -5; j <= 5; j++) box(0.36 * j, 1.6, -0.1, 0.033, 3.2, 0.08, brass);
      plaque(0, 2.22, -0.22, 2.67, 0.51, 'Express elevator', 'Babel');
      panel(0, 1.54, -0.24, 2.22, 0.55, '', 'indicator', 0);
    }
    const display = material('indicator', 512, 128, () => {});
    indicator = (text) => {
      const t = display.diffuseTexture,
        c = t.getContext();
      c.fillStyle = '#192725';
      c.fillRect(0, 0, 512, 128);
      c.fillStyle = '#ffc866';
      c.textAlign = 'center';
      c.font = '52px Babel';
      c.fillText(text, 256, 80);
      t.update();
    };
    flush();
    const zones = [];
    for (const [i, key] of route.entries()) {
      const first = objects.length;
      const next = route[i + 1];
      if (next && !rooms[key].exits.some((e) => e.target === next && e.relation === (i < 9 ? 'up' : 'down')))
        throw Error('Missing WordNet edge at ' + key);
      chamber(
        key,
        0,
        i * 14,
        [next, key === 'dog' ? 'frank' : null, route[i - 1], key === 'dog' ? 'iron' : null],
        i % 4,
      );
      if (next) {
        flight = i;
        staircase();
        flight = 0;
      }
      flush();
      zones.push(objects.slice(first));
    }
    scene.onBeforeRenderObservable.add(() => {
      const index = scene.activeCamera.position.z / 14;
      zones.forEach((meshes, i) => {
        const enabled = Math.abs(i - index) < 2.6;
        if (meshes[0].isEnabled() !== enabled) for (const m of meshes) m.setEnabled(enabled);
      });
    });
    chamber('frank', 14, 14, [null, null, null, 'dog'], 2);
    chamber('iron', -14, 14, [null, 'dog'], 3);
    passage(-7, 14, PI / 2);
    passage(7, 14, PI / 2);
    level = 0;
    place(-4, 0, -PI / 2);
    plaque(
      0,
      2.12,
      -0.46,
      3.38,
      0.8,
      'Find the dog that holds logs by the fire.',
      'Bring its name back to Puppy',
    );
    flush();
    function overlay(x, z, a, y, w, h, title, small) {
      level = floorHeight(z);
      place(x, z, a);
      const n = objects.length;
      plaque(0, y, 0, w, h, title, small);
      flush();
      return objects.slice(n);
    }
    const collected = overlay(-14, 16.67, 0, 2.31, 2.6, 0.68, 'Return to Puppy', 'Rubbing collected');
    const solved = overlay(0, -3.47, PI, 2.22, 2.8, 0.82, 'Andiron', 'Riddle solved');
    status = (rubbing, won) => {
      collected.forEach((m) => m.setEnabled(rubbing));
      solved.forEach((m) => m.setEnabled(won));
    };
    flush();
    return floors;
  }
  function makePet(home = false) {
    if (pet) return pet;
    flush();
    pet = hound(
      place,
      quad,
      (name) => {
        flush();
        if (!name) return;
        const part = objects.at(-1);
        part.unfreezeWorldMatrix();
        part.name = name;
        return part;
      },
      home,
    );
    return pet;
  }
  let status, indicator, pet;
  return {
    build,
    clear,
    advance(distance) {
      for (const belt of belts) {
        const phase = ((((distance * belt.lane) / run) % 1) + 1) % 1;
        belt.position.addInPlace(belt.axis.scale(phase - belt.phase));
        belt.phase = phase;
      }
    },
    swing: (i, t) => doors[i]?.(t),
    hinge: (i) => doors[i]?.hinge,
    grip: (i) => doors[i]?.grip,
    // Offset only top-level meshes. Articulated parts such as the dog's
    // eyes inherit the movement of their parent. Do not duplicate the stairs.
    position(offset, entrance) {
      for (const m of [...objects, ...groundMeshes]) {
        if (m.parent) continue;
        const frozen = m.isWorldMatrixFrozen;
        if (frozen) m.unfreezeWorldMatrix();
        m.position.addInPlace(offset);
        m.computeWorldMatrix(true);
        if (frozen) m.freezeWorldMatrix();
      }
      for (const m of passages[entrance] || []) m.isVisible = false;
    },
    passageOnly(i) {
      for (const m of objects) m.isVisible = passages[i].includes(m);
    },
    visible: (flag) => {
      for (const m of objects) m.isVisible = flag;
    },
    ready: () => objects.every((m) => m.isReady(true)),
    actions,
    makePet,
    get pet() {
      return pet;
    },
    display: (t) => indicator(t),
    update: (r, w) => status(r, w),
  };
}
