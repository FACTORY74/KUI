// The browser mixes the input to mono at the AudioContext sample rate.
class Microphone extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0][0];
    if (channel) this.port.postMessage(channel);
    return true;
  }
}

registerProcessor("speech-microphone", Microphone);
