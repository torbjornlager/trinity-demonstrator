import { stations, books, upper, lower } from './district.js';

// North façade, reading room, high bridge and vaulted underpass.
export function library({ batch, material, rock, box, arch, windows, glow, random }, link) {
  const gold = '#efbb68',
    wood = '#925336',
    walnut = '#572e25',
    cream = '#ffe2a2',
    teal = '#4a9d99',
    blue = '#304454',
    iron = '#273444',
    lamp = '#fff5bf';
  let mesh = batch('Bridge', rock);
  function block(x, y, z, w, h, d, col, k = 1) {
    box(mesh, 0, z, y, x, w, h, d, col, k);
  }
  function wall(x, z, y, w, h, col, side = false) {
    block(x, y + h / 2, z, side ? 0.35 : w, h, side ? w : 0.35, col);
  }
  const titles = [
    'MIND',
    'ABSTRACTION',
    '↓   Passage',
    '↑   Bridge',
    'Memory',
    'Mind',
    'Dream',
    'Reading Room',
    'Turn around',
    '←  Lift',
    'Lift  →',
    'Natural History  →',
  ];
  const lettering = material('Brass lettering', 1024, 1024, (c) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const [i, t] of titles.entries()) {
      const x = (i % 2) * 512,
        y = Math.floor(i / 2) * 164;
      c.fillStyle = '#192e36';
      c.fillRect(x, y, 512, 164);
      c.lineWidth = 5;
      c.strokeStyle = '#c5975e';
      c.strokeRect(x + 6, y + 6, 500, 152);
      c.fillStyle = '#fff0c8';
      c.font = 'bold 86px Babel';
      c.fillText(t, x + 256, y + 84, 456);
    }
  });
  lettering.backFaceCulling = true;
  const letters = batch('District signs', lettering);
  function sign(i, x, y, z, w, dir = 1, side = false) {
    const u = (i % 2) / 2,
      v = (Math.floor(i / 2) * 164) / 1024;
    const pt = (s, t) => [
      x + (side ? 0 : (dir * s * w) / 2),
      y + t * w * 0.135,
      z + (side ? (-dir * s * w) / 2 : 0),
    ];
    letters.quad(pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1), '#ffffff', 1, [
      u,
      v + 164 / 1024,
      u + 0.5,
      v,
    ]);
  }
  function lantern(x, y, z) {
    block(x, y, z, 0.22, 0.62, 0.22, lamp, 1.8);
    for (const d of [-0.35, 0.35]) block(x, y + d, z, 0.34, 0.1, 0.34, gold);
    glow.quad(
      [x - 1.6, y + 1.6, z - 0.16],
      [x + 1.6, y + 1.6, z - 0.16],
      [x + 1.6, y - 1.6, z - 0.16],
      [x - 1.6, y - 1.6, z - 0.16],
      cream,
      0.68,
    );
  }
  // Keep the walk level with the Skywalk. The two gaps on the east side
  // lead to lift cars, clear of the straight line across the bridge.
  for (let z = 46.5; z < 89; z++) {
    block(0, 23.72, z + 0.5, 5.6, 0.56, 0.996, z % 2 ? '#958775' : '#aa977d');
  }
  block(0, 23.65, 46.25, 5.6, 0.65, 0.55, blue);
  for (const s of [-1, 1]) {
    block(s * 2.15, 24.016, 67.75, 0.065, 0.025, 43.5, gold);
    for (let z = 47; z <= 89; z++) {
      if (s > 0 && stations.some((v) => Math.abs(v - z) < 2.1)) continue;
      block(s * 2.65, 24.5, z, 0.085, 1, 0.085, gold);
      if (z % 5 === 0) lantern(s * 2.65, 25.39, z);
      for (const h of [0.4, 1]) block(s * 2.65, 24 + h, z, 0.11, 0.09, 1.03, gold);
    }
    for (let z = 51; z < 89; z += 6) {
      block(s * 2.52, 23, z, 0.5, 1.75, 0.62, iron);
      block(s * 2.52, 23.56, z, 0.7, 0.25, 0.81, gold);
    }
  }
  // Separate support piers leave the sky visible on both sides.
  for (const z of stations) {
    block(0, 11.55, z, 6, 23.7, 7, blue);
    for (const y of [0, 5, 12, 19, 23]) block(0, y, z, 6.35, 0.27, 7.3, iron);
    for (const s of [-1, 1]) {
      block(2.84, 23.72, z + s * 1.14, 0.55, 0.56, 2.28, blue);
      block(5.36, 11, z + s * 2.4, 5.42, 39, 0.32, blue);
      for (const x of [3, 7.7]) block(x, 11, z + s * 2.6, 0.38, 39, 0.45, gold);
      for (let y = 1; y < 29; y += 4) block(5.3, y, z + s * 2.61, 4.2, 2.8, 0.14, teal);
      for (const y of [lower, upper]) {
        block(2.88, y + 3.1, z + s * 2.15, 0.42, 0.24, 0.42, cream);
        block(2.9, y + 1.58, z + s * 2.15, 0.15, 3.17, 0.15, '#96fff5', 1.45);
        block(0, y + 0.024, z + s * 0.34, 5.5, 0.025, 0.06, '#91ffff');
      }
    }
    block(5.3, 30.5, z, 5.8, 0.62, 5.8, gold);
    block(7.85, 11, z, 0.34, 39, 4.8, walnut);
    for (const side of [-1, 1]) block(7.6, 11, z + side * 1.72, 0.1, 39, 0.14, gold);
    for (let y = -3; y <= 24; y += 3) {
      block(7.62, y, z, 0.1, 0.085, 4.5, gold);
      block(7.56, y, z, 0.14, 0.19, 0.52, cream, 1.35);
    }
    for (const y of [lower, upper]) {
      sign(y === lower ? 3 : 2, 2.87, y + 3.06, z, 3.35, 1, true);
      sign(8, 7.65, y + 1.7, z, 2.7, 1, true);
      for (const s of [-1, 1]) sign(s === 1 ? 10 : 9, 0, y + 3.05, z - s * 2.7, 1.88, s);
    }
  }
  sign(1, 0, 26.8, 49.5, 4.4, -1);
  sign(0, 0, 27.84, 46.6, 4.3);
  mesh.done();
  const cars = stations.map((z) => {
    mesh = batch('Passage lift', rock);
    block(5.33, -0.18, z, 4.7, 0.36, 4.45, iron);
    for (const s of [-1, 1]) {
      block(5.3, 0.018, z + s * 2, 4.44, 0.032, 0.055, '#88ffff');
      block(5.35, 1, z + s * 2.1, 4.6, 0.1, 0.1, gold);
      for (const x of [3.15, 7.55]) block(x, 1.65, z + s * 2.1, 0.12, 3.3, 0.12, gold);
      block(5.35, 3.22, z + s * 2, 4.5, 0.09, 0.13, cream);
    }
    block(5.32, 3.35, z, 4.64, 0.18, 4.35, wood);
    for (let j = 0; j < 40; j++) {
      const p = (a, r) => [
        5.3 + r * Math.cos((a * Math.PI) / 20),
        0.025,
        z + r * Math.sin((a * Math.PI) / 20),
      ];
      mesh.quad(p(j, 1), p(j + 1, 1), p(j + 1, 1.13), p(j, 1.13), '#96ffff', 1.35);
    }
    return mesh.done();
  });
  // A stone terrace covers the passage. Leave both shafts open.
  mesh = batch('Terrace', rock);
  block(-10, -0.3, 69, 25.9, 0.6, 40, blue);
  block(16, -0.3, 69, 16, 0.6, 40, blue);
  block(5.47, -0.3, 69, 5.04, 0.6, 24, blue);
  for (const s of [-1, 1]) {
    block(15 * s, 0.03, 69, 10, 0.06, 33, iron);
    block(15 * s, 0.07, 69, 9.5, 0.04, 32.5, teal, 0.68);
    for (let i = 0; i < 8; i++) {
      block(15 * s, 0.15, 55 + i * 4, 1.8, 0.22, 1.8, wood);
      lantern(15 * s, 0.65, 55 + i * 4);
    }
  }
  mesh.done();
  mesh = batch('Undercroft', rock);
  for (let z = 50; z < 88; z++)
    block(0, -6.32, z + 0.5, 6.4, 0.64, 0.997, z % 2 ? '#967f68' : '#a48b72');
  block(0, -1.03, 69, 6.4, 0.82, 38, iron);
  block(0, -0.52, 69, 5.9, 0.87, 38, blue);
  for (const s of [-1, 1]) {
    wall(0, 69 + s * 18.85, -6, 6.4, 5, blue);
    for (let z = 50.5; z < 88; z++) {
      if (s > 0 && stations.some((v) => Math.abs(z - v) < 2.5)) continue;
      wall(s * 3.1, z, -6, 1.02, 5, z % 2 ? blue : '#405261', true);
    }
    block(s * 1.75, -5.985, 69, 0.055, 0.02, 37, gold);
  }
  for (let z = 51; z <= 87; z += 6) {
    arch(0, z, -4.06, 2.62, 0.39, 0.39, '#ab926f', 1.17, 16, 0, mesh);
    for (const s of [-1, 1]) {
      block(s * 2.82, -5, z, 0.44, 2, 0.61, '#967f68');
      lantern(s * 2.58, -4.21, z - 0.25);
    }
  }
  sign(1, 0, -4, 50.4, 4, -1);
  sign(0, 0, -4, 87.6, 4);
  sign(1, 0, -3.02, 63, 3.2, -1);
  sign(0, 0, -3.02, 75, 3.2);
  mesh.done();
  // Mind is a lantern above a deep book repository, with a copper dome.
  mesh = batch('Mind rotunda', rock);
  block(0, 8, 100, 29, 31.6, 23, walnut);
  for (const y of [-6, 0, 6, 12, 18, 48]) {
    block(0, y - 0.31, 100, 30.5, 0.57, 24, wood);
    block(0, y - 0.36, 100, 30.85, 0.13, 24.3, gold);
    if (y === 48) continue;
    for (let x = -13; x <= 13; x += 2) {
      block(x, y + 2.7, 88.39, 1.05, 3.8, 0.33, x % 3 === 0 ? cream : teal);
    }
  }
  // The façade frames a double-height entrance.
  for (const s of [-1, 1]) {
    wall(s * 8.92, 89, 24, 11.86, 22, wood);
    wall(s * 14.64, 100, 24, 22, 22, walnut, true);
    for (let y = 24; y < 45; y += 7) {
      for (const x of [4.1, 7.3, 10.5, 13.7]) {
        block(s * x, y + 3.46, 88.54, 0.47, 7.04, 0.87, gold);
        for (const dy of [0.4, 5.8, 6.6]) block(s * x, y + dy, 88.46, 0.75, 0.32, 1, cream);
      }
      for (const x of [5.7, 8.9, 12.1]) {
        block(s * x, y + 2.9, 88.68, 2.4, 4.76, 0.36, walnut);
        block(s * x, y + 2.9, 88.4, 1.8, 4.36, 0.27, random() > 0.5 ? cream : '#ffa957', 1.25);
        block(s * x, y + 2.9, 88.16, 0.11, 4.5, 0.09, wood);
        for (let j = 0; j < 4; j++) block(s * x, y + 1.6 + j, 88.14, 1.94, 0.075, 0.09, wood);
      }
    }
    for (const y of [24, 31, 38, 45]) {
      block(s * 9, y + 0.13, 88.5, 12, 0.29, 1.25, gold);
    }
  }
  wall(0, 89, 29, 7, 17, wood);
  arch(0, 88, 26.8, 3, 0.54, 1, gold, 1.22);
  sign(0, 0, 31.6, 88, 7.5);
  // Gilded rose window above the entrance.
  for (let i = 0; i < 64; i++) {
    const rose = (k, r) => [
      r * Math.cos((k * Math.PI) / 32),
      38 + r * Math.sin((k * Math.PI) / 32),
      88.49,
    ];
    mesh.quad(rose(i, 0), rose(i, 3.16), rose(i + 1, 3.16), rose(i + 1, 0), i % 4 < 2 ? teal : cream);
    for (const r of [0.58, 2.4, 3.16])
      mesh.quad(rose(i, r), rose(i, r + 0.15), rose(i + 1, r + 0.15), rose(i + 1, r), gold);
  }
  // Opening from the east aisle onto the canopy bridge.
  wall(-2.95, 111.42, 24, 24.1, 22, walnut);
  wall(13.5, 111.42, 24, 3, 22, walnut);
  wall(10.55, 111.42, 24, 2.9, 8, walnut);
  wall(10.55, 111.42, 36, 2.9, 10, walnut);
  sign(11, 0, 27.15, 93, 3.8);
  for (let j = 0; j < 14; j++) {
    const r = 13 * Math.cos((j * Math.PI) / 28);
    for (let i = 0; i < 48; i++) {
      const v = (k, y) => [r * Math.cos((k * Math.PI) / 24), y, 100 + r * Math.sin((k * Math.PI) / 24)];
      mesh.quad(
        v(i, 47 + j),
        v(i + 1, 47 + j),
        v(i + 1, 45 + j),
        v(i, 45 + j),
        j % 3 ? teal : gold,
        1.12,
      );
    }
  }
  block(0, 60, 100, 0.42, 7, 0.42, gold);
  mesh.done();
  mesh = batch('Reading room', rock);
  for (let i = -14; i < 14; i++)
    for (let j = 89; j < 111; j += 2) {
      block(i + 0.5, 23.91, j + 1, 0.998, 0.18, 1.99, wood, 0.85 + random() * 0.55);
    }
  block(0, 24.014, 99, 4, 0.024, 19.5, '#a33937');
  for (const s of [-1, 1]) {
    for (const x of [1.73, 1.85]) block(x * s, 24.035, 99, 0.04, 0.018, 19.48, gold);
    // Brass edged pools and pendant lamps.
    block(s * 7, 24.22, 99, 3.86, 0.42, 7.86, gold);
    block(s * 7, 24.45, 99, 3.55, 0.09, 7.55, teal, 1.37);
    for (let j = 0; j < 60; j++)
      block(
        s * 7 + random() * 2 - 1,
        24.505,
        95.4 + random() * 7.2,
        random() * 1.34,
        0.009,
        0.025,
        '#a5fff6',
      );
    for (const z of [94, 99, 104]) {
      block(s * 7, 29.3, z, 0.05, 7.2, 0.05, gold);
      lantern(s * 7, 25.9, z);
    }
  }
  const spines = material('Leather bindings', 512, 512, (c) => {
    c.fillStyle = '#271623';
    c.fillRect(0, 0, 512, 512);
    for (let k = 1; k <= 6; k++) {
      let x = 0;
      while (x < 512) {
        const w = 9 + random() * 19,
          h = 46 + random() * 31,
          y = k * 85;
        c.fillStyle = ['#813730', '#a85a37', '#346164', '#714333', '#324460', '#a18751'][
          Math.floor(random() * 6)
        ];
        c.fillRect(x, y - h, w - 2, h);
        c.fillStyle = '#ecc187';
        for (const t of [6, 12, h - 8]) c.fillRect(x + 2, y - t, w - 6, 2);
        x += w;
      }
      c.fillStyle = '#4a291c';
      c.fillRect(0, k * 85 - 2, 512, 5);
    }
  });
  const shelves = batch('Book stacks', spines);
  for (const s of [-1, 1]) {
    const x = s * 13.97;
    for (let z = 89; z < 110; z += 3.6) {
      block(s * 14, 32, z, 0.55, 16, 0.35, wood);
      for (let y = 24; y < 39; y += 4) {
        shelves.quad([x, y + 4, z], [x, y + 4, z + 3.6], [x, y, z + 3.6], [x, y, z], '#ffffff', 1.1);
        block(x, y, z + 1.8, 0.65, 0.25, 3.65, gold);
      }
    }
  }
  for (const z of [90, 95, 100, 105, 110]) {
    arch(0, z, 31, 12, 0.75, 0.5, gold);
    for (const s of [-1, 1]) {
      block(s * 12.38, 27.5, z, 0.74, 7, 0.8, wood);
      for (const y of [24.36, 30.55, 31]) block(s * 12.38, y, z, 1.1, 0.32, 1.22, gold);
    }
  }
  for (let i = -3; i <= 3; i++) {
    const x = i * 4;
    for (let j = 0; j < 4; j++) {
      const y = 30 + j * 4;
      if (i >= 2 && j < 2) continue;
      shelves.quad(
        [x - 2, y + 4, 111],
        [x + 2, y + 4, 111],
        [x + 2, y, 111],
        [x - 2, y, 111],
        '#ffffff',
        0.92,
      );
      block(x, y, 110.85, 4, 0.21, 0.38, wood);
    }
    block(x - 2, i === 3 ? 41 : 36, 110.76, 0.22, i === 3 ? 6 : 14, 0.32, gold);
  }
  for (const { x } of books) {
    const z = 109.22;
    arch(0, z, 27, 1.48, 0.46, 0.74, gold, 1.4, 16, x);
    for (const s of [-1, 1]) block(x + s * 1.72, 25.5, z + 0.4, 0.49, 3, 0.74, gold);
    windows.quad(
      [x - 1.48, 27, z],
      [x + 1.48, 27, z],
      [x + 1.48, 24, z],
      [x - 1.48, 24, z],
      '#ffffee',
      1,
      [0, 0.33, 1, 1],
    );
    for (let j = 0; j < 20; j++) {
      const v = (k) => [
        x + 1.48 * Math.cos((Math.PI * k) / 20),
        27 + 1.48 * Math.sin((Math.PI * k) / 20),
        z,
      ];
      windows.quad(v(j), v(j + 1), [v(j + 1)[0], 27, z], [v(j)[0], 27, z], '#ffffee', 1, [
        j / 20,
        0,
        (j + 1) / 20,
        0.33,
      ]);
    }
    sign(5 + x / 8, x, 29.35, z, 4);
  }
  sign(1, 0, 30, 89.3, 6, -1);
  mesh.done();
  shelves.done();
  letters.done();
  return () => cars.forEach((car, i) => (car.position.y = link.cars[i].y));
}
