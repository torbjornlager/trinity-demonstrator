import { machines } from './district.js';

export function railway({ batch, material, rock, box }, train) {
  const iron = '#26354a',
    steel = '#537187',
    night = '#111b2d',
    gold = '#ffad30',
    white = '#f7f5ce',
    aqua = '#62ffff',
    red = '#d34221';
  let b = batch('Mountain line', rock);
  // Local coordinates relative to the track centre at platform height.
  function part(x, y, z, w, h, d, c) {
    box(b, 0, z, 32 + y, 113 + x, w, h, d, c);
  }
  const names = [
    '01   TECHNOLOGY',
    '02   GEOGRAPHY',
    'ENGINE HALL',
    ...machines.map((g) => g.label.toUpperCase()),
  ];
  const font = material('Rail lettering', 1024, 1024, (c) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    names.forEach((s, i) => {
      c.fillStyle = '#071525';
      c.fillRect(0, i * 128, 1024, 128);
      c.fillStyle = i < 2 ? gold : aqua;
      c.fillRect(0, i * 128, 1024, 6);
      c.font = 'bold 86px Source';
      c.fillText(s, 512, i * 128 + 68, 940);
    });
  });
  const signs = batch('Station signs', font);
  function sign(i, x, y, z, a, w) {
    const p = (u, v) => [
      x + u * w * 0.5 * Math.cos(a),
      32 + y + 0.43 * v,
      z - u * w * 0.5 * Math.sin(a),
    ];
    signs.quad(p(-1, 1), p(1, 1), p(1, -1), p(-1, -1), '#ffffff', 1, [0, i / 8, 1, (i + 1) / 8]);
  }
  for (const s of [-1, 1]) {
    const z = 225 - s * 48;
    part(0, -0.18, z - s * 0.6, 4, 0.36, 1.2, steel);
    part(0, 0.01, z - s * 0.23, 4, 0.025, 0.18, gold);
    for (const side of [-1, 1]) {
      part(side * 2.35, 1.65, z, 0.42, 4, 0.5, iron);
      part(side * 2.35, 1.5, z - s * 0.26, 0.12, 3, 0.04, aqua);
    }
    part(0, 3.8, z, 6, 0.45, 1.5, steel);
    sign(s === 1 ? 0 : 1, 113, 3.23, z - s * 0.48, s === 1 ? 0 : Math.PI, 5.1);
    sign(s === 1 ? 1 : 2, 113, 3.23, z + s * 0.48, s === 1 ? Math.PI : 0, 5.1);
  }
  part(0, -1.34, 225, 10, 0.5, 96, night);
  for (let z = 177.5; z < 273; z++) part(0, -1, z, 3, 0.21, 0.33, steel);
  for (const side of [-1, 1]) {
    part(side * 0.91, -0.8, 225, 0.15, 0.2, 96, white);
    for (let i = 0; i < 6; i++)
      part(
        side * (7 + i * 1.6),
        2 - i * 1.45,
        225,
        6,
        18 + i * 2,
        76 + i * 1.2,
        i % 2 ? '#864637' : '#a96445',
      );
    part(side * 4.6, 1.7, 225, 1, 6, 76, iron);
    for (let z = 187; z <= 263; z += 4) {
      part(side * 3.91, 1.6, z, 0.43, 6, 0.43, steel);
      part(side * 3.6, 2.4, z, 0.22, 0.32, 1.4, z % 12 === 7 ? gold : aqua);
    }
    for (const y of [0.2, 0.45, 3.1])
      part(side * 3.62, y, 225, 0.15, 0.11, 76, y === 0.2 ? gold : steel);
  }
  part(0, 5, 225, 10, 1, 76, night);
  for (let z = 187; z <= 263; z += 4) {
    part(0, 4.35, z, 8, 0.35, 0.55, steel);
    part(0, 4.13, z, 2.5, 0.1, 0.4, white);
  }
  for (let i = 0; i < 6; i++)
    part(0, 5.6 + i * 1.65, 225, 18 - i * 2.5, 1.7, 76 - i * 6, i % 2 ? '#b87852' : '#995743');
  b.done();
  b = batch('Turbine hall', rock);
  part(0, -17, 289, 32, 34, 32, iron);
  for (let i = -7; i <= 7; i++)
    for (let j = -7; j <= 7; j++)
      part(i * 2, 0.01, 289 + j * 2, 1.96, 0.02, 1.96, (i + j) % 2 ? steel : '#648595');
  for (const s of [-1, 1]) {
    for (let i = -15; i <= 15; i += 5) {
      part(s * 15.65, 4, 289 + i, 0.68, 62, 0.68, steel);
      if (i !== 0 || s === 1) part(i, 4, 289 + s * 15.65, 0.68, 62, 0.68, steel);
    }
    for (let i = 0; i < 4; i++) {
      part(s * 15.65, 4 + i * 5, 289, 0.8, 0.44, 32, gold);
      part(0, 4 + i * 5, 289 + s * 15.65, 32, 0.44, 0.8, gold);
    }
    part(s * 15.8, 1, 289, 0.6, 2, 32, iron);
    part(s * 9, 1, 273.3, 13, 2, 0.6, iron);
  }
  part(0, 1, 304.8, 32, 2, 0.6, iron);
  for (let i = -15; i <= 15; i += 5) {
    part(i, 20, 289, 0.7, 1, 32, steel);
    part(i, 19.45, 289, 0.18, 0.1, 28, white);
  }
  for (const [i, g] of machines.entries()) {
    const p = (u, v) => [g.x + u * Math.cos(g.a), 32 + v, g.z - u * Math.sin(g.a)];
    b.quad(p(-1.6, 0), p(1.6, 0), p(1.6, 4), p(-1.6, 4), aqua, [0.55, 0.55, 1.65, 1.65]);
    for (const s of [-1, 1]) {
      const [x, , z] = p(s * 1.87, 0);
      part(x - 113, 2.3, z, 0.64, 4.6, 0.64, iron);
      for (let j = 0; j < 4; j++) part(x - 113, 0.4 + j * 0.38, z, 0.7, 0.15, 0.7, gold);
    }
    sign(i + 3, g.x, 4.25, g.z, g.a, 4.5);
  }
  signs.done();
  part(0, 10, 289, 1.7, 20, 1.7, aqua);
  b.done();
  // A rotating assembly inside the central generator.
  b = batch('Rotor', rock);
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    for (const y of [1, 6, 11]) {
      box(b, a, 2.54, y, 0, 0.7, 0.88, 0.62, steel);
      if (i % 2 === 0) box(b, a, 3.04, y, 0, 0.69, 0.78, 0.62, gold);
      if (i % 3 === 0) box(b, a, 1.31, y, 0, 0.34, 0.45, 2.4, iron);
    }
    if (i % 3 === 0) box(b, a, 2.55, 6, 0, 0.26, 10, 0.25, aqua);
  }
  const rotor = b.done();
  rotor.position.set(113, 32, 289);
  b = batch('Express', rock);
  part(0, -0.32, 0, 3.7, 0.64, 8, iron);
  part(0, 2.88, 0, 3.8, 0.26, 8, gold);
  for (const s of [-1, 1]) {
    part(0, 2.56, s * 3.88, 3.78, 0.41, 0.22, red);
    part(s * 1.78, 0.45, 0, 0.18, 0.9, 8, red);
    part(s * 1.78, 0.92, 0, 0.21, 0.08, 8, white);
    part(s * 1.78, 2.51, 0, 0.21, 0.5, 8, iron);
    part(s * 0.85, 2.73, 0, 0.13, 0.06, 7, white);
    part(s * 1.48, 0.29, 0, 0.55, 0.57, 5, steel);
    part(s * 1.48, 0.61, 0, 0.55, 0.1, 5, red);
    for (const z of [-3.88, -1.6, 1.6, 3.88]) part(s * 1.75, 1.34, z, 0.15, 2.7, 0.15, iron);
    for (const end of [-1, 1]) {
      part(s * 1.46, 1.17, end * 3.9, 0.65, 2.4, 0.15, red);
      part(s * 1.46, 1.55, end * 3.99, 0.39, 0.39, 0.02, white);
    }
  }
  const car = b.done();
  const doors = [-1, 1].map((s) => {
    b = batch('Sliding doors', rock);
    for (const end of [-1, 1]) {
      part(0, 0.41, end * 3.83, 1.13, 0.82, 0.1, steel);
      part(0, 2.28, end * 3.83, 1.13, 0.24, 0.1, steel);
      for (const side of [-1, 1]) part(side * 0.54, 1.48, end * 3.83, 0.05, 1.4, 0.1, gold);
    }
    return { s, mesh: b.done() };
  });
  return () => {
    car.position.z = train.z;
    for (const { s, mesh } of doors) {
      mesh.position.z = train.z;
      mesh.position.x = s * (1.68 - 1.11 * train.closed);
    }
    rotor.rotation.y = performance.now() * 0.00036;
  };
}
