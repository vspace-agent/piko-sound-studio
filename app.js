const API = "https://audioeditcloud.vercel.app";
const ROOT = "https://raw.githubusercontent.com/asopozala-prog/mushroom-audio-narrative-library-";
const DAYS = "monday tuesday wednesday thursday friday saturday sunday".split(" ");
const $ = id => document.getElementById(id);
let source = null, selectedVoice = null, recorder = null, stream = null;
let editorMode = "voice", selectedProcessor = null;
let voiceCatalog = [], processorCatalog = [];
let processorLoad = null;
let sourceUrl = null, resultUrl = null, timer = null, busy = false;

let recordingPending = false, pastePending = false;
let resultBlob = null;
let resultFilename = "";
let resultProcessorName = "";
let resultCreatedAt = null;
let resultExtension = "";

let deviceToken = localStorage.getItem("piko-device-token") || "";
let paired = false, pairingBusy = false, saving = false;

const waveform = new WaveformEditor(updateButtons);
$("result-player").addEventListener("play", () => waveform.stop());


function message(text, error = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", error);
}
function updateButtons() {
  waveform.setLocked(recordingPending || !!recorder || busy || pastePending);

  const ready = editorMode === "voice" ? !!selectedVoice : !!selectedProcessor && paired;
  $("transform-btn").disabled = !paired || !source || !waveform.selection || !ready || recordingPending || !!recorder || busy || pastePending;
  $("stretch-factor").disabled = busy;
  $("output-format").disabled = busy;
  $("record-btn").disabled = recordingPending || pastePending || busy || saving || (!!recorder && recorder.state !== "recording");
  for (const id of ["upload-btn", "paste-audio-btn", "audio-upload"])
    $(id).disabled = inputUnavailable();
  $("timer").hidden = !recorder;
  for (const input of document.querySelectorAll(".choice-card input"))
    input.disabled = busy;
  $("save-original").disabled = !paired || !source?.file || recordingPending || !!recorder || busy || saving || pastePending;
  $("save-processed").disabled = !paired || !resultBlob || busy || saving || pastePending;
}
function setSource(next) {
  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  sourceUrl = next.file ? URL.createObjectURL(next.file) : null;
  source = {...next, createdAt: next.createdAt || new Date()};
  $("recording-title").value = "";
  if (resultUrl) URL.revokeObjectURL(resultUrl);
  resultUrl = null;
  resultBlob = null;
  resultFilename = "";
  resultProcessorName = "";
  resultCreatedAt = null;
  resultExtension = "";
  $("result-player").removeAttribute("src");
  $("result-ready").hidden = true;
  $("result-empty").hidden = false;
  $("processed-save-status").textContent = "";


  $("original-save-status").textContent = "";
  $("download-original").hidden = !next.file;
  if (next.file) {
    $("download-original").href = sourceUrl;
    $("download-original").download = next.file.name;
  } else {
    $("download-original").removeAttribute("href");
  }

  $("source-label").textContent = next.name;
  waveform.load(next);
  updateButtons();
}
function inputUnavailable() {
  return recordingPending || !!recorder || busy || saving || pastePending;
}

$("upload-btn").onclick = () => {
  if (!inputUnavailable()) $("audio-upload").click();
};

$("audio-upload").onchange = () => {
  const file = $("audio-upload").files[0];
  $("audio-upload").value = "";
  if (!file || inputUnavailable()) return;
  if (file.size > 25000000) {
    message("Choose an audio file smaller than 25 MB.", true);
    return;
  }
  setSource({file, name: file.name});
  message("");
};

$("paste-audio-btn").onclick = async () => {
  if (inputUnavailable()) return;
  pastePending = true;
  updateButtons();
  try {
    let id;
    try {
      id = (await navigator.clipboard.readText()).trim();
    } catch {
      throw new Error("Allow clipboard access and try again.");
    }
    if (!id || id.length > 1024)
      throw new Error("Copy an audio ID from the Audio Narrative Library first.");
    message("Finding recording…");
    const recording = await resolveAudioRecording(id);
    setSource(recording);
    message("");
  } catch (error) {
    message(error.message, true);
  } finally {
    pastePending = false;
    updateButtons();
  }
};

