import { positionSound } from './door.js';

// Mono effects. See dog-audio.txt for credits.
export function dogVoice(scene, getAudio) {
  const B = BABYLON,
    muzzle = new B.Vector3(0, 1.448, -0.477),
    world = new B.Vector3(),
    relative = new B.Vector3();
  const clips = new Map();
  let active,
    sniffHead,
    lastPet = -Infinity,
    lastBark = -Infinity,
    variant = 0,
    token = 0;
  function clip(name, audio) {
    if (!clips.has(name)) {
      const buffer = fetch(new URL(name + '.wav', import.meta.url))
        .then((r) => {
          if (!r.ok) throw Error(r.statusText);
          return r.arrayBuffer();
        })
        .then((bytes) => audio.decodeAudioData(bytes))
        .catch((e) => {
          clips.delete(name);
          console.warn('Dog sound unavailable', e);
          return null;
        });
      clips.set(name, buffer);
    }
    return clips.get(name);
  }
  function load() {
    const audio = getAudio();
    if (audio) for (const name of ['woof', 'pant', 'pant2', 'sniff']) clip(name, audio);
  }
  function stop() {
    sniffHead = null;
    token++;
    if (!active) return;
    const { gain, source } = active;
    active = null;
    const t = source.context.currentTime;
    gain.gain.setTargetAtTime(0, t, 0.01);
    source.stop(t + 0.05);
  }
  function position() {
    if (!active) return;
    const { head, panner } = active;
    if (head.isDisposed() || !head.isEnabled() || !head.isVisible) {
      stop();
      return;
    }
    B.Vector3.TransformCoordinatesToRef(muzzle, head.computeWorldMatrix(), world);
    positionSound(scene, panner, world, relative);
  }
  async function play(head, name, bark) {
    const audio = getAudio();
    if (!audio) return;
    stop();
    const sniff = name === 'sniff';
    if (sniff) sniffHead = head;
    const id = token,
      started = performance.now();
    const buffer = await clip(name, audio);
    if (
      !buffer ||
      token !== id ||
      head.isDisposed() ||
      !head.isEnabled() ||
      !head.isVisible ||
      (!sniff && performance.now() - started > 900)
    )
      return;
    const source = audio.createBufferSource(),
      gain = audio.createGain(),
      panner = audio.createPanner();
    source.buffer = buffer;
    source.loop = sniff;
    source.playbackRate.value = 0.965 + Math.random() * 0.07;
    gain.gain.value = sniff ? 0.31 : bark ? 0.57 : 0.36;
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = sniff ? 1.4 : 2;
    panner.rolloffFactor = sniff ? 0.55 : 0.37;
    source.connect(gain);
    gain.connect(panner);
    panner.connect(audio.destination);
    source.onended = () => {
      if (active?.source === source) active = null;
      source.disconnect();
      gain.disconnect();
      panner.disconnect();
    };
    active = { head, source, gain, panner };
    position();
    source.start();
  }
  function greet(pet) {
    if (!pet || !getAudio() || performance.now() - lastBark < 4000) return;
    lastBark = performance.now();
    play(pet.head, 'woof', true);
  }
  function happy(pet, clip) {
    if (!pet || !getAudio()) return;
    // The actor chooses a shared clip and controls its cooldown. Solo
    // strokes still use the local alternation and cooldown.
    if (clip === undefined) {
      if (performance.now() - lastPet < 2300) return;
      clip = 1 + (variant++ % 2);
    }
    lastPet = performance.now();
    play(pet.head, clip === 2 ? 'pant2' : 'pant', false);
  }
  function sniffing(pet) {
    return pet?.sniffing && pet.head.isEnabled() && pet.head.isVisible ? pet.head : null;
  }
  function update(here, adjacent) {
    const head = getAudio() && (sniffing(here) || sniffing(adjacent));
    if (sniffHead && sniffHead !== head) stop();
    if (head && !sniffHead && !active) play(head, 'sniff', false);
    position();
  }
  return { load, stop, greet, happy, update };
}
