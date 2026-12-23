// Adapted from Prototype B's heel, toe and room reflections.
export function footsteps() {
  let audio,
    noise,
    roomTail,
    left = false,
    stride = 0;
  function enable() {
    if (!window.AudioContext) return;
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    if (noise) return;
    noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.32), audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  for (const name of ['pointerdown', 'keydown', 'click']) window.addEventListener(name, enable, true);
  const step = (distance, carpet) => {
    if (!noise || audio.state !== 'running') return;
    stride += distance;
    if (stride < 0.81) return;
    stride -= 0.81;
    left = !left;
    const pitch = (left ? 0.975 : 1.025) * (0.96 + Math.random() * 0.08);
    const pan = audio.createStereoPanner();
    pan.pan.value = left ? -0.16 : 0.16;
    pan.connect(audio.destination);
    // Shared short, diffuse reflections. Keep the heel close and the tail quiet.
    if (!roomTail) {
      roomTail = audio.createConvolver();
      const impulse = audio.createBuffer(2, Math.floor(audio.sampleRate * 0.41), audio.sampleRate);
      for (let channel = 0; channel < 2; channel++) {
        const data = impulse.getChannelData(channel);
        for (let i = Math.floor(audio.sampleRate * 0.024); i < data.length; i++)
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audio.sampleRate * 0.076));
      }
      roomTail.buffer = impulse;
      const wet = audio.createGain();
      wet.gain.value = 0.29;
      roomTail.connect(wet);
      wet.connect(audio.destination);
    }
    pan.connect(roomTail);
    // A soft heel strike excites several resonances of the floor. A quieter
    // rolling toe and a brief textured scrape follow at slightly varying times.
    const strength = (carpet ? 0.68 : 1) * (0.86 + 0.24 * Math.random());
    const toe = 0.066 + 0.035 * Math.random();
    function layer(delay, frequency, q, gain, attack, decay) {
      const src = audio.createBufferSource(),
        filter = audio.createBiquadFilter(),
        amp = audio.createGain();
      const t = audio.currentTime + delay;
      src.buffer = noise;
      filter.type = 'bandpass';
      filter.frequency.value = frequency * pitch;
      filter.Q.value = q;
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(strength * gain, t + attack);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      src.connect(filter);
      filter.connect(amp);
      amp.connect(pan);
      src.start(t, Math.random() * 0.06);
      src.stop(t + decay);
    }
    layer(0, 93, 1.3, 1.7, 0.009, 0.21);
    layer(0.002, 185, 1.7, 1.15, 0.006, 0.155);
    layer(0.005, !carpet ? 660 : 390, 0.85, 0.37, 0.005, 0.11);
    layer(toe, 152, 1.1, 0.85, 0.013, 0.16);
    layer(toe + 0.012, carpet ? 920 : 1650, 0.7, carpet ? 0.11 : 0.16, 0.025, 0.18);
    if (!carpet) {
      layer(0, !carpet ? 1200 : 830, 3, 0.31, 0.005, 0.085);
      layer(0.034, 310, 4, 0.34, 0.016, 0.205);
    }
  };

  step.chime = (departing) => {
    if (!audio || audio.state !== 'running') return;
    const t = audio.currentTime;
    for (const [hz, level] of departing
      ? [
          [82, 0.035],
          [123, 0.014],
        ]
      : [
          [659, 0.04],
          [987, 0.018],
          [1320, 0.008],
        ]) {
      const osc = audio.createOscillator(),
        gain = audio.createGain();
      osc.frequency.setValueAtTime(hz, t);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(level, t + (departing ? 0.23 : 0.012));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(t);
      osc.stop(t + 1.5);
    }
  };
  let sleeper = -1,
    lastPulse = 0;
  step.rail = ({ z, speed }) => {
    if (!noise || audio.state !== 'running' || speed < 0.025) return;
    const now = audio.currentTime,
      joint = Math.floor(z / 3);
    function burst(t, f, g, d) {
      const src = audio.createBufferSource(),
        filter = audio.createBiquadFilter(),
        gain = audio.createGain();
      src.buffer = noise;
      filter.frequency.value = f;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(g, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + d);
      src.connect(filter).connect(gain).connect(audio.destination);
      src.start(t);
      src.stop(t + d);
    }
    if (now - lastPulse > 0.075) {
      lastPulse = now;
      burst(now, 140 + speed * 160, 0.28 * speed, 0.3);
    }
    if (joint !== sleeper) {
      sleeper = joint;
      burst(now, 810, 0.17 * speed, 0.1);
      burst(now + 0.087, 550, 0.14 * speed, 0.14);
    }
  };
  return step;
}
