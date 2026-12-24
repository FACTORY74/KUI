import { isLoaded, sampleRate, setLoaded, speak, transcribe } from "./audio.js";

export const stylesheet = "/examples/speech/speech-ui.css";
export const controls   = {
  speechEditor: {
    properties: ["label"],
    render:     renderSpeech,
    validate(node, path, { errors }) {
      if (typeof node.label !== "string" || !node.label.trim()) errors.push(path + ".label must be text.");
    }
  }
};

function renderSpeech(node, { registerCleanup }) {
  const root = document.createElement("section");
  root.className = "speech-editor";
  root.innerHTML = `
    <header>
      <h2></h2>
      <div class="speech-actions">
        <span>lfm3-audio</span>
        <output aria-live="polite">Checking Ollama…</output>
        <button class="kui-button" name="load">Load model</button>
        <button class="kui-button" name="unload">Unload model</button>
      </div>
    </header>
    <div class="speech-columns">
      <section>
        <h3>Speech to text</h3>
        <label class="kui-field">Transcript
          <textarea class="kui-input" rows="7" placeholder="Listen or open a WAV file to transcribe speech."></textarea>
        </label>
        <div class="speech-actions">
          <button class="kui-button kui-button--accent" name="listen">Listen</button>
          <button class="kui-button kui-button--info" name="live">ListenLive</button>
          <button class="kui-button" name="open">Open WAV</button>
          <input type="file" accept=".wav,audio/wav" hidden>
          <button class="kui-button" name="copy">Use for speech</button>
        </div>
        <output aria-live="polite">Listen transcribes on stop. ListenLive updates as you speak. Both record up to 60 seconds.</output>
      </section>
      <section>
        <h3>Text to speech</h3>
        <label class="kui-field">Text to read aloud
          <textarea class="kui-input" rows="7" maxlength="4096" placeholder="Type or paste text here."></textarea>
        </label>
        <div class="speech-actions">
          <button class="kui-button kui-button--accent" name="submit">Submit &amp; play</button>
          <select class="kui-input" aria-label="Voice">
            <option value="female-british-english">British English · Female</option>
            <option value="male-british-english">British English · Male</option>
            <option value="female-american-english">US English · Female</option>
            <option value="male-american-english">US English · Male</option>
            <option value="default">Model default</option>
          </select>
        </div>
        <output aria-live="polite">Choose a voice and submit your text.</output>
        <audio controls hidden aria-label="Generated speech"></audio>
      </section>
    </div>`;
  root.querySelector("h2").textContent = node.label;
  const [transcript, input]                = root.querySelectorAll("textarea");
  const [model, stt, tts]                  = root.querySelectorAll("output");
  const [load, unload]                     = root.querySelectorAll("header button");
  const [listen, live, open, copy, submit] = root.querySelectorAll(".speech-columns button");
  const file   = root.querySelector("input");
  const voice  = root.querySelector("select");
  const player = root.querySelector("audio");
  let job;
  let finishRecording;
  let liveMode = false;

  function refresh() {
    load.disabled       = Boolean(job);
    unload.disabled     = Boolean(job);
    listen.disabled     = Boolean(job && (!finishRecording || liveMode));
    listen.textContent  = finishRecording && !liveMode ? "Stop & transcribe" : "Listen";
    live.disabled       = Boolean(job && (!finishRecording || !liveMode));
    live.textContent    = finishRecording && liveMode ? "Stop live" : "ListenLive";
    open.disabled       = Boolean(job);
    copy.disabled       = Boolean(job) || !transcript.value.trim();
    submit.disabled     = Boolean(job) || !input.value.trim();
    transcript.readOnly = job?.output === stt;
    voice.disabled      = input.readOnly = job?.output === tts;
  }

  function status(output, message, error = false) {
    output.classList.toggle("error", error);
    output.textContent = message;
  }

  function leave() {
    player.pause();
    if (job && !job.controller.signal.aborted) {
      job.controller.abort();
      finishRecording?.();
    }
  }

  async function run(output, task) {
    if (job) return;
    const controller = new AbortController();
    job = { output, controller };
    player.pause();
    refresh();
    try {
      await task(controller.signal);
    } catch (error) {
      status(output, controller.signal.aborted ? "Cancelled." : error.message, true);
    } finally {
      job = null;
      refresh();
    }
  }

  async function record(signal) {
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
      throw new Error("Open KUI on localhost in Edge or Chrome to record audio.");
    }
    status(stt, "Preparing microphone…");
    const context = new AudioContext({ sampleRate });
    const preview = new AbortController();
    let stream;
    let timer;
    try {
      await context.resume();
      await context.audioWorklet.addModule(new URL("./microphone.js", import.meta.url));
      if (liveMode) await changeModel(true);
      signal.throwIfAborted();
      status(stt, "Waiting for microphone permission…");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      signal.throwIfAborted();
      const capture = new AudioWorkletNode(context, "speech-microphone", {
        channelCount: 1, channelCountMode: "explicit", numberOfOutputs: 0
      });
      const samples = new Float32Array(60 * sampleRate);
      let length    = 0;
      let lastDraft = 0;
      let pending   = false;
      let hasSignal = false;
      let newSignal = false;

      function snapshot() {
        const audio = context.createBuffer(1, length, sampleRate);
        audio.copyToChannel(samples.subarray(0, length), 0);
        return audio;
      }

      // Replace the draft with the latest complete phrase. Skip intermediate
      // snapshots while Ollama is busy so slow requests never build a queue.
      async function updateDraft() {
        pending   = true;
        lastDraft = length;
        newSignal = false;
        try {
          const text = await transcribe(snapshot(), preview.signal);
          if (preview.signal.aborted || signal.aborted) return;
          showTranscript(text);
          status(stt, "Listening… Text may change until you stop.");
        } catch (error) {
          if (!preview.signal.aborted && !signal.aborted) {
            status(stt, "Still listening… " + error.message);
          }
        } finally {
          pending = false;
        }
      }

      capture.port.onmessage = ({ data }) => {
        if (preview.signal.aborted || signal.aborted) return;
        const chunk = data.subarray(0, samples.length - length);
        samples.set(chunk, length);
        length += chunk.length;
        if (chunk.some(value => Math.abs(value) > 0.0001)) hasSignal = newSignal = true;
        if (length === samples.length) return finishRecording();
        if (liveMode && newSignal && !pending && length - lastDraft >= 1.5 * sampleRate) {
          void updateDraft();
        }
      };
      context.createMediaStreamSource(stream).connect(capture);
      await new Promise((resolve, reject) => {
        finishRecording = resolve;
        capture.onprocessorerror = () => reject(new Error("Microphone capture failed. Try again."));
        stream.getAudioTracks()[0].onended = resolve;
        timer = setTimeout(resolve, 60000);
        refresh();
        status(stt, "Listening… Stop when you finish speaking.");
      });
      signal.throwIfAborted();
      if (length < sampleRate / 4) throw new Error("Recording too short. Speak for at least a second.");
      if (!hasSignal) {
        throw new Error("No microphone signal. Check your input device and mute switch.");
      }
      return snapshot();
    } finally {
      preview.abort();
      clearTimeout(timer);
      finishRecording = null;
      stream?.getTracks().forEach(track => track.stop());
      await context.close();
      refresh();
    }
  }

  async function changeModel(enable) {
    status(model, enable ? "Loading…" : "Unloading…");
    try {
      await setLoaded(enable);
      status(model, enable ? "Loaded · No timeout" : "Unloaded");
    } catch (error) {
      status(model, error.message, true);
      throw error;
    }
  }

  function showTranscript(text) {
    transcript.value = text;
    transcript.scrollTop = transcript.scrollHeight;
  }

  async function recognise(recording, signal, loaded = false) {
    signal.throwIfAborted();
    if (!loaded) await changeModel(true);
    status(stt, "Finishing transcription…");
    const text = await transcribe(recording, signal);
    signal.throwIfAborted();
    showTranscript(text);
    status(stt, "Transcript ready. Edit it or use it for speech.");
  }

  load.onclick   = () => run(model, () => changeModel(true));
  unload.onclick = () => run(model, () => changeModel(false));
  function startOrStop(isLive) {
    if (finishRecording) return finishRecording();
    return run(stt, async signal => {
      liveMode = isLive;
      await recognise(await record(signal), signal, isLive);
    });
  }
  listen.onclick = () => startOrStop(false);
  live.onclick   = () => startOrStop(true);
  open.onclick = () => file.click();
  file.onchange = () => {
    const wav = file.files[0];
    file.value = "";
    if (wav) run(stt, signal => recognise(wav, signal));
  };
  copy.onclick = () => {
    input.value = transcript.value;
    input.focus();
    refresh();
  };
  submit.onclick = () => run(tts, async signal => {
    status(tts, "Generating speech…");
    await changeModel(true);
    const audio = await speak(input.value.trim(), voice.value, signal);
    signal.throwIfAborted();
    if (player.src) URL.revokeObjectURL(player.src);
    player.src = URL.createObjectURL(audio);
    player.hidden = false;
    status(tts, "Speech ready.");
    try {
      await player.play();
    } catch (error) {
      if (error.name !== "NotAllowedError") throw error;
      status(tts, "Press play to hear the recording.");
    }
  });
  input.oninput = transcript.oninput = refresh;
  run(model, async () => status(model, await isLoaded() ? "Loaded" : "Unloaded"));

  // KUI keeps inactive workspaces mounted but hidden.
  const observer = new MutationObserver(() => {
    if (root.closest("[hidden]")) leave();
  });
  observer.observe(document.body, { subtree: true, attributeFilter: ["hidden"] });
  window.addEventListener("pagehide", leave);
  registerCleanup(() => {
    observer.disconnect();
    window.removeEventListener("pagehide", leave);
    leave();
    if (player.src) URL.revokeObjectURL(player.src);
  });
  return root;
}
