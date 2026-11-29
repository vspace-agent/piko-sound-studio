const API = "https://audioeditcloud.vercel.app";
const ROOT = "https://raw.githubusercontent.com/asopozala-prog/mushroom-audio-narrative-library-";
const DAYS = "monday tuesday wednesday thursday friday saturday sunday".split(" ");
const $ = id => document.getElementById(id);
const catalogs = new Map();
let source = null, selectedVoice = null, recorder = null, stream = null;
let sourceUrl = null, resultUrl = null, timer = null, busy = false;

function message(text, error = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", error);
}
function updateButtons() {
  $("transform-btn").disabled = !source || !selectedVoice || !!recorder || busy;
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
async function loadCatalogs() {
  const results = await Promise.allSettled(DAYS.map(async day => {
    const response = await fetch(ROOT + day + "/main/audio_narrative_catalog.json");
    if (!response.ok) throw Error(day + ": HTTP " + response.status);
    const data = await response.json();
    if (!Array.isArray(data.stories)) throw Error(day + ": invalid catalog");
    catalogs.set(day, data.stories);
  }));
  const failures = DAYS.filter((day, i) => results[i].status === "rejected");
  $("library-day").replaceChildren(new Option("Choose weekday", ""));
  DAYS.filter(day => catalogs.has(day)).forEach(day =>
    $("library-day").add(new Option(day[0].toUpperCase() + day.slice(1), day)));
  $("library-status").textContent = failures.length
    ? "Unavailable catalogs: " + failures.join(", ")
    : "All seven weekday catalogs available.";
}
function stories() { return catalogs.get($("library-day").value) || []; }
function scenes() { return selected("library-story", stories())?.scenes || []; }
function recordings() { return selected("library-scene", scenes())?.recordings || []; }
$("library-day").onchange = () => {
  options("library-story", stories().map(s => s.title || s.id), "Choose story");
  options("library-scene", [], "Choose scene");
  options("library-recording", [], "Choose recording");
};
$("library-story").onchange = () => {
  options("library-scene", scenes().map(s => s.title || s.id), "Choose scene");
  options("library-recording", [], "Choose recording");
};
$("library-scene").onchange = () => {
  options("library-recording", recordings().map((r, i) =>
    `${i + 1} · ${r.model || "Recording"} · ${r.timestamp || r.id}`), "Choose recording");
};
$("library-recording").onchange = () => {
  const r = selected("library-recording", recordings());
  if (!r) return;
  const url = r.audio?.url;
  const prefix = ROOT + $("library-day").value + "/main/";
  if (typeof url !== "string" || !url.startsWith(prefix) || !url.endsWith(".flac")) {
    message("Invalid library audio URL.", true);
    return;
  }
  setSource({url, name: r.filename || r.id});
  message("Library recording selected. Choose a character voice.");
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
  const params = new URLSearchParams({voice, format});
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
    $("download-link").download = `${voice}_${Date.now()}.${format}`;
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