const MAX_RECORD_SECONDS = 1200;
$("record-btn").onclick = async () => {
  if (recorder?.state === "recording") {
    recorder.stop();
    updateButtons();
    return;
  }
  if (inputUnavailable()) return;
  recordingPending = true;
  updateButtons();
  try {
    waveform.stop();
    $("result-player").pause();
    stream = await navigator.mediaDevices.getUserMedia({audio: true});
    recorder = new MediaRecorder(stream, {audioBitsPerSecond: 96000});
    const chunks = [];
    let recordingError = null;
    const started = Date.now();
    const updateTimer = () => {
      const seconds = Math.floor((Date.now() - started) / 1000);
      $("timer").textContent = `${String(Math.floor(seconds / 60)).padStart(2,"0")}:${String(seconds % 60).padStart(2,"0")}`;
      if (seconds >= MAX_RECORD_SECONDS && recorder?.state === "recording")
        recorder.stop();
    };
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onerror = e => {
      recordingError = e.error || Error("Recording interrupted.");
      if (recorder?.state === "recording") recorder.stop();
    };
    recorder.onstop = () => {
      clearInterval(timer);
      stream?.getTracks().forEach(t => t.stop());
      stream = null;
      const type = recorder.mimeType || chunks[0]?.type || "audio/webm";
      const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
      const file = new File(chunks, `microphone-${started}.${ext}`, {type});
      recorder = null;
      $("record-btn").textContent = "● Record";
      $("record-btn").classList.remove("recording");
      if (file.size) {
        setSource({file, name: file.name, createdAt: new Date(started)});
        message(recordingError ? "Recording interrupted; captured audio retained." : "");
      } else {
        message(recordingError?.message || "No audio captured.", true);
      }
      updateButtons();
    };
    recorder.start(1000);
    $("timer").textContent = "00:00";
    $("record-btn").textContent = "■ Stop";
    $("record-btn").classList.add("recording");
    timer = setInterval(updateTimer, 250);
  } catch (e) {
    stream?.getTracks().forEach(t => t.stop());
    stream = null;
    recorder = null;
    message(e.message, true);
  } finally {
    recordingPending = false;
    updateButtons();
  }
};
function fillEditorOptions(id, items, placeholder, label) {
  const container = $(id);
  container.replaceChildren();
  const soundart = id === "processor-list";
  for (const item of items) {
    const card = document.createElement("label");
    card.className = "choice-card";
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = id;
    radio.value = item.id;
    radio.checked = item.id === (soundart ? selectedProcessor : selectedVoice);
    const copy = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = label(item);
    const description = document.createElement("small");
    description.textContent = item.description || item.notes || "";
    copy.append(title, description);
    card.append(radio, copy);
    container.append(card);
    radio.addEventListener("change", () => {
      if (busy) return;
      editorMode = soundart ? "soundart" : "voice";
      if (soundart) selectedProcessor = item.id;
      else selectedVoice = item.id;
      $(soundart ? "processor-summary" : "voice-summary").textContent = label(item);
      updateEditor();
    });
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
function updateEditor() {
  const soundart = editorMode === "soundart";
  $("editor-limits").textContent = soundart
    ? "Selections up to 120 seconds · output up to 4 MB."
    : "Selections up to 180 seconds · output up to 4 MB.";
  updateButtons();
}
for (const [id, other, mode] of [
  ["voice-editor", "soundart-editor", "voice"],
  ["soundart-editor", "voice-editor", "soundart"]
]) {
  $(id).addEventListener("toggle", () => {
    if (!$(id).open) return;
    if (busy) { $(id).open = false; return; }
    $(other).open = false;
    editorMode = mode;
    if (mode === "soundart") loadProcessors();
    updateEditor();
  });
}

$("transform-btn").onclick = async () => {
  const soundart = editorMode === "soundart";
  const choice = soundart ? selectedProcessor : selectedVoice;
  if (!source || !choice || busy) return;
  if (!paired) {
    message("Pair this device before using cloud audio processing.", true);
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
    let upload = input.file || null;
    if (upload?.size > 4000000) {
      const selected = waveform.exportSelectionWav();
      upload = selected.blob;
      params.set("start", "0");
      params.set("end", String(selected.duration));
    }
    const endpoint = soundart ? "/api/soundart/transform?" : "/api/transform?";
    const headers = {"Content-Type": "application/octet-stream"};
    headers.Authorization = "Bearer " + deviceToken;
    const response = await fetch(API + endpoint + params, {
      method: "POST",
      body: upload,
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
    const processor = processorCatalog.find(p => p.id === choice);
    const character = voiceCatalog.find(v => v.id === choice);
    resultProcessorName = soundart
      ? [processor?.processor, processor?.title].filter(Boolean).join(" - ")
      : character?.name || choice;
    if (soundart && params.get("stretch") !== "1")
      resultProcessorName += " - " + params.get("stretch") + "x";
    resultCreatedAt = input.createdAt;
    resultExtension = format;
    $("result-name").textContent = resultProcessorName;
    $("download-link").href = resultUrl;
    resultFilename = namedRecording(resultCreatedAt, resultProcessorName, format);
    $("download-link").download = resultFilename;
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
    renderPairing("Not paired. Browser-local instruments and local downloads remain available. Pair this device for cloud processing.");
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
    renderPairing(paired ? "Device paired." : "Pair this device for cloud processing and saving.");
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

const PROJECT_API = "https://api.github.com/repos/asopozala-prog/Piko_Sound_Studio/contents/projects?ref=main";
let projectsLoaded = false;

function timestampName(date) {
  const d = new Date(date || Date.now());
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

function cleanTitle(value) {
  return value.trim().replace(/[^A-Za-z0-9 _-]+/g, "_").replace(/^[ _-]+|[ _-]+$/g, "");
}

function namedRecording(date, processor, extension) {
  const title = cleanTitle($("recording-title").value) || timestampName(date);
  return `${title}${processor ? " - " + cleanTitle(processor) : ""}.${extension}`;
}

let projectNames = [];
let projectMatches = [];
let activeProjectIndex = -1;
let projectLoad = null;

function currentProject() {
  const project = $("save-project").value.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9 _-]{0,79}$/.test(project))
    throw Error("Enter a project name using letters, numbers, spaces, underscores or hyphens.");
  return project;
}

function closeProjectOptions() {
  $("project-options").hidden = true;
  $("save-project").setAttribute("aria-expanded", "false");
  $("save-project").removeAttribute("aria-activedescendant");
  activeProjectIndex = -1;
}

function chooseProject(name) {
  $("save-project").value = name;
  closeProjectOptions();
}

function highlightProject(index) {
  activeProjectIndex = index;
  const options = $("project-options").children;
  for (let i = 0; i < options.length; i++)
    options[i].setAttribute("aria-selected", String(i === index));
  if (index >= 0 && options[index]) {
    $("save-project").setAttribute("aria-activedescendant", options[index].id);
    options[index].scrollIntoView({block:"nearest"});
  }
}

function showProjectOptions() {
  const input = $("save-project");
  const list = $("project-options");
  const query = input.value.trim().toLowerCase();
  closeProjectOptions();
  list.replaceChildren();
  if (!query || document.activeElement !== input || saving) return;

  projectMatches = projectNames
    .filter(name => name.toLowerCase().includes(query))
    .sort((a,b) =>
      Number(b.toLowerCase().startsWith(query)) -
      Number(a.toLowerCase().startsWith(query)) ||
      a.localeCompare(b));

  for (const [index, name] of projectMatches.entries()) {
    const option = document.createElement("div");
    option.id = "project-option-" + index;
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", "false");
    option.textContent = name;
    option.addEventListener("mousedown", event => event.preventDefault());
    option.addEventListener("click", () => chooseProject(name));
    list.append(option);
  }
  if (projectMatches.length) {
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }
}

async function refreshProjects(preferred) {
  if (preferred) $("save-project").value = preferred;
  if (projectLoad) return projectLoad;
  projectLoad = (async () => {
    try {
      const response = await fetch(PROJECT_API, {cache:"no-store"});
      if (!response.ok && response.status !== 404)
        throw Error("Could not load existing projects.");
      const entries = response.status === 404 ? [] : await response.json();
      if (!Array.isArray(entries)) throw Error("Invalid project listing.");
      projectNames = [...new Set(entries.filter(x =>
        x.type === "dir" && typeof x.name === "string" &&
        /^[A-Za-z0-9][A-Za-z0-9 _-]{0,79}$/.test(x.name)
      ).map(x => x.name))];
      projectsLoaded = true;
      $("project-status").textContent = "";
      showProjectOptions();
    } catch (error) {
      $("project-status").textContent = error.message;
    } finally {
      projectLoad = null;
    }
  })();
  return projectLoad;
}

$("save-settings").addEventListener("toggle", () => {
  if ($("save-settings").open && !projectsLoaded) refreshProjects();
  if (!$("save-settings").open) closeProjectOptions();
});

$("save-project").addEventListener("input", showProjectOptions);
$("save-project").addEventListener("focus", () => {
  if (!projectsLoaded) refreshProjects();
  showProjectOptions();
});
$("save-project").addEventListener("blur", () => {
  setTimeout(() => {
    if (document.activeElement !== $("save-project")) closeProjectOptions();
  }, 180);
});
$("save-project").addEventListener("keydown", event => {
  const list = $("project-options");
  if (event.key === "Escape") {
    closeProjectOptions();
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    if (list.hidden) showProjectOptions();
    if (list.hidden) return;
    event.preventDefault();
    const next = event.key === "ArrowDown"
      ? (activeProjectIndex + 1) % projectMatches.length
      : activeProjectIndex <= 0 ? projectMatches.length - 1 : activeProjectIndex - 1;
    highlightProject(next);
  } else if (event.key === "Enter" && !list.hidden && activeProjectIndex >= 0) {
    event.preventDefault();
    chooseProject(projectMatches[activeProjectIndex]);
  }
});

$("recording-title").addEventListener("input", () => {
  if (resultBlob && resultExtension) {
    resultFilename = namedRecording(resultCreatedAt, resultProcessorName, resultExtension);
    $("download-link").download = resultFilename;
  }
});

async function saveToLibrary(blob, filename, folder, statusId) {
  if (!paired || !blob || saving) return;
  const status = $(statusId);
  if (blob.size > 4000000) {
    status.textContent = "Audio exceeds the 4 MB cloud limit. Download the original to keep it locally.";
    return;
  }
  let project;
  try {
    project = currentProject();
  } catch (error) {
    $("save-settings").open = true;
    $("project-status").textContent = error.message;
    status.textContent = error.message;
    return;
  }
  if (!window.confirm("Publish this audio and its filename to Piko's public GitHub library? Anyone can access it.")) return;

  saving = true;
  updateButtons();
  $("unpair-btn").disabled = true;
  status.textContent = "Saving to public library…";
  try {
    const params = new URLSearchParams({folder, filename, project});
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
    await refreshProjects(project);
  } catch (e) {
    status.textContent = e.message;
  } finally {
    saving = false;
    $("unpair-btn").disabled = false;
    updateButtons();
  }
}

$("save-original").onclick = () => {
  if (source?.file) {
    const extension = source.name.split(".").pop().toLowerCase();
    saveToLibrary(source.file, namedRecording(source.createdAt, "", extension),
      "uploads", "original-save-status");
  }
};
$("save-processed").onclick = () => {
  if (resultBlob) {
    resultFilename = namedRecording(resultCreatedAt, resultProcessorName, resultExtension);
    saveToLibrary(resultBlob, resultFilename, "processed", "processed-save-status");
  }
};

checkPairing();


loadVoices();
