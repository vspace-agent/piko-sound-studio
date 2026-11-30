const API = "https://audioeditcloud.vercel.app";
const ROOT = "https://raw.githubusercontent.com/asopozala-prog/mushroom-audio-narrative-library-";
const DAYS = "monday tuesday wednesday thursday friday saturday sunday".split(" ");
const $ = id => document.getElementById(id);
let batches = [];
const batchSelect = $("library-story");
const themeSearch = $("theme-search");
const themeSearchStatus = $("theme-search-status");
let source = null, selectedVoice = null, recorder = null, stream = null;
let sourceUrl = null, resultUrl = null, timer = null, busy = false;

const waveform = new WaveformEditor(updateButtons);

function message(text, error = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", error);
}
function updateButtons() {
  $("transform-btn").disabled = !source || !waveform.selection || !selectedVoice || !!recorder || busy;
  $("record-btn").disabled = !!recorder || busy;
  $("file-input").disabled = !!recorder || busy;
}
function setSource(next) {
  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  sourceUrl = next.file ? URL.createObjectURL(next.file) : null;
  source = next;
  $("original-player").src = sourceUrl || next.url;
  $("original-player").hidden = false;
  $("source-label").textContent = next.name;
  waveform.load(next);
  updateButtons();
}
function options(id, items, placeholder) {
  const select = $(id);
  select.replaceChildren(new Option(placeholder, ""));
  items.forEach((item, index) => select.add(new Option(item, String(index))));
  select.disabled = !items.length;
}
function selected(id, items) {
  const value = $(id).value;
  return value === "" ? null : items[Number(value)];
}
function themeKey(batch) {
  return batch.theme || `untitled:${batch.id}`;
}

function renderThemeOptions(query = "") {
  const previous = batchSelect.value;
  const keywords = query.toLowerCase().trim().split(/\\s+/).filter(Boolean);
  const themes = new Map();

  for (const batch of batches) {
    const key = themeKey(batch);
    if (!themes.has(key)) themes.set(key, batch);
  }

  batchSelect.replaceChildren(new Option("Choose a story theme", ""));
  let matches = 0;

  for (const [key, batch] of [...themes.entries()].sort(
    (a, b) => a[0].localeCompare(b[0])
  )) {
    const name = batch.theme
      ? batch.theme.replaceAll("_", " ")
      : `Untitled batch · ${batch.id.replace("studio_batch_", "").slice(0, 8)}`;

    const searchable = `${name} ${key}`.toLowerCase();
    if (!keywords.every(word => searchable.includes(word))) continue;

    batchSelect.add(new Option(name, key));
    matches += 1;
  }

  batchSelect.disabled = matches === 0;
  themeSearchStatus.textContent = `${matches} of ${themes.size} themes`;
  if ([...batchSelect.options].some(option => option.value === previous)) {
    batchSelect.value = previous;
  } else {
    batchSelect.value = "";
  }
}

themeSearch.addEventListener("input", () => {
  const previous = batchSelect.value;
  renderThemeOptions(themeSearch.value);

  if (batchSelect.value !== previous) {
    batchSelect.dispatchEvent(new Event("change"));
  }
});


