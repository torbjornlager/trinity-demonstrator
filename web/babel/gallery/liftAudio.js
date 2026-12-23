import { positionSound } from './door.js';

// Separate the carriage drive underfoot, the track above the doors,
// and the bell and switches on the instrument panel.
export function liftAudio(scene, root, getAudio) {
  const B = BABYLON,
    channels = new Map();
  const world = new B.Vector3(),
    relative = new B.Vector3();
  function update() {
    for (const [p, point] of channels) {
      B.Vector3.TransformCoordinatesToRef(point, root.computeWorldMatrix(), world);
      positionSound(scene, p, world, relative);
    }
  }
  function stop() {
    for (const p of channels.keys()) p.disconnect();
    channels.clear();
  }
  function play(type, seconds = 0) {
    const a = getAudio();
    if (!a) return;
    const out = a.createPanner();
    out.panningModel = 'HRTF';
    out.refDistance = 2;
    out.rolloffFactor = 0.45;
    channels.set(
      out,
      type === 'motor'
        ? new B.Vector3(0, -0.3, 1.8)
        : type === 'doors'
          ? new B.Vector3(0, 2.4, 0.15)
          : new B.Vector3(0.86, 1.8, 3.35),
    );
    update();
    out.connect(a.destination);
    const start = a.currentTime + 0.01;
    let playing = 0;
    function envelope(source, t, d, v, rise = 0.01, fall = d * 0.55) {
      const gain = a.createGain(),
        at = start + t;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(v, at + rise);
      gain.gain.linearRampToValueAtTime(v * 0.86, at + d - fall);
      gain.gain.exponentialRampToValueAtTime(0.00001, at + d);
      source.connect(gain);
      gain.connect(out);
      playing++;
      source.onended = () => {
        if (!--playing) {
          out.disconnect();
          channels.delete(out);
        }
      };
      source.start(at);
      source.stop(at + d);
    }
    function tone(hz, t, d, v, drive = false) {
      const o = a.createOscillator(),
        at = start + t;
      o.frequency.setValueAtTime(hz * (drive ? 0.58 : 1), at);
      if (drive) {
        const ramp = Math.min(0.48, d * 0.32);
        o.frequency.linearRampToValueAtTime(hz, at + ramp);
        o.frequency.setValueAtTime(hz, at + d - ramp);
        o.frequency.linearRampToValueAtTime(hz * 0.52, at + d);
        envelope(o, t, d, v, ramp, ramp);
      } else envelope(o, t, d, v, 0.004, d * 0.96);
    }
    function noise(t, d, v, hz) {
      const src = a.createBufferSource(),
        b = a.createBuffer(1, Math.ceil(a.sampleRate * d), a.sampleRate);
      const samples = b.getChannelData(0);
      let value = 0;
      const k = 1 - Math.exp((-2 * Math.PI * hz) / a.sampleRate);
      for (let i = 0; i < samples.length; i++) {
        value += k * (Math.random() * 2 - 1 - value);
        samples[i] = value;
      }
      src.buffer = b;
      envelope(src, t, d, v, Math.min(0.09, d * 0.12), d * 0.32);
    }
    if (type === 'motor') {
      tone(61, 0, seconds, 0.079, true);
      tone(122, 0, seconds, 0.029, true);
      tone(244, 0, seconds, 0.009, true);
      noise(0, seconds, 0.19, 210);
      for (let i = 1; i < seconds; i++) {
        noise(i, 0.075, 0.09, 1050);
        tone(194, i, 0.14, 0.026);
      }
    } else if (type === 'doors') {
      noise(0, 0.92, 0.105, 830);
      tone(158, 0, 0.92, 0.023, true);
      noise(0.87, 0.13, 0.23, 480);
      tone(82, 0.88, 0.17, 0.084);
    } else if (type === 'bell') {
      for (const [f, t] of [
        [880, 0],
        [659, 0.28],
      ]) {
        tone(f, t, 1.35, 0.067);
        tone(f * 2.013, t, 0.79, 0.023);
        tone(f * 3.86, t, 0.25, 0.012);
      }
    } else {
      noise(0, 0.06, 0.19, 2700);
      tone(353, 0, 0.12, 0.038);
    }
  }
  return { play, update, stop };
}
