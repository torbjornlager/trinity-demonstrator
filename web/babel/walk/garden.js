import { canopy, specimens } from './district.js';

export function conservatory({ batch, material, rock, box, random }) {
  const { x: X, z: Z, y: Y, r: R, foot, top } = canopy;
  const tau = Math.PI * 2;
  const green = '#196758',
    mint = '#99ffd2',
    gold = '#ffd483',
    iron = '#184a46',
    bark = '#915533',
    oak = '#bc8960';
  const foliage = ['#7eba45', '#3c9452', '#43b28b', '#a7d452', '#297756', '#67bd5b'];
  const pick = (arr) => arr[Math.floor(random() * arr.length)];
  const section = batch('Canopy bridge', rock);
  let b = section;
  function block(x, y, z, w, h, d, color, k = 1) {
    box(b, 0, z, y, x, w, h, d, color, k);
  }
  function beam(p, q, r, color, t = r, n = 6) {
    const B = BABYLON.Vector3;
    const dir = B.FromArray(q).subtract(B.FromArray(p)).normalize();
    const axis = B.Cross(dir, Math.abs(dir.y) > 0.9 ? B.Right() : B.Up()).normalize(),
      u = axis.asArray(),
      v = B.Cross(dir, axis).asArray();
    const edge = (pt, r, i) =>
      pt.map((k, j) => k + r * (Math.cos((i * tau) / n) * u[j] + Math.sin((i * tau) / n) * v[j]));
    for (let i = 0; i < n; i++)
      b.quad(
        edge(p, r, i),
        edge(p, r, i + 1),
        edge(q, t, i + 1),
        edge(q, t, i),
        color,
        0.74 + 0.34 * Math.cos((i * tau) / n),
      );
  }
  function globe(x, y, z, r, h, color, n = 8) {
    function pt(i, j) {
      const a = (i * tau) / n,
        lat = ((j - 2) * tau) / 8;
      return [
        x + r * Math.cos(a) * Math.cos(lat),
        y + h * Math.sin(lat),
        z + r * Math.sin(a) * Math.cos(lat),
      ];
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 4; j++)
        b.quad(
          pt(i, j),
          pt(i + 1, j),
          pt(i + 1, j + 1),
          pt(i, j + 1),
          color,
          0.52 + j * 0.28 + random() * 0.22,
        );
  }
  function polar(a, r, y) {
    return [X + Math.sin(a) * r, y, Z + Math.cos(a) * r];
  }
  function band(r, y, h, col, n = 64) {
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n,
        d = (tau * (i + 1)) / n;
      b.quad(
        polar(a, r, y),
        polar(d, r, y),
        polar(d, r, y - h),
        polar(a, r, y - h),
        col,
        [1.12, 1.12, 0.65, 0.65],
      );
    }
  }
  // The library stair and the narrower landing fit between the right pool and the shelves.
  for (let i = 0; i < 42; i++) {
    const h = ((i + 1) * 8) / 42,
      z = foot + ((i + 0.5) * (top - foot)) / 42;
    block(X, 24 + h / 2, z, 2.7, h, 0.334, green);
    block(X, 24 + h - 0.024, z, 2.72, 0.05, 0.35, oak);
    block(X, 24 + h - 0.018, z - 0.178, 2.68, 0.04, 0.018, mint, 1.36);
  }
  block(X, 31.75, 110, 2.7, 0.5, 4, oak);
  for (let s of [-1, 1]) {
    const x = X + s * 1.25;
    beam([x, 25, foot], [x, 33, top], 0.061, gold);
    for (let j = 0; j <= 14; j++) block(x, 24.5 + (j * 8) / 14, foot + j, 0.071, 1, 0.071, gold);
    block(x, 33, 110, 0.095, 0.095, 4, gold);
    block(x, 25.53, foot, 0.09, 3.06, 0.09, green);
  }
  // Timber suspension bridge with braided green cables and warm lanterns.
  for (let i = 0; i < 68; i++) {
    block(X, 31.88, 112.25 + i / 2, 4.52, 0.24, 0.49, i % 3 ? oak : '#c69868');
  }
  for (const s of [-1, 1]) {
    const x = X + s * 2.15;
    block(x, 31.67, 129, 0.29, 0.45, 34, iron);
    block(x, 33, 129, 0.12, 0.12, 34, gold);
    block(X + s * 1.84, 32.008, 129, 0.075, 0.016, 34, mint);
    const cable = (z) => [x, 33.48 + 4.4 * ((z - 128) / 16) ** 2, z];
    for (let z = 112; z < 144; z += 2) {
      beam(cable(z), cable(z + 2), 0.12, green);
      beam([x, 32, z], cable(z), 0.036, gold);
      if (z % 6 === 0) {
        block(x, 32.65, z, 0.16, 1.3, 0.16, iron);
        globe(x, 33.46, z, 0.23, 0.33, '#fffa94');
      }
    }
    for (const z of [112, 144]) block(x, 34.4, z, 0.36, 7.3, 0.36, green);
  }
  for (let j = 0; j <= 16; j++) {
    const a = (j / 16) * Math.PI * 0.5;
    block(X - 2 + 2 * Math.sin(a), 24.034, 94 - 2 * Math.cos(a), 0.13, 0.027, 0.12, mint);
  }
  for (let x = 2.2; x < X - 2; x += 0.34) block(x, 24.034, 92, 0.18, 0.027, 0.12, mint);
  section.done();
  const frames = batch('Palm house', rock);
  b = frames;
  // Stone foundations, ribbed iron structure and floating promenade.
  band(R - 0.25, 31.8, 36, green);
  for (let j = 0; j < 6; j++) {
    band(R, 31.95 - j * 6, 1, iron);
    band(R + 0.04, 31.65 - j * 6, 0.19, gold);
  }
  for (let i = 0; i < 72; i++) {
    const a = (tau * i) / 72,
      d = (tau * (i + 1)) / 72;
    for (let j = 0; j < 6; j++) {
      const r = 5.28 + j * 1.93;
      b.quad(
        polar(a, r, Y),
        polar(d, r, Y),
        polar(d, r + 1.93, Y),
        polar(a, r + 1.93, Y),
        pick(['#c3ab80', '#dfc696', '#d5b882']),
        [0.83, 0.85, 1.1, 1.1],
      );
    }
    b.quad(
      polar(a, 5.32, Y - 0.14),
      polar(d, 5.32, Y - 0.14),
      polar(d, 0, Y - 0.14),
      polar(a, 0, Y - 0.14),
      '#329ba1',
      0.84 + random() * 0.26,
    );
    for (const r of [5.36, 8.9, 9.1, 15.92])
      b.quad(
        polar(a, r, Y + 0.022),
        polar(d, r, Y + 0.022),
        polar(d, r + 0.075, Y + 0.022),
        polar(a, r + 0.075, Y + 0.022),
        r === 9.1 ? gold : green,
      );
  }
  band(5.36, 32.28, 0.6, iron);
  const glass = material(
    'Sea glass',
    64,
    64,
    (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#bcffad65');
      g.addColorStop(0.42, '#71edc125');
      g.addColorStop(1, '#93ffda49');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    },
    true,
  );
  const panes = batch('Glazing', glass);
  for (let i = 0; i < 32; i++) {
    const angle = ((i - 0.5) * tau) / 32,
      next = angle + tau / 32;
    const shell = (a, k) => polar(a, R * Math.cos((k * tau) / 40), 43 + R * Math.sin((k * tau) / 40));
    beam(polar(angle, R, 0), shell(angle, 0), 0.24, green);
    for (let j = 0; j < 10; j++) {
      const p = shell(angle, j),
        q = shell(angle, j + 1);
      beam(p, q, 0.145, green);
      if (j % 3 === 0) beam(p, shell(next, j), 0.1, gold);
      panes.quad(p, q, shell(next, j + 1), shell(next, j), '#ffffff');
    }
    if (i !== 16 && i !== 8)
      panes.quad(shell(angle, 0), shell(next, 0), polar(next, R, Y), polar(angle, R, Y), '#ffffff');
    for (const y of [37, 42]) beam(polar(angle, R, y), polar(next, R, y), 0.08, gold);
  }
  globe(X, 59, Z, 2.1, 1.12, '#fff5b2');
  panes.done();
  frames.done();
  const tree = batch('Kapok', rock);
  b = tree;
  function crown(x, y, z, r) {
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      globe(
        x + r * 0.51 * Math.sin(a),
        y + random() * 1.25,
        z + r * 0.51 * Math.cos(a),
        r * (0.43 + 0.23 * random()),
        r * 0.41,
        pick(foliage),
        6,
      );
    }
  }
  beam([X, 31, Z], [X, 49, Z], 1.85, bark, 0.7, 12);
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    beam(polar(a, 4.7, 31.8), polar(a, 1, 35.8), 0.53, bark, 0.95);
    const end = polar(a, 5.4 + random() * 3.6, 40 + i * 0.79);
    const joint = polar(a, 3, end[1] - 3);
    beam([X, end[1] - 5, Z], joint, 0.68, bark, 0.48);
    beam(joint, end, 0.5, bark, 0.16);
    crown(...end, 3.8);
    for (let j = 0; j < 4; j++) {
      const p = polar(a + 0.15 * j, 6 + j * 0.4, end[1]);
      beam(p, [p[0], p[1] - random() * 5 - 1, p[2]], 0.036, green);
    }
  }
  crown(X, 51, Z, 5.8);
  tree.done();
  b = batch('Fern beds', rock);
  function fern(p, size) {
    for (let j = 0; j < 13; j++) {
      const a = j * 2.4,
        r = size * (0.35 + random() * 0.72),
        h = size * (0.45 + random() * 1.14);
      const leaf = (t, w) => [
        p[0] + Math.cos(a) * r * t - Math.sin(a) * w,
        p[1] + h * (1.9 * t - 1.24 * t * t),
        p[2] + Math.sin(a) * r * t + Math.cos(a) * w,
      ];
      const color = pick(foliage);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const t = i / 5,
            v = (i + 1) / 5;
          b.quad(
            leaf(t, 0),
            leaf(t, side * r * 0.18 * Math.sin(t * Math.PI)),
            leaf(v, side * r * 0.18 * Math.sin(v * Math.PI)),
            leaf(v, 0),
            color,
            side > 0 ? 1.26 : 0.87,
          );
        }
      }
    }
  }
  for (let i = 0; i < 45; i++) {
    const a = (tau * i) / 45;
    if (Math.abs(a - Math.PI) > 0.23 && Math.abs(a - Math.PI / 2) > 0.21) {
      const p = polar(a, 16, 32);
      fern(p, 2.1 + random() * 1.5);
      if (i % 3 === 0) {
        beam(p, polar(a, 15.4, 39), 0.24, bark, 0.16);
        crown(...polar(a, 15.4, 39), 2.6);
      }
    }
    fern(polar(a, 4.7, 31.9), 0.84 + random());
    const color = pick(['#ffcc45', '#ffa17c', '#fff0ce']);
    for (let j = 0; j < 3; j++)
      globe(...polar(a + j * 0.026, 4.85, 32.85 + random() * 0.56), 0.18, 0.18, color, 5);
  }
  b.done();
  const board = material('Botanical lettering', 1024, 1152, (c) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const titles = [
      'Natural History',
      'Mind',
      ...specimens.map((g) => g.label),
      '↑  Natural History',
      'Library  →',
    ];
    for (const [i, t] of titles.entries()) {
      c.fillStyle = '#153729';
      c.fillRect(0, i * 128, 1024, 128);
      c.lineWidth = 5;
      c.strokeStyle = gold;
      c.strokeRect(4, i * 128 + 4, 1016, 120);
      c.fillStyle = '#fff5bc';
      c.font = 'bold 98px Babel';
      c.fillText(t.toUpperCase(), 512, i * 128 + 67, 945);
    }
  });
  const signs = batch('Field labels', board);
  function sign(i, p, a, w, h) {
    const v = (s, t) => [
      p[0] + ((s * w) / 2) * Math.cos(a),
      p[1] + (t * h) / 2,
      p[2] - ((s * w) / 2) * Math.sin(a),
    ];
    signs.quad(v(-1, 1), v(1, 1), v(1, -1), v(-1, -1), '#ffffff', 1, [0, i / 9, 1, (i + 1) / 9]);
  }
  for (const [z, y, w, i] of [
    [94, 26.86, 2.76, 7],
    [112, 35, 4, 0],
    [144, 36, 7.8, 0],
  ]) {
    sign(i, [X, y, z - 0.035], 0, w, 0.87);
    sign(1, [X, y, z + 0.035], Math.PI, w, 0.87);
  }
  sign(8, [X, 25.9, 89.3], Math.PI, 3.8, 0.85);
  const glow = material('Sunlit doorways', 128, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ffffb3');
    g.addColorStop(0.6, '#73db9c');
    g.addColorStop(1, '#fffa8c');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 200; i++) {
      c.fillStyle = '#ffffdd';
      c.fillRect(random() * w, random() * h, 2, 2);
    }
  });
  const doors = batch('Grove doors', glow);
  b = batch('Leaf arches', rock);
  for (const [i, g] of specimens.entries()) {
    const p = (u, v) => [g.x + u * Math.cos(g.a), Y + v, g.z - u * Math.sin(g.a)];
    doors.quad(p(-1.5, 2.6), p(1.5, 2.6), p(1.5, 0), p(-1.5, 0), '#ffffff', 1, [0, 0.4, 1, 1]);
    for (const s of [-1, 1]) {
      beam(p(1.7 * s, 0), p(1.7 * s, 2.6), 0.26, green);
      for (let j = 0; j < 8; j++) {
        const arc = (t) => p(1.7 * s * (1 - t * t), 2.6 + 2.25 * t);
        const t = j / 8,
          v = (j + 1) / 8;
        beam(arc(t), arc(v), 0.24, green);
        doors.quad(arc(v), p(0, 2.6 + 2.25 * v), p(0, 2.6 + 2.25 * t), arc(t), '#ffffff', 1, [
          0,
          0.4 * (1 - v),
          1,
          0.4 * (1 - t),
        ]);
      }
      globe(...p(s * 1.7, 2.6), 0.32, 0.32, gold);
    }
    sign(i + 2, p(0, 5.25), g.a, 4.4, 0.83);
  }
  b.done();
  doors.done();
  signs.done();
}
