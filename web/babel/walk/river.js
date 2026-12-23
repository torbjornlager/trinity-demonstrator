import { lands, channel } from './district.js';

export function river({ batch, material, rock, box, random }, boat) {
  const sand = '#de9258',
    rust = '#a4452f',
    amber = '#ffcd75',
    blue = '#11657a',
    ivory = '#fff1bc',
    dark = '#442e37';
  let b = batch('Gorge', rock);
  const block = (x, y, z, w, h, d, c) => box(b, 0, z, y, x, w, h, d, c);
  // Irregular strata and snow lines share the same ridges.
  function peak(x, y, z, r, h, colors) {
    const n = 10,
      edges = Array.from({ length: n }, () => 0.72 + random() * 0.42);
    function pt(i, j) {
      const a = (i * 2 * Math.PI) / n,
        t = j / colors.length,
        k = r * (1 - t) * edges[i % n];
      return [
        x + k * Math.cos(a) + r * 0.14 * t,
        y + h * (t + 0.036 * Math.sin((i * 4 * Math.PI) / n) * Math.sin(t * Math.PI)),
        z + k * Math.sin(a),
      ];
    }
    for (let i = 0; i < n; i++)
      colors.forEach((c, j) =>
        b.quad(
          pt(i, j),
          pt(i + 1, j),
          pt(i + 1, j + 1),
          pt(i, j + 1),
          c,
          0.82 + 0.32 * Math.sin((i * 2 * Math.PI) / n),
        ),
      );
  }
  for (let x = 28; x < 100; x++) {
    const bank = (v, s) => [v, 31.42, channel(v) + s * 8];
    b.quad(bank(x, -1), bank(x + 1, -1), bank(x + 1, 1), bank(x, 1), '#18899e', [0.6, 0.68, 1.3, 1.2]);
    for (let i = 0; i < 9; i++)
      block(
        x + random(),
        31.435 + random() * 0.02,
        channel(x) + random() * 13 - 6.5,
        0.18 + random() * 1.25,
        0.012,
        0.06,
        i % 3 ? '#4fb7bd' : '#99e3cf',
      );
    if (x % 3 === 0)
      for (const s of [-1, 1]) {
        const z = channel(x) + s * (8 + random() * 2);
        block(x, 28, z, 4, 8, 6, sand);
        const layers = 1 + Math.floor(random() * 6);
        for (let j = 0; j < layers; j++)
          block(
            x,
            32 + j * 1.35,
            z + s * (2 + j * 0.4),
            4.3,
            1.38,
            7,
            [rust, sand, '#b45f49', '#f1b878'][j % 4],
          );
        if (x % 2 === 0)
          peak(x, 31, z + s * 10, 10, 12 + random() * 16, [
            '#70495a',
            '#805359',
            '#ba7654',
            sand,
            ivory,
          ]);
        for (let i = 0; i < 3; i++)
          peak(x + random() * 2, 31.5, z - s * 2.7, 0.64, 1 + random() * 3, [
            '#154438',
            '#2b7453',
            '#79a949',
          ]);
      }
  }
  for (const x of [29, 97]) {
    for (let i = -6; i <= 6; i++)
      block(x + i * 0.3, 31.9, 161, 0.29, 0.2, 3.24, i % 2 ? sand : '#c78142');
    for (const s of [-1, 1]) {
      block(x, 32.9, 161 + s * 1.5, 0.25, 4.6, 0.25, dark);
      block(x, 35.28, 161 + s * 1.5, 0.39, 0.2, 0.39, amber);
    }
  }
  b.done();
  b = batch('Survey tower', rock);
  for (let j = 0; j < 9; j++) {
    block(113, 30 - j * 4, 161, 32 + j * 0.45, 4, 32 + j * 0.45, j % 2 ? sand : rust);
    block(113, 31.6 - j * 4, 161, 32.7 + j * 0.45, 0.45, 32.7 + j * 0.45, amber);
  }
  for (let i = -7; i <= 7; i++)
    for (let j = -7; j <= 7; j++)
      block(113 + i * 2, 32.01, 161 + j * 2, 1.98, 0.02, 1.98, (i + j) % 2 ? '#ecc58c' : '#f5d399');
  for (const s of [-1, 1])
    for (let j = 0; j < 5; j++) {
      const w = 9 - j * 1.4;
      for (const t of [-1, 1]) {
        block(113 + s * 13, 34 + j * 4, 161 + t * 13, w, 4, w, j % 2 ? rust : sand);
        block(113 + s * 13, 36 + j * 4, 161 + t * 13, w + 0.5, 0.4, w + 0.5, amber);
        block(113 + s * 13, 35 + j * 4, 161 + t * 13, w + 0.04, 0.6, w + 0.04, blue);
      }
      if (j === 0)
        for (const side of [-1, 1]) block(113 + side * 6.8, 33, 161 + s * 15.65, 10.4, 2.1, 0.65, rust);
      if (j === 0 && s < 0) block(113, 33, 161 + s * 15.65, 3.2, 2.1, 0.65, rust);
      if (j === 0 && s === 1) block(128.65, 33, 161, 0.65, 2.1, 24, rust);
    }
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI) / 36;
    box(
      b,
      a,
      113 * Math.sin(a) + 161 * Math.cos(a) + 5,
      32.045,
      113 * Math.cos(a) - 161 * Math.sin(a),
      0.31,
      0.04,
      i % 9 === 0 ? 2 : 0.55,
      i % 9 === 0 ? blue : rust,
    );
  }
  for (const [x, z, r, h] of [
    [113, 161, 4, 7],
    [111, 159, 1.9, 4],
    [114, 163, 2, 5],
  ])
    peak(x, 32, z, r, h, [blue, '#398d84', '#799959', sand, '#926051', ivory, '#ffffff']);
  const titles = ['Ferry to Geography', 'Natural History', 'Geography', ...lands.map((g) => g.label)];
  const ink = material('Survey plates', 1024, 1024, (c) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    titles.forEach((t, i) => {
      c.fillStyle = '#073644';
      c.fillRect(0, i * 128, 1024, 128);
      c.strokeStyle = amber;
      c.lineWidth = 6;
      c.strokeRect(5, i * 128 + 5, 1014, 118);
      c.fillStyle = ivory;
      c.font = 'bold 92px Babel';
      c.fillText(t.toUpperCase(), 512, i * 128 + 68, 955);
    });
  });
  const labels = batch('Destinations', ink);
  function plaque(x, y, z, a, i, w) {
    const p = (s, t) => [x + ((s * w) / 2) * Math.cos(a), y + t * 0.4, z - ((s * w) / 2) * Math.sin(a)];
    labels.quad(p(-1, 1), p(1, 1), p(1, -1), p(-1, -1), '#ffffff', 1, [0, i / 8, 1, (i + 1) / 8]);
  }
  for (const x of [29, 97]) {
    plaque(x - 0.15, 34.9, 161, Math.PI / 2, x === 29 ? 0 : 2, 3.9);
    plaque(x + 0.15, 34.9, 161, -Math.PI / 2, 1, 5);
  }
  for (const [i, g] of lands.entries()) {
    const p = (u, v) => [g.x + u * Math.cos(g.a), 32 + v, g.z - u * Math.sin(g.a)];
    b.quad(p(-1.6, 0), p(1.6, 0), p(1.6, 4), p(-1.6, 4), '#6bffff', [0.6, 0.6, 1.7, 1.7]);
    for (const s of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const [x, y, z] = p(s * 1.85, 0.45 + j * 0.9);
        block(x, y, z, 0.75, 0.9, 0.75, j % 2 ? rust : sand);
      }
    plaque(...p(0, 4.25), g.a, i + 3, 4.65);
  }
  labels.done();
  b.done();
  b = batch('River launch', rock);
  block(0, -0.4, 0, 6, 0.68, 2.85, blue);
  for (let i = -9; i <= 9; i++) block(i * 0.315, -0.04, 0, 0.303, 0.08, 2.85, i % 2 ? sand : '#bc703c');
  for (const s of [-1, 1]) {
    block(0, 0.29, s * 1.41, 6, 0.62, 0.16, rust);
    block(0, 0.62, s * 1.41, 6, 0.08, 0.2, amber);
    for (const x of [-2.65, 2.65]) {
      block(x, 0.77, s * 1.38, 0.13, 0.42, 0.13, dark);
      block(x, 1, s * 1.38, 0.21, 0.28, 0.21, ivory);
      block(x, 1.17, s * 1.38, 0.27, 0.07, 0.27, blue);
    }
  }
  const launch = b.done();
  return () => {
    launch.position.set(boat.x, 32, boat.z);
    launch.rotation.y = boat.heading;
  };
}
