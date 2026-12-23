// Stone blocks, mortar and mineral grain baked once into a repeating texture.
function stone(c, w, h) {
  let seed = 93;
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  c.fillStyle = '#35383b';
  c.fillRect(0, 0, w, h);
  for (let j = 0; j < 6; j++)
    for (let i = -1; i < 4; i++) {
      const x = ((i + (j % 2) * 0.5) * w) / 4,
        y = (j * h) / 6;
      const g = 150 + rand() * 65;
      c.fillStyle = 'rgb(' + g + ',' + (g - 6) + ',' + (g - 15) + ')';
      c.fillRect(x + 2, y + 2, w / 4 - 4, h / 6 - 4);
      c.fillStyle = '#ffffff55';
      c.fillRect(x + 3, y + 3, w / 4 - 6, 2);
      c.fillStyle = '#14171966';
      c.fillRect(x + 3, y + h / 6 - 5, w / 4 - 5, 3);
    }
  for (const size of [32, 12, 4, 1]) {
    for (let i = 0; i < (2 * w * h) / (size * size); i++) {
      c.fillStyle = rand() < 0.52 ? '#191a2016' : '#fff3d113';
      c.fillRect(rand() * w, rand() * h, size * rand() * 2, size * rand());
    }
  }
}
export function vault({ place, box, quad, panel, ring, material }, words, length) {
  const B = BABYLON,
    pi = Math.PI;
  material('ashlar', 512, 512, stone);
  const lit = (id, paint) => {
    const m = material(id, 512, 256, paint, id !== 'opal');
    m.disableLighting = true;
    m.emissiveTexture = m.diffuseTexture;
    m.emissiveColor = B.Color3.White();
  };
  lit('opal', (c) => {
    c.fillStyle = '#ffefd6';
    c.fillRect(0, 0, 512, 256);
  });
  lit('mist', (c) => {
    const g = c.createLinearGradient(0, 0, 512, 0);
    for (const [x, a] of [
      [0, 0],
      [0.4, 0.09],
      [0.5, 0.54],
      [0.6, 0.09],
      [1, 0],
    ])
      g.addColorStop(x, 'rgba(255,220,174,' + a + ')');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 256);
  });
  const rock = '#797a77',
    rim = '#7a756c',
    iron = '#242e34';
  place(0, 0);
  for (let i = 0; i < length; i++)
    for (let j = 0; j < 4; j++) {
      const x = j * 0.6 - 1.2,
        z = 4 + i;
      quad(
        [x, 0, z],
        [x + 0.6, 0, z],
        [x + 0.6, 0, z + 1],
        [x, 0, z + 1],
        j === 0 || j === 3 ? '#e1c7a6' : '#918880',
        0.93,
        'ashlar',
        0.5,
        0.5,
      );
    }
  for (const x of [-0.54, -0.48, 0.48, 0.54]) box(x, 0.003, 4 + length / 2, 0.022, 0.006, length, iron);
  for (let i = 0; i < 24; i++) {
    const p = (n, z) => [1.2 * Math.cos((n * pi) / 24), 2.52 + 1.2 * Math.sin((n * pi) / 24), z];
    quad(
      p(i, 4),
      p(i, 4 + length),
      p(i + 1, 4 + length),
      p(i + 1, 4),
      '#545f68',
      1,
      'ashlar',
      length / 2,
      0.11,
    );
  }
  for (const z of [4.08, 6, 8, 10, 12, 14, 15.92]) {
    for (const d of [-0.06, 0.06]) ring(0, 2.52, z + d, 1.08, 1.22, 0, pi, rim);
    for (let i = 0; i < 24; i++) {
      const p = (n, t) => [1.08 * Math.cos((n * pi) / 24), 2.52 + 1.08 * Math.sin((n * pi) / 24), z + t];
      quad(p(i, -0.06), p(i, 0.06), p(i + 1, 0.06), p(i + 1, -0.06), rock);
    }
    for (const s of [-1, 1]) {
      box(s * 1.14, 1.26, z, 0.16, 2.52, 0.17, rim, 'ashlar');
      for (const y of [0.12, 2.43]) box(s * 1.12, y, z, 0.22, 0.15, 0.25, iron);
    }
  }
  for (const s of [-1, 1])
    for (let i = 0; i < length / 2; i++) {
      place(s * 1.2, 5 + i * 2, (s * pi) / 2);
      // Each illuminated threshold has a matching walkable floor in hall.js.
      for (const side of [-1, 1]) {
        panel(side * 0.78, 1.26, 0, 0.44, 2.52, rock, 'ashlar', 1, 0.25, 1.5);
        const x = side * 0.56;
        quad([x, 0, 0], [x, 0, 0.38], [x, 1.49, 0.38], [x, 1.49, 0], rock, 0.78, 'ashlar', 0.7, 1);
      }
      for (let n = 0; n < 24; n++) {
        const p = (j, z) => [0.56 * Math.cos((j * pi) / 24), 1.49 + 0.56 * Math.sin((j * pi) / 24), z];
        const top = (j) => [p(j, 0)[0], 2.52, 0];
        quad(p(n, 0), p(n + 1, 0), top(n + 1), top(n), rock, 0.94, 'ashlar', 0.08, 0.5);
        quad(p(n, 0), p(n, 0.38), p(n + 1, 0.38), p(n + 1, 0), rock, 0.65, 'ashlar', 0.65, 0.06);
      }
      quad([-0.56, 0, 0], [0.56, 0, 0], [0.56, 0, 0.38], [-0.56, 0, 0.38], rim, 1, 'ashlar');
      // Flare behind the aperture so angled views are not cut off by a long tunnel.
      for (const s of [-1, 1]) {
        const x = s * 0.56;
        quad([x, 0, 0.38], [x * 1.76, 0, 1.3], [x * 1.76, 2.1, 1.3], [x, 2.1, 0.38], rock, 0.35, 'ashlar');
      }
      panel(0, 1.1, 1.3, 2, 2.2, '#163446');
      for (const [r, w, col, mat] of [
        [0.62, 0.12, rim, 'plain'],
        [0.566, 0.05, iron, 'plain'],
        [0.55, 0.016, '#ffffff', 'opal'],
      ]) {
        const z = mat === 'opal' ? -0.068 : -0.038;
        for (const x of [-1, 1]) panel(x * (r + w / 2), 0.745, z, w, 1.49, col, mat, mat === 'opal' ? 0 : 1);
        if (mat === 'opal') {
          for (let j = 0; j < 32; j++) {
            const p = (n, a) => [a * Math.cos((n * pi) / 32), 1.49 + a * Math.sin((n * pi) / 32), z];
            quad(p(j, r), p(j, r + w), p(j + 1, r + w), p(j + 1, r), '', 0, mat);
          }
        } else ring(0, 1.49, z, r, r + w, 0, pi, col);
      }
      for (const x of [-0.56, 0.56]) panel(x, 0.745, -0.076, 0.42, 1.49, '', 'mist', 0);
      const word = words[(i + (s > 0 ? length / 2 : 0)) % words.length].name.toUpperCase(),
        id = 'vault|' + word;
      lit(id, (c) => {
        c.textAlign = 'center';
        c.shadowColor = '#69dafa';
        c.shadowBlur = 18;
        c.fillStyle = '#defaff';
        c.font = '50px Source';
        c.fillText(word, 256, 160, 480);
      });
      panel(0, 2.32, -0.082, 1.5, 0.62, '', id, 0);
      for (const side of [-1, 1]) {
        const x = side * 0.55;
        quad(
          [x - 0.65, 0.008, -0.79],
          [x + 0.65, 0.008, -0.79],
          [x + 0.65, 0.008, 0.79],
          [x - 0.65, 0.008, 0.79],
          '',
          0,
          'halo',
        );
      }
    }
}