async function loadCatalogs() {
  try {
    const response = await fetch(API + "/api/audio/batches");
    if (!response.ok) throw Error("Collection unavailable: HTTP " + response.status);
    const data = await response.json();
    if (!Array.isArray(data.batches)) throw Error("Invalid collection response.");
    batches = data.batches;
    renderThemeOptions(themeSearch.value);
    $("library-status").textContent =
      `${batches.length} batches · ${batches.reduce((n, b) => n + b.recording_count, 0)} recordings`;
  } catch (e) {
    $("library-status").textContent = e.message;
  }
}
function matchingBatches() {
  return batches.filter(b => themeKey(b) === batchSelect.value);
}
function scenes() {
  return selected("library-batch", matchingBatches())?.tracks || [];
}
function recordings() {
  return selected("library-scene", scenes())?.recordings || [];
}
batchSelect.onchange = () => {
  options("library-batch", matchingBatches().map(b =>
    `${b.route === "turbo" ? "Turbo" : "SFT+LM"} · ${b.id} · ${b.recording_count} recordings`
  ), "Choose collection batch");
  options("library-scene", [], "Choose track");
  options("library-recording", [], "Choose recording");
};
$("library-batch").onchange = () => {
  options("library-scene", scenes().map(t => t.name.replaceAll("_", " ")), "Choose track");
  options("library-recording", [], "Choose recording");
};
$("library-scene").onchange = () => {
  options("library-recording", recordings().map((r, i) =>
    `${i + 1} · ${r.path.split("/").pop()}`), "Choose recording");
};
$("library-recording").onchange = () => {
  const r = selected("library-recording", recordings());
  if (!r) return;
  const url = r.url;
  if (typeof url !== "string" ||
      !DAYS.some(day => url.startsWith(ROOT + day + "/main/")) ||
      !url.endsWith(".flac")) {
    message("Invalid library audio URL.", true);
    return;
  }
  setSource({url, name: r.path.split("/").pop()});
  message("Collection recording selected.");
};
async function microphones() {
  if (!navigator.mediaDevices) return;
  const devices = await navigator.mediaDevices.enumerateDevices();
  const select = $("record-mode");
  const previous = select.value;
  select.replaceChildren(new Option("Default microphone", ""));
  devices.filter(d => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default")
    .forEach((d, i) => select.add(new Option(d.label || `Microphone ${i + 1}`, d.deviceId)));
  if ([...select.options].some(o => o.value === previous)) select.value = previous;
}
$("record-btn").onclick = async () => {
  $("record-btn").disabled = true;
  try {
    const id = $("record-mode").value;
    stream = await navigator.mediaDevices.getUserMedia({
      audio: id ? {deviceId: {exact: id}} : true
    });
    recorder = new MediaRecorder(stream);
    const chunks = [];
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach(t => t.stop());
      const type = recorder.mimeType || "audio/webm";
      const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
      const file = new File(chunks, `microphone-${Date.now()}.${ext}`, {type});
      recorder = null;
      $("stop-btn").disabled = true;
      $("record-dot").classList.remove("active");
      $("record-state").textContent = "Ready to record";
      setSource({file, name: file.name});
      message("Microphone recording ready.");
    };
    recorder.start(250);
    const started = Date.now();
    $("stop-btn").disabled = false;
    $("record-dot").classList.add("active");
    $("record-state").textContent = "Recording…";
    timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - started) / 1000);
      $("timer").textContent = `${String(Math.floor(seconds / 60)).padStart(2,"0")}:${String(seconds % 60).padStart(2,"0")}`;
      if (seconds >= 60 && recorder?.state === "recording") recorder.stop();
    }, 250);
    updateButtons();
    microphones().catch(() => {});
  } catch (e) {
    stream?.getTracks().forEach(t => t.stop());
    recorder = null;
    updateButtons();
    message(e.message, true);
  }
};
$("stop-btn").onclick = () => {
  if (recorder?.state === "recording") recorder.stop();
};
$("file-input").onchange = () => {
  const file = $("file-input").files[0];
  if (file) setSource({file, name: file.name});
};
async function loadVoices() {
  try {
    const response = await fetch(API + "/api/voices");
    if (!response.ok) throw Error("Voice API: HTTP " + response.status);
    const data = await response.json();
    $("voice-list").replaceChildren();
    for (const voice of data.voices) {
      const label = document.createElement("label");
      label.className = "voice-card";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "voice";
      radio.value = voice.id;
      radio.onchange = () => { selectedVoice = voice.id; updateButtons(); };
      const title = document.createElement("span");
      title.className = "voice-name";
      title.textContent = voice.name;
      const note = document.createElement("span");
      note.className = "voice-note";
      note.textContent = voice.notes;
      label.append(radio, title, note);
      $("voice-list").append(label);
    }
    message(`${data.voices.length} character voices available.`);
  } catch (e) {
    $("voice-list").textContent = "Could not load character voices.";
    message(e.message, true);
  }
}
$("transform-btn").onclick = async () => {
  if (!source || !selectedVoice || busy) return;
  if (source.file?.size > 4000000) {
    message("Local audio exceeds 4 MB. Choose a smaller file.", true);
    return;
  }
  busy = true;
  updateButtons();
  const voice = selectedVoice;
  const format = $("output-format").value;
  const input = source;
  const trim = waveform.selection;
  if (!trim || trim.end - trim.start > 180) {
    busy = false;
    updateButtons();
    message("Select an audio region of up to 180 seconds.", true);
    return;
  }
  waveform.stop();
  const params = new URLSearchParams({voice, format, start: trim.start, end: trim.end});
  if (input.url) params.set("library", input.url);
  $("transform-btn").textContent = "Transforming…";
  message("Processing audio in the Vercel playground…");
  try {
    const response = await fetch(API + "/api/transform?" + params, {
      method: "POST",
      body: input.file || null,
      headers: {"Content-Type": "application/octet-stream"}
    });
    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try { detail = (await response.json()).error || detail; } catch {}
      throw Error(detail);
    }
    const blob = await response.blob();
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = URL.createObjectURL(blob);
    $("result-player").src = resultUrl;
    $("result-name").textContent = `Voice: ${voice}`;
    $("download-link").href = resultUrl;
    $("download-link").download = `${input.name.replace(/\.[^.]+$/, "")}__${voice}.${format}`;
    $("result-empty").hidden = true;
    $("result-ready").hidden = false;
    message("Transformation ready. Listen or save your audio.");
  } catch (e) {
    message(e.message, true);
  } finally {
    busy = false;
    $("transform-btn").textContent = "✦ Transform recording";
    updateButtons();
  }
};
microphones().catch(() => {});
loadCatalogs();
loadVoices();
