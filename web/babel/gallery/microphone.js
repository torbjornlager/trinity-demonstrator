// Average each input interval into mono 16 kHz PCM. A packet spans 40 ms.
class BabelMicrophone extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Int16Array(640);
    this.phase = this.index = this.sum = this.count = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const value of channel) {
      this.sum += value;
      this.count++;
      this.phase += 16000;
      if (this.phase >= sampleRate) {
        this.phase -= sampleRate;
        this.samples[this.index++] = Math.round(32767 * Math.max(-1, Math.min(1, this.sum / this.count)));
        this.sum = this.count = 0;
        if (this.index === 640) {
          this.port.postMessage(this.samples.buffer, [this.samples.buffer]);
          this.samples = new Int16Array(640);
          this.index = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('babel-microphone', BabelMicrophone);
