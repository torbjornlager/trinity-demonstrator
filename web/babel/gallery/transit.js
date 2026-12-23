import { positionSound } from './door.js';

// An original eight-bar electric-piano loop. Wrap the release of the final
// notes onto the first beat so the reverberation survives the loop point.
function lounge(a) {
  const rate = 22050,
    beat = 0.75;
  const buffer = a.createBuffer(1, rate * 32 * beat, rate),
    out = buffer.getChannelData(0);
  function key(at, n, level) {
    const freq = 440 * 2 ** ((n - 69) / 12),
      w = (2 * Math.PI * freq) / rate;
    for (let i = 0; i < rate * 3; i++) {
      const t = i / rate,
        phase = w * i;
      const bell = Math.sin(phase + 0.54 * Math.exp(-5 * t) * Math.sin(phase * 2.002));
      out[(Math.round(at * beat * rate) + i) % out.length] +=
        level * (1 - Math.exp(-65 * t)) * Math.exp(-2.1 * t) * (bell + 0.24 * Math.sin(phase * 1.004));
    }
  }
  const chords = [
    [41, 57, 60, 64, 67],
    [40, 55, 59, 62, 67],
    [38, 53, 57, 60, 64],
    [43, 53, 57, 59, 62],
    [36, 52, 55, 59, 62],
    [45, 55, 59, 60, 64],
    [38, 53, 57, 60, 64],
    [43, 53, 57, 59, 62],
  ];
  const melody = [
    [72, 76, 74],
    [71, 67],
    [69, 72, 76],
    [74, 71],
    [67, 71, 74],
    [72, 69],
    [64, 67, 69],
    [71, 62],
  ];
  chords.forEach(([bass, ...notes], bar) => {
    key(bar * 4, bass, 0.036);
    notes.forEach((n, j) => key(bar * 4 + 0.3 + j * 0.047, n, 0.016));
    melody[bar].forEach((n, j) => key(bar * 4 + [0.82, 2.4, 3.05][j], n, 0.025));
  });
  return buffer;
}
function rollers(a) {
  const rate = 24000,
    b = a.createBuffer(1, rate * 4, rate),
    out = b.getChannelData(0);
  let hiss = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      phase = 2 * Math.PI * t,
      noise = Math.random() * 2 - 1;
    hiss = hiss * 0.92 + noise * 0.08;
    const pulse = t % 0.5;
    const clack = Math.exp(-pulse * 46) + (pulse > 0.078 ? 0.52 * Math.exp(-(pulse - 0.078) * 65) : 0);
    out[i] =
      0.041 * Math.sin(phase * 60) +
      0.02 * Math.sin(phase * 120) +
      0.009 * Math.sin(phase * 363) +
      0.18 * hiss +
      clack * (0.085 * noise + 0.065 * Math.sin(phase * 213));
  }
  return b;
}
export function ambience(scene) {
  const buffers = new Map(),
    relative = new BABYLON.Vector3();
  let active;
  return (a, kind, point) => {
    if (!a) kind = null;
    if (active && active.kind !== kind) {
      const { src, gain, pan } = active;
      gain.gain.setTargetAtTime(0, a?.currentTime ?? src.context.currentTime, 0.065);
      src.onended = () => {
        src.disconnect();
        gain.disconnect();
        pan.disconnect();
      };
      src.stop(src.context.currentTime + 0.38);
      active = null;
    }
    if (!kind) return;
    if (!active) {
      if (!buffers.has(kind)) buffers.set(kind, kind === 'music' ? lounge(a) : rollers(a));
      const src = a.createBufferSource(),
        gain = a.createGain(),
        pan = a.createPanner();
      src.buffer = buffers.get(kind);
      src.loop = true;
      pan.panningModel = 'HRTF';
      pan.refDistance = kind === 'music' ? 2 : 1.35;
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(kind === 'music' ? 0.64 : 0.84, a.currentTime, 0.22);
      src.connect(gain);
      gain.connect(pan);
      pan.connect(a.destination);
      src.start();
      active = { kind, src, gain, pan };
    }
    positionSound(scene, active.pan, point, relative);
  };
}
