const API = "https://audioeditcloud.vercel.app";
const ROOT = "https://raw.githubusercontent.com/asopozala-prog/mushroom-audio-narrative-library-";
const DAYS = "monday tuesday wednesday thursday friday saturday sunday".split(" ");
const $ = id => document.getElementById(id);
let batches = [];
const batchSelect = $("library-story");
const themeSearch = $("theme-search");
const themeSearchStatus = $("theme-search-status");
let source = null, selectedVoice = null, recorder = null, stream = null;
let editorMode = "voice", selectedProcessor = null;
let voiceCatalog = [], processorCatalog = [];
let processorLoad = null;
let sourceUrl = null, resultUrl = null, timer = null, busy = false;

let resultBlob = null;
let resultFilename = "";
let deviceToken = localStorage.getItem("piko-device-token") || "";
let paired = false, pairingBusy = false, saving = false;

const waveform = new WaveformEditor(updateButtons);

function message(text, error = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", error);
}
function updateButtons() {
  const ready = editorMode === "voice" ? !!selectedVoice : !!selectedProcessor && paired;
  $("transform-btn").disabled = !source || !waveform.selection || !ready || !!recorder || busy;
  $("editor-mode").disabled = busy;
  $("voice-list").disabled = busy || !voiceCatalog.length;
  $("processor-list").disabled = busy || !processorCatalog.length;
  $("stretch-factor").disabled = busy;
  $("output-format").disabled = busy;
  $("record-btn").disabled = !!recorder || busy;
  $("file-input").disabled = !!recorder || busy;
  $("save-original").disabled = !paired || !source?.file || !!recorder || busy || saving;
  $("save-processed").disabled = !paired || !resultBlob || busy || saving;
}
function setSource(next) {
  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  sourceUrl = next.file ? URL.createObjectURL(next.file) : null;
  source = next;
  $("original-save-status").textContent = "";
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
function fillEditorOptions(id, items, placeholder, label) {
  const select = $(id);
  select.replaceChildren(new Option(placeholder, ""));
  for (const item of items) {
    select.add(new Option(label(item), item.id));
  }
}
async function loadVoices() {
  try {
    const response = await fetch(API + "/api/voices");
    if (!response.ok) throw Error("Voice API: HTTP " + response.status);
    voiceCatalog = (await response.json()).voices;
    fillEditorOptions("voice-list", voiceCatalog, "Choose a character voice", v => v.name);
    message(`${voiceCatalog.length} character voices available.`);
  } catch (e) {
    message(e.message, true);
  } finally {
    updateButtons();
  }
}
$("voice-list").onchange = () => {
  selectedVoice = $("voice-list").value || null;
  $("voice-description").textContent =
    voiceCatalog.find(v => v.id === selectedVoice)?.notes || "";
  updateButtons();
};
async function loadProcessors() {
  if (processorCatalog.length) return;
  if (processorLoad) return processorLoad;
  processorLoad = (async () => {
    try {
      const response = await fetch(API + "/api/soundart/processors");
      if (!response.ok) throw Error("SoundArt API: HTTP " + response.status);
      processorCatalog = (await response.json()).processors;
      fillEditorOptions("processor-list", processorCatalog,
        "Choose a processor", p => `${p.processor} · ${p.title}`);
    } catch (e) {
      message(e.message, true);
    } finally {
      processorLoad = null;
      updateButtons();
    }
  })();
  return processorLoad;
}
$("processor-list").onchange = () => {
  selectedProcessor = $("processor-list").value || null;
  $("processor-description").textContent =
    processorCatalog.find(p => p.id === selectedProcessor)?.description || "";
  updateButtons();
};
$("editor-mode").onchange = () => {
  editorMode = $("editor-mode").value;
  const soundart = editorMode === "soundart";
  $("voice-editor").hidden = soundart;
  $("soundart-editor").hidden = !soundart;
  $("editor-limits").textContent = soundart
    ? "Mono · 44.1 kHz · selections up to 120 seconds. Output up to 4 MB. Use MP3 for longer results."
    : "Mono · 44.1 kHz · up to 180 seconds. Local uploads up to 4 MB; library sources up to 25 MB. Output up to 4 MB.";
  if (soundart) loadProcessors();
  updateButtons();
};
$("transform-btn").onclick = async () => {
  const soundart = editorMode === "soundart";
  const choice = soundart ? selectedProcessor : selectedVoice;
  if (!source || !choice || busy) return;
  if (soundart && !paired) {
    message("Pair this device before using SoundArt Lab.", true);
    return;
  }
  if (source.file?.size > 4000000) {
    message("Local audio exceeds 4 MB. Choose a smaller file.", true);
    return;
  }
  busy = true;
  updateButtons();
  const voice = choice;
  const format = $("output-format").value;
  const input = source;
  const trim = waveform.selection;
  const maxSeconds = soundart ? 120 : 180;
  if (!trim || trim.end - trim.start > maxSeconds) {
    busy = false;
    updateButtons();
    message(`Select an audio region of up to ${maxSeconds} seconds.`, true);
    return;
  }
  waveform.stop();
  const params = new URLSearchParams({format, start: trim.start, end: trim.end});
  if (soundart) {
    params.set("processor", choice);
    params.set("stretch", $("stretch-factor").value);
  } else {
    params.set("voice", choice);
  }
  if (input.url) params.set("library", input.url);
  $("transform-btn").textContent = "Transforming…";
  message("Processing audio in the Vercel playground…");
  try {
    const endpoint = soundart ? "/api/soundart/transform?" : "/api/transform?";
    const headers = {"Content-Type": "application/octet-stream"};
    if (soundart) headers.Authorization = "Bearer " + deviceToken;
    const response = await fetch(API + endpoint + params, {
      method: "POST",
      body: input.file || null,
      headers
    });
    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try { detail = (await response.json()).error || detail; } catch {}
      throw Error(detail);
    }
    const blob = await response.blob();
    resultBlob = blob;
    $("processed-save-status").textContent = "";
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = URL.createObjectURL(blob);
    $("result-player").src = resultUrl;
    $("result-name").textContent = soundart
      ? `SoundArt: ${processorCatalog.find(p => p.id === choice)?.title || choice} · ${params.get("stretch")}×`
      : `Voice: ${voice}`;
    $("download-link").href = resultUrl;
    $("download-link").download = `${input.name.replace(/\.[^.]+$/, "")}__${soundart ? "soundart_" + choice + "_" + params.get("stretch") + "x" : voice}.${format}`;
    resultFilename = $("download-link").download;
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
function renderPairing(text) {
  $("pair-status").textContent = text;
  $("pairing-panel").hidden = paired || (pairingBusy && !!deviceToken);
  $("device-menu").hidden = !paired;
  if (!paired) $("device-menu").open = false;
  $("pair-code").hidden = paired;
  $("pair-btn").hidden = paired;
  $("unpair-btn").hidden = !paired;
  $("pair-btn").disabled = pairingBusy;
  $("unpair-btn").disabled = pairingBusy || saving;
  updateButtons();
}

async function checkPairing() {
  if (!deviceToken) {
    paired = false;
    renderPairing("Not paired. Processing and local downloads remain available.");
    return;
  }
  pairingBusy = true;
  renderPairing("Checking device…");
  try {
    const response = await fetch(API + "/api/device/status", {
      headers: {Authorization: "Bearer " + deviceToken}
    });
    if (response.status === 401) {
      localStorage.removeItem("piko-device-token");
      deviceToken = "";
      paired = false;
    } else if (response.ok) {
      paired = (await response.json()).paired === true;
    } else {
      throw Error("Pairing service temporarily unavailable.");
    }
    renderPairing(paired ? "Device paired." : "Pair this device to save audio.");
  } catch (e) {
    paired = false;
    renderPairing(e.message);
  } finally {
    pairingBusy = false;
    renderPairing($("pair-status").textContent);
    $("pair-btn").disabled = false;
    $("unpair-btn").disabled = saving;
    updateButtons();
  }
}

$("pair-btn").onclick = async () => {
  if (pairingBusy) return;
  const code = $("pair-code").value.trim().toUpperCase();
  if (!/^[A-Z2-9]{8}$/.test(code)) {
    renderPairing("Enter a valid eight-character pairing code.");
    return;
  }
  pairingBusy = true;
  renderPairing("Pairing device…");
  try {
    const response = await fetch(API + "/api/device/pair", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({code})
    });
    const data = await response.json();
    if (!response.ok || !data.token) throw Error(data.error || "Pairing failed.");
    deviceToken = data.token;
    localStorage.setItem("piko-device-token", deviceToken);
    $("pair-code").value = "";
    paired = true;
    renderPairing("Device paired.");
  } catch (e) {
    renderPairing(e.message);
  } finally {
    pairingBusy = false;
    renderPairing($("pair-status").textContent);
    $("pair-btn").disabled = false;
    $("unpair-btn").disabled = saving;
    updateButtons();
  }
};

$("unpair-btn").onclick = () => {
  localStorage.removeItem("piko-device-token");
  deviceToken = "";
  paired = false;
  renderPairing("Disconnected on this browser.");
};

async function saveToLibrary(blob, filename, folder, statusId) {
  if (!paired || !blob || saving) return;
  const status = $(statusId);
  if (blob.size > 4000000) {
    status.textContent = "Audio exceeds the 4 MB upload limit.";
    return;
  }
  if (!window.confirm("Publish this audio and its filename to Piko's public GitHub library? Anyone can access it.")) return;

  saving = true;
  updateButtons();
  $("unpair-btn").disabled = true;
  status.textContent = "Saving to public library…";
  try {
    const params = new URLSearchParams({folder, filename});
    const response = await fetch(API + "/api/storage/save?" + params, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + deviceToken,
        "Content-Type": "application/octet-stream"
      },
      body: blob
    });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 401) await checkPairing();
      throw Error(data.error || "Save failed.");
    }
    status.replaceChildren(document.createTextNode("Saved: "));
    const link = document.createElement("a");
    link.href = data.url;
    link.textContent = data.filename;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    status.append(link);
  } catch (e) {
    status.textContent = e.message;
  } finally {
    saving = false;
    $("unpair-btn").disabled = false;
    updateButtons();
  }
}

$("save-original").onclick = () => {
  if (source?.file) saveToLibrary(source.file, source.name, "uploads", "original-save-status");
};
$("save-processed").onclick = () => {
  saveToLibrary(resultBlob, resultFilename, "processed", "processed-save-status");
};

checkPairing();
microphones().catch(() => {});
loadCatalogs();
loadVoices();
