import { direction, flight } from './explore.js';
const B = BABYLON;
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
export const tread = { rise: 0.16, run: 0.36, count: 12 };
const { rise, run, count } = tread;

// Measure from the low end even when the room was entered from above.
// The camera follows a ramp, but the soles and shadow follow horizontal faces.
export function staircaseAt(view, p, beltDistance) {
  const slot = direction(p.x, p.z),
    edge = view.slots[slot];
  if (!edge || !['up', 'down'].includes(edge.relation)) return null;
  const up = edge.relation === 'up',
    sign = up ? 1 : -1;
  const nx = [0, 1, 0, -1][slot] * sign,
    nz = [1, 0, -1, 0][slot] * sign;
  const side = p.x * nz - p.z * nx;
  if (Math.abs(side) > 1.05) return null;
  const steps = edge.escalator ? count * 2 : count;
  const dist = Math.max(Math.abs(p.x), Math.abs(p.z)) - view.radius;
  const u = up ? dist - flight.bottom : (edge.escalator ? flight.top : flight.bottom) + steps * run - dist;
  if (u < -0.58 || u > steps * run + 0.58) return null;
  const motion = edge.escalator ? beltDistance * (side >= 0 ? 1 : -1) : 0;
  const shift = ((motion % run) + run) % run;
  const base = up ? 0 : -steps * rise;
  return {
    nx,
    nz,
    u,
    side,
    steps,
    shift,
    base,
    moving: !!edge.escalator,
    top(i) {
      return base + clamp(i + 1 + shift / run, 0, steps) * rise + (edge.escalator ? 0.004 : 0.012);
    },
  };
}

// One soft contact patch, split into strips so no part of it spans a riser.
export function contactShadow(scene) {
  const material = new B.StandardMaterial('Visitor shadow', scene);
  material.disableLighting = true;
  material.emissiveColor = B.Color3.Black();
  material.backFaceCulling = false;
  const tex = new B.DynamicTexture('Soft shadow', { width: 128, height: 128 }, scene, false);
  const c = tex.getContext();
  // Bake a soft cast silhouette and darker contact area into one opacity
  // texture. No additional light pass or render target per eye.
  const g = c.createRadialGradient(40, 64, 0, 40, 64, 38);
  for (const [offset, a] of [
    [0, 0.76],
    [0.46, 0.51],
    [0.8, 0.14],
    [1, 0],
  ])
    g.addColorStop(offset, 'rgba(0,0,0,' + a + ')');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = 'rgba(0,0,0,.42)';
  c.filter = 'blur(3px)';
  c.beginPath();
  c.moveTo(32, 59);
  c.lineTo(66, 46);
  c.lineTo(94, 35);
  c.lineTo(98, 39);
  c.bezierCurveTo(120, 25, 123, 53, 102, 50);
  c.lineTo(98, 60);
  c.lineTo(73, 65);
  c.lineTo(44, 79);
  c.lineTo(41, 73);
  c.lineTo(65, 57);
  c.lineTo(34, 66);
  c.fill();
  tex.hasAlpha = true;
  tex.update();
  material.opacityTexture = tex;
  const strips = Array.from({ length: 6 }, () => {
    const m = B.MeshBuilder.CreateGround('Foot shadow', { width: 1, height: 1, updatable: true }, scene);
    m.material = material;
    m.isPickable = false;
    return m;
  });
  const uv = Float32Array.from(strips[0].getVerticesData('uv'));
  const original = uv.slice();
  return (centre, stairs, floor, scale) => {
    let used = 0;
    if (centre) {
      const nx = stairs?.nx ?? 0,
        nz = stairs?.nz ?? 1;
      const radius = 0.72 * scale;
      const strip = (a, b, h) => {
        if (b - a < 0.0001) return;
        const m = strips[used++],
          z = (a + b) / 2;
        const x = 0.27 * scale;
        m.position.set(centre.x + nx * z + nz * x, h + 0.005, centre.z + nz * z - nx * x);
        m.rotation.y = Math.atan2(nx, nz);
        m.scaling.set(1.44 * scale, 1, b - a);
        for (let i = 1; i < uv.length; i += 2) uv[i] = 0.5 + (a + original[i] * (b - a)) / (2 * radius);
        m.updateVerticesData('uv', uv);
        m.setEnabled(true);
      };
      if (stairs) {
        const { u, shift, top } = stairs;
        for (
          let i = Math.floor((u - shift - radius) / run);
          i <= Math.floor((u - shift + radius) / run);
          i++
        ) {
          const start = i * run + shift - u;
          strip(Math.max(-radius, start), Math.min(radius, start + run), top(i));
        }
      } else strip(-radius, radius, floor);
    }
    for (; used < strips.length; used++) strips[used].setEnabled(false);
  };
}

// A planted boot stays at the tread centre for one step. The other boot
// clears the lip before moving over it. Reversing travel reverses the gait.
export function stairTargets(stairs, gait, forward) {
  const { u, shift, top, moving } = stairs;
  const q = (u - shift) / run,
    i = Math.floor(q),
    t = q - i;
  const support = i % 2 === 0 ? -1 : 1;
  return [-1, 1].map((s) => {
    const swing = s !== support && !moving;
    const blend = swing ? gait : 0;
    const progress = B.Scalar.SmoothStep(0, 1, clamp((t - 0.18) / 0.64, 0, 1));
    const offset = (i + 0.5 - q + (2 * progress - 1) * blend) * run;
    const a = top(i - 1),
      b = top(i + 1);
    const lift = B.Scalar.SmoothStep(0, 1, clamp(t / 0.425, 0, 1));
    const settle = B.Scalar.SmoothStep(0, 1, clamp((t - 0.58) / 0.42, 0, 1));
    const y = a + (b - a) * lift + 0.105 * (lift - settle);
    return { y: top(i) + (y - top(i)) * blend, z: offset * forward - 0.05 };
  });
}
