// Short latch impacts followed by irregular friction exciting wooden resonances.
function doorSound(audio, kind) {
  const close = kind === 'close',
    impact = kind === 'latch';
  const hz = audio.sampleRate;
  const buffer = audio.createBuffer(1, Math.ceil(hz * (impact ? 0.4 : close ? 2.5 : 1.7)), hz);
  const out = buffer.getChannelData(0);
  let phase = 0,
    rough = 0;
  const modes = [153, 288, 483, 914].map((f) => ({
    a: 1.98 * Math.cos((2 * Math.PI * f) / hz),
    b: 0.9801,
    x: 0,
    y: 0,
  }));
  for (let i = 0; i < out.length; i++) {
    const t = i / hz;
    const random = Math.random() * 2 - 1;
    rough = 0.97 * rough + 0.03 * random;
    const u = Math.max(0, Math.min(1, (t - 0.14) / 1.46));
    const pressure = impact ? 0 : Math.sin(Math.PI * (close ? t / 2.5 : u));
    phase += (42 + 55 * pressure + 7 * Math.sin(t * 21) + rough * 45) / hz;
    const slip = phase >= 1;
    if (slip) phase--;
    const latch = close
      ? 0
      : impact
        ? 0.78 * Math.exp(-32 * t) + (t > 0.052 ? 0.6 * Math.exp(-75 * (t - 0.052)) : 0)
        : Math.exp(-90 * t) + (t > 0.084 ? 0.83 * Math.exp(-52 * (t - 0.084)) : 0);
    const drive = latch * random * 0.26 + pressure * ((slip ? 0.23 + rough : 0) + random * 0.018);
    let sample = 0;
    for (const mode of modes) {
      const x = drive + mode.a * mode.x - mode.b * mode.y;
      mode.y = mode.x;
      mode.x = x;
      sample += x;
    }
    const thud = impact
      ? 0.22 * Math.exp(-25 * t) * (Math.sin(2 * Math.PI * 96 * t) + 0.47 * Math.sin(2 * Math.PI * 151 * t))
      : 0;
    out[i] = thud + 0.18 * Math.tanh(sample * 0.023) + latch * random * 0.053;
  }
  return buffer;
}

export function swing(scene, hall, slot, signal, onReveal) {
  const start = performance.now();
  return new Promise((resolve) => {
    let progress = 0,
      last = start;
    const observer = scene.onBeforeRenderObservable.add(() => {
      const now = performance.now();

      progress = Math.min(1, progress + Math.max(0, now - Math.max(last, start + 100)) / 1580);
      last = now;
      hall.swing(slot, progress * progress * (3 - 2 * progress));
      if (progress >= 0.47 && onReveal) {
        onReveal();
        onReveal = null;
      }
      if (progress >= 1) {
        scene.onBeforeRenderObservable.remove(observer);
        resolve();
      }
    });
    signal.addEventListener(
      'abort',
      () => {
        scene.onBeforeRenderObservable.remove(observer);
        resolve();
      },
      { once: true },
    );
  });
}

// Keep Web Audio's listener at its default origin. Moving the source into
// head space each frame also accounts for room rebasing and XR snap turns.
export function positionSound(scene, panner, world, relative) {
  const B = BABYLON;
  B.Vector3.TransformCoordinatesToRef(world, scene.activeCamera.getViewMatrix(), relative);
  // Babylon faces +Z. Web Audio faces -Z.
  if (panner.positionX) {
    panner.positionX.value = relative.x;
    panner.positionY.value = relative.y;
    panner.positionZ.value = -relative.z;
  } else panner.setPosition(relative.x, relative.y, -relative.z);
}

export function spatialDoors(scene, getAudio) {
  const B = BABYLON,
    buffers = new Map();
  const local = new B.Vector3(),
    world = new B.Vector3(),
    relative = new B.Vector3();
  let active;
  function update() {
    if (!active) return;
    const { hinge, panner, kind } = active;
    if (!hinge.isDisposed()) {
      local.set(kind === 'latch' ? 2.15 : 0.05, kind === 'latch' ? 1.24 : 1.45, 0);
      B.Vector3.TransformCoordinatesToRef(local, hinge.computeWorldMatrix(), world);
    }
    positionSound(scene, panner, world, relative);
  }
  function stop() {
    if (!active) return;
    const { source, gain } = active;
    active = null;
    const now = source.context.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.008);
    source.stop(now + 0.04);
  }
  function play(kind, hinge, offset = 0) {
    stop();
    const audio = getAudio();
    if (!audio || !hinge) return;
    if (!buffers.has(kind)) buffers.set(kind, doorSound(audio, kind));
    const source = audio.createBufferSource(),
      gain = audio.createGain(),
      panner = audio.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 3;
    panner.rolloffFactor = 0.42;
    source.buffer = buffers.get(kind);
    source.connect(gain);
    gain.connect(panner);
    panner.connect(audio.destination);
    source.onended = () => {
      if (active?.source === source) active = null;
      source.disconnect();
      gain.disconnect();
      panner.disconnect();
    };
    active = { kind, source, gain, panner, hinge };
    update();
    source.start(0, offset);
  }
  // Start the impact separately so a reversal never makes a latch sound.
  function motion(d, previous) {
    if (d.progress === 0) play('latch', d.owner.hinge(d.leaf));
    else if (d.progress < previous) {
      if (active?.kind !== 'close') play('close', d.owner.hinge(d.leaf), 2.5 * (1 - previous));
    } else if (active?.kind === 'close') stop();
  }
  return {
    play,
    stop,
    motion,
    update,
    pause: () => {
      if (active?.kind === 'close') stop();
    },
  };
}
