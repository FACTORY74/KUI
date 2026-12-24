const endpoint = "http://127.0.0.1:11434/";
const model    = "lfm3-audio";

async function request(path, options) {
  let response;
  try {
    response = await fetch(endpoint + path, { method: "POST", ...options });
  } catch (error) {
    if (error.name !== "TypeError") throw error;
    throw new Error("Cannot reach Ollama. Start it on this computer and check port 11434.");
  }
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Error(error?.message || error || "Ollama returned HTTP " + response.status);
  }
  return response;
}

export async function isLoaded() {
  const response = await request("api/ps", { method: "GET" });
  const { models } = await response.json();
  return models.some(item => item.name === model || item.name === model + ":latest");
}

export async function setLoaded(load) {
  const response = await request("api/generate", {
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({ model, keep_alive: load ? -1 : 0, stream: false })
  });
  const result = await response.json();
  if (!result.done) throw new Error(result.error || "Ollama did not finish the request.");
}

export async function speak(input, voice, signal) {
  const response = await request("v1/audio/speech", {
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({ model, input, voice, response_format: "wav" }),
    signal
  });
  return response.blob();
}

export const sampleRate = 16000;

export async function transcribe(recording, signal) {
  // File uploads need decoding. The microphone already supplies PCM samples.
  const audio = recording instanceof Blob
    ? await new OfflineAudioContext(1, 1, sampleRate).decodeAudioData(await recording.arrayBuffer())
    : recording;
  const body = new FormData();
  body.append("model", model);
  body.append("file", toWave(audio), "recording.wav");
  const response = await request("v1/audio/transcriptions", { body, signal });
  const { text } = await response.json();
  if (!text?.trim()) throw new Error("No speech detected. Try recording again.");
  return text.trim();
}

function toWave(audio) {
  const rate    = audio.sampleRate;
  const bytes   = audio.length * 2;
  const buffer  = new ArrayBuffer(44 + bytes);
  const view    = new DataView(buffer);
  const tag     = (offset, text) => new Uint8Array(buffer, offset, 4).set(new TextEncoder().encode(text));

  tag(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, bytes, true);

  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
  for (let i = 0; i < audio.length; i++) {
    let sample = 0;
    for (const channel of channels) sample += channel[i];
    sample = Math.max(-1, Math.min(1, sample / channels.length));
    view.setInt16(44 + i * 2, sample * 32767, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}
