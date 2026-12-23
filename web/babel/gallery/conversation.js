import { positionSound } from './door.js';

// Gate low background noise and compress the speech range into a jaw opening.
function voiceLevel(samples, scale = 1) {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  const rms = Math.sqrt(sum / samples.length) * scale;
  return Math.min(1, Math.sqrt(Math.max(0, rms - 0.009) * 7));
}

export function conversation(scene, bar, getAudio, startAudio, send) {
  const button = document.createElement('button');
  bar.style.flexWrap = 'wrap';
  button.style.cssText = bar.lastElementChild.style.cssText;
  button.id = 'microphone';
  bar.append(button);
  let stream,
    input,
    processor,
    loading = false,
    generation = 0,
    moduleReady;
  const speakers = new Map();
  let localLevel = 0,
    localUntil = 0;
  const relative = new BABYLON.Vector3();
  function label(msg) {
    button.textContent = msg;
    button.style.background = stream ? '#913b30' : '';
    button.setAttribute('aria-pressed', String(!!stream));
    button.title = stream
      ? 'Stop sharing your microphone'
      : 'Share your voice with nearby players in this group';
  }
  function stop() {
    generation++;
    localLevel = 0;
    loading = false;
    if (processor) {
      processor.port.onmessage = null;
      processor.disconnect();
    }
    input?.disconnect();
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = input = processor = null;
    label('Enable mic');
  }
  async function toggle() {
    if (stream || loading) {
      stop();
      return;
    }
    const audio = startAudio();
    if (!audio) {
      label('Turn sound on');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !audio.audioWorklet) {
      label('Mic unavailable');
      return;
    }
    const token = ++generation;
    loading = true;
    label('Cancel mic');
    let capture;
    try {
      capture = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      if (token !== generation) return;
      moduleReady ??= audio.audioWorklet.addModule(new URL('./microphone.js', import.meta.url));
      await moduleReady;
      if (token !== generation) return;
      stream = capture;
      input = audio.createMediaStreamSource(stream);
      processor = new AudioWorkletNode(audio, 'babel-microphone', {
        numberOfOutputs: 0,
        channelCount: 1,
        channelCountMode: 'explicit',
      });
      processor.port.onmessage = ({ data }) => {
        if (token === generation && audio.state === 'running' && getAudio()) {
          localLevel = voiceLevel(new Int16Array(data), 1 / 32768);
          localUntil = audio.currentTime + 0.085;
          send(data);
        }
      };
      input.connect(processor);
      stream.getAudioTracks()[0].onended = () => {
        if (token === generation) stop();
      };
      loading = false;
      label('Mute mic');
    } catch (error) {
      if (token === generation) {
        console.warn('Voice chat', error.name, error.message);
        stop();
        moduleReady = null;
        label(error.name === 'NotAllowedError' ? 'Mic blocked · Retry' : 'Mic error · Retry');
      }
    } finally {
      if (stream !== capture) capture?.getTracks().forEach((t) => t.stop());
    }
  }
  function remove(id) {
    const s = speakers.get(id);
    if (!s) return;
    for (const node of s.playing) node.stop();
    s.pan.disconnect();
    speakers.delete(id);
  }
  function clear() {
    for (const id of speakers.keys()) remove(id);
  }
  function position(id, world) {
    const audio = getAudio();
    if (!world || !audio || audio.state !== 'running') {
      remove(id);
      return;
    }
    let s = speakers.get(id);
    if (!s) {
      const pan = audio.createPanner();
      pan.panningModel = 'HRTF';
      pan.distanceModel = 'inverse';
      pan.refDistance = 1.6;
      pan.rolloffFactor = 0.88;
      pan.connect(audio.destination);
      s = { pan, next: 0, playing: new Set(), levels: [] };
      speakers.set(id, s);
    }
    positionSound(scene, s.pan, world, relative);
  }
  function receive(packet) {
    const audio = getAudio();
    if (!audio || audio.state !== 'running' || packet.byteLength !== 1281) return;
    const s = speakers.get(new Uint8Array(packet)[0]);
    if (!s) return;
    const now = audio.currentTime;
    if (s.next > now + 0.35) return;
    const samples = new DataView(packet, 1);
    const clip = audio.createBuffer(1, 640, 16000);
    const data = clip.getChannelData(0);
    for (let i = 0; i < 640; i++) data[i] = samples.getInt16(i * 2, true) / 32768;
    const source = audio.createBufferSource();
    source.buffer = clip;
    source.connect(s.pan);
    source.onended = () => {
      s.playing.delete(source);
      source.disconnect();
    };
    s.playing.add(source);
    // Absorb bursts arriving on the position channel, bounding delay.
    if (s.next < now + 0.005) s.next = now + 0.115;
    s.levels.push({ start: s.next, level: voiceLevel(data) });
    source.start(s.next);
    s.next += clip.duration;
  }
  label('Enable mic');
  button.onclick = toggle;
  return {
    toggle,
    stop,
    clear,
    receive,
    position,
    remove,
    level(id) {
      const audio = getAudio();
      if (audio?.state !== 'running') return 0;
      const now = audio.currentTime;
      if (id === undefined) return stream && now < localUntil ? localLevel : 0;
      const levels = speakers.get(id)?.levels;
      if (!levels) return 0;
      while (levels.length && levels[0].start + 0.04 <= now) levels.shift();
      return levels[0]?.start <= now ? levels[0].level : 0;
    },
    get label() {
      return button.textContent;
    },
    get mode() {
      return getAudio()?.state === 'running' ? (stream ? 2 : 1) : 0;
    },
  };
}
