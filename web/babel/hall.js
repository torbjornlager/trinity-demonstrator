// Static architecture is batched per texture. Local coordinates face the wall,
// with +z away from the visitor. Bake colour falloff into the vertices.
const B = BABYLON,
  { sin, cos, PI } = Math;
const brass = '#db9a48',
  light = '#ffdb88',
  oak = '#995535',
  dark = '#432316',
  black = '#201719';
const compress = (v) => (v < 0.72 ? v : 0.72 + 0.28 * (1 - Math.exp(-3.57 * (v - 0.72))));

export function gallery(scene, art, choose) {
  const materials = new Map(),
    batches = new Map(),
    objects = [],
    actions = [];
  let yaw, dx, dz, random, cool, room, lamps, floor, flame, wallpaper;
  const place = (x, z, angle = 0) => {
    yaw = angle;
    dx = x;
    dz = z;
  };
  const point = (x, y, z) => [dx + x * cos(yaw) + z * sin(yaw), y, dz + z * cos(yaw) - x * sin(yaw)];
  function material(id, w, h, paint, alpha = false) {
    if (materials.has(id)) return materials.get(id);
    const m = new B.StandardMaterial(id, scene);
    m.specularColor = B.Color3.Black();
    m.backFaceCulling = false;
    if (paint) {
      const t = new B.DynamicTexture(id, { width: w, height: h }, scene, true);
      paint(t.getContext(), w, h);
      t.hasAlpha = alpha;
      t.update();
      t.anisotropicFilteringLevel = 4;
      m.diffuseTexture = t;
      m.useAlphaFromDiffuseTexture = alpha;
    }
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
  function quad(a, b, c, d, col, amount = 1, mat = 'plain', u = 1, v = 1) {
    if (!batches.has(mat)) batches.set(mat, { positions: [], indices: [], colors: [], uvs: [] });
    const mesh = batches.get(mat),
      n = mesh.positions.length / 3;
    for (const vert of [a, b, c, d]) {
      const pos = point(...vert);
      mesh.positions.push(...pos);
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
    panel(0, 2.25, 0, w, 4.5, wallpaper, 'paper', 1.45, w * 1.3, 6);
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
    for (const [extra, z, col] of [
      [0.33, -0.1, dark],
      [0.28, -0.15, brass],
      [0.23, -0.18, light],
      [0.18, -0.2, '#763b19'],
      [0.09, -0.22, brass],
      [0.04, -0.24, light],
    ]) {
      box(x, y, z, size + extra, size + extra, 0.065, col);
    }
    panel(x, y, -0.28, size, size, '', id, 0);
  }
  function door(x, target, kind, width = 1.68) {
    const lift = target === 'lift',
      up = kind === 'up',
      base = up ? 0.42 : 0.08,
      r = width / 2,
      y = 2.37;
    const col = lift ? '#a46225' : '#154944';
    for (let i = 0; i < (up ? 3 : 1); i++) {
      const z = -0.48 - (up ? 2 - i : 0) * 0.26;
      box(
        x,
        ((i + 0.5) * base) / (up ? 3 : 1),
        z,
        width + 0.74 - i * 0.12,
        base / (up ? 3 : 1),
        0.85,
        '#ad8260',
        'wood',
      );
      box(x, ((i + 1) * base) / (up ? 3 : 1), z - 0.41, width + 0.78 - i * 0.12, 0.028, 0.09, brass);
    }
    box(x, (y + base) / 2, -0.25, width, y - base, 0.29, black);
    ring(x, y, -0.35, 0, r, 0, PI, col);
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) / 6 - 1;
      box(
        x + a * r,
        (y + base) / 2,
        -0.372,
        width / 12 - 0.009,
        y - base,
        0.065,
        col,
        'wood',
        0.91 + 0.1 * (i % 2),
      );
    }
    for (const side of [-1, 1]) {
      box(x + side * (r + 0.138), y / 2, -0.22, 0.31, y, 0.42, dark, 'wood');
      box(x + side * (r + 0.138), y / 2, -0.44, 0.2, y, 0.06, oak, 'wood');
      for (const d of [0, 0.24]) box(x + side * (r + d), y / 2, -0.48, 0.04, y, 0.08, brass);
      for (const h of [0.28, 0.5, y - 0.08]) box(x + side * (r + 0.14), h, -0.3, 0.39, 0.105, 0.55, brass);
      box(x + side * 0.019, (base + y) / 2, -0.43, 0.026, y - base, 0.028, brass);
      for (const h of [base + 0.18, 1.35, y - 0.19])
        box(x + side * r * 0.5, h, -0.427, r - 0.145, 0.031, 0.045, brass);
      for (const d of [0.105, r - 0.087])
        box(x + side * d, (base + y) / 2, -0.43, 0.021, y - base - 0.18, 0.032, brass);
      ring(x + side * 0.17, 1.16, -0.485, 0.044, 0.076, 0, 2 * PI, light);
    }
    for (let i = 0; i < 17; i++) {
      ring(x, y, -0.443, r, r + 0.33, (i * PI) / 17, ((i + 1) * PI) / 17 - 0.006, i % 2 ? oak : '#c48a4d', 6);
    }
    for (const d of [-0.08, 0, 0.26, 0.33]) ring(x, y, -0.459, r + d - 0.019, r + d + 0.019, 0, PI, light);
    const cy = y + 0.245;
    ring(x, cy, -0.45, 0, 0.227, 0, 2 * PI, dark);
    ring(x, cy, -0.457, 0.197, 0.222, 0, 2 * PI, brass);
    if (lift) {
      for (const s of [-1, 1]) box(x + s * 0.054, cy, -0.48, 0.04, 0.245, 0.023, light);
    } else {
      ring(x, cy - 0.054, -0.46, 0, 0.073, 0, 2 * PI, light);
      for (const i of [-1.5, -0.5, 0.5, 1.5])
        ring(x + i * 0.067, cy + 0.089 - i * i * 0.033, -0.46, 0, 0.031, 0, 2 * PI, light);
    }
    plaque(
      x,
      1.81,
      -0.49,
      width * 0.89,
      0.61,
      lift ? 'Lift' : room[target].name,
      lift ? 'Other senses of dog' : up ? '↑  Broader term' : '↓  More specific',
    );
    hit(x, 1.67, -0.59, width + 0.34, 2.9, target);
  }
  // One small animated texture, independent of the static hearth geometry.
  let lastFrame = 0;
  scene.onBeforeRenderObservable.add(() => {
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
  });
  function hearth() {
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
  function directory(here, rooms) {
    box(0, 1.85, -0.44, 3.5, 3.55, 0.75, '#40281c', 'wood');
    for (const s of [-1, 1]) {
      column(s * 1.77, -0.73);
      lamp(s * 2.15);
      for (let j = 1; j <= 6; j++) box(s * j * 0.24, 1.86, -0.89, 0.198, 3.41, 0.18, '#976134', 'wood');
    }
    plaque(0, 2.92, -1.06, 2.92, 0.56, 'Other senses of dog', 'Choose a floor');
    const floors = { dog: 'The animal', iron: 'A support for logs', frank: 'A sausage in a bun' };
    rooms[here].exits
      .filter((e) => e.relation === 'lift')
      .forEach(({ target }, i) => {
        plaque(0, 2.12 - i * 0.78, -1.12, 2.5, 0.68, rooms[target].name, floors[target], target);
      });
    plaque(0, 0.69, -1.12, 1.9, 0.38, 'Cancel', '', 'cancel', '#512922');
  }
  function build(rooms, here, lift, rubbing, won, vr) {
    wallpaper =
      { domestic: '#855035', corgi: '#8b3844', iron: '#42566a', canine: '#334361', frank: '#963e20' }[here] ||
      '#395e51';
    flame = null;
    for (const m of objects) m.dispose();
    objects.length = actions.length = 0;
    room = rooms;
    cool = here === 'iron' || here === 'canine';
    let seed = room[here].synset_id;
    random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    lamps = [
      [-1.42, 2.2, 2.82, 0.63],
      [1.42, 2.2, 2.82, 0.63],
      [0, 2.8, 0.4, 2.8],
      [-3.53, 2, -1, 1.6],
      [3.53, 2, -1, 1.6],
      [0, 2, -3, 1.5],
    ];
    if (here === 'iron') lamps.push([0, 1, 2, 0.75]);
    place(0, 0);
    for (let i = 0; i < 24; i++)
      for (let j = 0; j < 6; j++) {
        const x = -4.2 + i * 0.35,
          z = -3.6 + j * 1.2;
        quad(
          [x, 0, z],
          [x + 0.346, 0, z],
          [x + 0.346, 0, z + 1.195],
          [x, 0, z + 1.195],
          cool ? '#888785' : '#cd8958',
          1 + random() * 0.42,
          'wood',
        );
      }
    for (let j = 0; j < 6; j++) {
      const z = j - 3.6;
      quad(
        [-1.01, 0.012, z],
        [1.01, 0.012, z],
        [1.01, 0.012, z + 1],
        [-1.01, 0.012, z + 1],
        '#ffffff',
        1.49,
        'runner',
        1,
        0.5,
      );
    }
    box(0, 4.59, 0, 8.5, 0.18, 7.3, '#765440', 'wood');
    for (let i = -3; i <= 3; i++) {
      box(i * 1.18, 4.42, 0, 0.175, 0.2, 7.2, oak, 'wood');
      box(0, 4.37, i * 1.1, 8.4, 0.22, 0.18, dark, 'wood');
    }
    place(0, 3.6);
    wall(8.4);
    if (lift) {
      directory(here, rooms);
      for (const x of [-3.14, 3.14]) shelf(x, 1.41);
    } else if (here === 'dog') {
      door(-2.78, 'puppy', 'down', 1.52);
      door(0, 'lift');
      door(2.78, 'corgi', 'down', 1.52);
    } else if (here === 'iron' || here === 'frank') {
      here === 'iron' ? hearth() : supper();
      door(2.95, 'lift', null, 1.49);
      shelf(-3, 1.52);
      if (here === 'iron')
        plaque(
          0,
          2.31,
          -1.16,
          2.56,
          0.63,
          'Andiron',
          rubbing ? 'Rubbing collected' : 'Take a rubbing',
          'take',
        );
    } else {
      const { target, relation } = room[here].exits[0];
      door(0, target, relation);
      portrait(-2.73, 2.24, 1.66, { puppy: 0, canine: 3, corgi: 2, domestic: 1 }[here]);
      plaque(-2.73, 0.86, -0.25, 1.63, 0.43, room[here].name, '', vr ? '' : 'book');
      shelf(2.78, 1.9);
      if (won) plaque(0, 1.82, -0.66, 1.75, 0.65, 'Andiron', 'Riddle solved', 'restart', '#793220');
    }
    if (!lift && !['iron', 'frank'].includes(here)) {
      lamp(-1.39);
      lamp(1.39);
    }
    for (const side of [-1, 1]) {
      place(4.2 * side, 0, (side * PI) / 2);
      wall(7.2);
      if (here === 'dog' && !lift) door(0, side === 1 ? 'domestic' : 'canine', 'up', 2.08);
      else portrait(0, 2.17, 1.66, side === 1 ? 2 : 3);
      for (const x of [-2.42, 2.42]) shelf(x, 1.6);
      lamp(-1.34);
      lamp(1.34);
    }
    place(0, -3.6, PI);
    wall(8.4);
    shelf(2.92, 1.58);
    shelf(-2.92, 1.58);
    lamp(-1.67);
    lamp(1.67);
    plaque(0, 2.71, -0.25, 2.8, 0.68, room[here].name, 'Babel  ·  The riddle');
    plaque(
      0,
      1.94,
      -0.25,
      2.9,
      0.59,
      'Find the dog that holds logs by the fire.',
      'Bring its name back to Puppy',
    );
    plaque(0, 1.24, -0.25, 2.53, 0.47, 'Face the doors', '', 'face');
    plaque(0, 0.67, -0.25, 2.53, 0.47, 'Restart riddle', '', 'restart');
    if (vr) {
      // A waist-high lectern puts the objective in the headset, independent of DOM overlays.
      if (here === 'puppy') place(-1.52, 0.49, -0.61);
      else place(-2.01, -0.02, -0.8);
      box(0, 0.51, 0.115, 0.15, 1.02, 0.16, oak, 'wood');
      box(0, 0.05, 0, 0.7, 0.1, 0.52, dark);
      plaque(
        0,
        1.24,
        0,
        1.56,
        0.46,
        won ? 'Riddle solved' : rubbing ? 'Return to Puppy' : 'Find the dog that holds logs',
        won ? 'Andiron' : rubbing ? 'Andiron · Rubbing collected' : 'The riddle',
      );
      plaque(
        0,
        0.86,
        0,
        1.56,
        0.24,
        won ? 'Play again' : rubbing ? 'Select the doors to return' : 'by the fire. Bring its name home.',
        '',
        won ? 'restart' : '',
      );
    }
    flush();
    // Keep the landing area fixed so XR teleportation never points at a disposed floor.
    if (!floor) {
      floor = B.MeshBuilder.CreateGround('Teleport', { width: 6.3, height: 4.4 }, scene);
      floor.position.z = -0.87;
      floor.visibility = 0;
    }
    return floor;
  }
  return { build, actions };
}
