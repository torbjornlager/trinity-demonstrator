// Prefer an installed English voice. The same-origin audio fallback works in XR
// browsers that expose no voices or silently fail to begin an utterance.
export function narrator(getAudio) {
  const presets = [
    ['auto', 'Automatic'],
    ['us', 'American English'],
    ['rose', 'Rose · American English'],
    ['uk', 'British English'],
    ['ivy', 'Ivy · British English'],
    ['scotland', 'Scottish English'],
  ].map(([key, label]) => ({ key, label }));
  const storageKey = 'babel.voice';
  let preference = 'auto';
  try {
    preference = localStorage.getItem(storageKey) || 'auto';
  } catch {}
  function choices() {
    let local = [];
    try {
      local =
        window.speechSynthesis?.getVoices().filter((v) => v.localService && /^en($|[-_])/i.test(v.lang)) ||
        [];
    } catch {}
    return presets.concat(
      local.map((v) => ({ key: 'device:' + v.voiceURI, label: v.name + ' · ' + v.lang, voice: v })),
    );
  }
  function selected(list) {
    return list.find((item) => item.key === preference) || list[0];
  }
  function choose(key) {
    preference = key;
    try {
      localStorage.setItem(storageKey, key);
    } catch {}
  }
  let token = 0,
    timer,
    source,
    utterance;
  function stop() {
    clearTimeout(timer);
    token++;
    source?.stop();
    source = null;
    if (utterance) {
      window.speechSynthesis?.cancel();
      utterance = null;
    }
  }
  function speak(room) {
    stop();
    const audio = getAudio();
    if (!audio || !room) return;
    const id = token;
    const list = choices(),
      choice = selected(list);
    const server = choice.voice || choice.key === 'auto' ? 'us' : choice.key;
    let started = false;
    async function fallback() {
      if (started || id !== token) return;
      started = true;
      if (utterance) {
        window.speechSynthesis?.cancel();
        utterance = null;
      }
      try {
        const r = await fetch('/babel/api/voice/' + room.synset_id + '?voice=' + server);
        if (!r.ok) throw Error('Voice unavailable');
        const buffer = await audio.decodeAudioData(await r.arrayBuffer());
        if (id !== token) return;
        source = audio.createBufferSource();
        source.buffer = buffer;
        const volume = audio.createGain();
        volume.gain.value = 0.72;
        source.connect(volume);
        volume.connect(audio.destination);
        source.start();
      } catch (e) {
        console.warn('Pronunciation unavailable', e);
      }
    }
    try {
      const synth = window.speechSynthesis;
      const voice = choice.key === 'auto' ? list.find((v) => v.voice)?.voice : choice.voice;
      if (!voice) return fallback();
      const u = new SpeechSynthesisUtterance(room.lemmas[0].replaceAll('_', ' '));
      utterance = u;
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = 0.92;
      u.onstart = () => {
        started = true;
      };
      u.onerror = fallback;
      synth.speak(u);
      setTimeout(fallback, 1300);
    } catch {
      fallback();
    }
  }
  function announce(room) {
    stop();
    if (getAudio()) timer = setTimeout(() => speak(room), 1000);
  }
  return { speak, stop, announce, choices, selected, choose };
}
