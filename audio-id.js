"use strict";
// Recording lookup reused from Lasu short-audio.js.
function validLibraryURL(url){
  try {
    const u = new URL(url);
    const path = decodeURIComponent(u.pathname);
    if(u.origin !== "https://raw.githubusercontent.com" ||
       u.search || u.hash || u.username || u.password ||
       /%2f|%5c/i.test(u.pathname) ||
       /(?:^|\/)(?:\.|\.\.)(?:\/|$)/.test(decodeURIComponent(url))) return false;
    return /^\/asopozala-prog\/(?:mushroom-audio-narrative-library(?:-(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))?\/main\/[A-Za-z0-9_./-]+\.flac|Piko_Sound_Studio\/main\/(?:projects\/[A-Za-z0-9][A-Za-z0-9 _-]{0,79}\/)?(?:uploads|processed)\/[A-Za-z0-9 _-]+\.(?:wav|mp3|flac|webm|ogg|m4a|aac|mp4))$/.test(path);
  } catch { return false; }
}


const PIKO_RECORD_ROOT = "https://raw.githubusercontent.com/asopozala-prog/Piko_Sound_Studio/main/";
const PIKO_TREE_API = "https://api.github.com/repos/asopozala-prog/Piko_Sound_Studio/git/trees/main?recursive=1";

function pikoRecording(path) {
  if (typeof path !== "string" ||
      !/^(?:projects\/[A-Za-z0-9][A-Za-z0-9 _-]{0,79}\/)?(?:uploads|processed)\/[A-Za-z0-9 _-]+\.(?:wav|mp3|flac|webm|ogg|m4a|aac|mp4)$/.test(path))
    throw new Error("Unsupported Piko recording path.");
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const url = PIKO_RECORD_ROOT + encoded;
  if (!validLibraryURL(url)) throw new Error("Unsupported Piko recording source.");
  const parts = path.split("/");
  return {
    id: "piko:" + encoded,
    path,
    url,
    name: parts.at(-1),
    project: parts.length === 4 ? parts[1] : null,
    kind: parts.at(-2) === "uploads" ? "Original" : "Processed"
  };
}

async function listPikoRecordings() {
  const response = await fetch(PIKO_TREE_API, {cache: "no-store"});
  if (!response.ok) throw new Error("Piko library unavailable. Try again.");
  const catalog = await response.json();
  if (catalog.truncated !== false || !Array.isArray(catalog.tree))
    throw new Error("Piko library listing is incomplete.");
  const recordings = [];
  for (const entry of catalog.tree) {
    if (entry.type !== "blob") continue;
    try {
      recordings.push(pikoRecording(entry.path));
    } catch {
      // Ignore documentation and files outside the supported audio paths.
    }
  }
  return recordings;
}

async function resolvePikoRecording(id) {
  let recording;
  try {
    recording = pikoRecording(id.slice(5).split("/").map(decodeURIComponent).join("/"));
    if (recording.id !== id) throw new Error("Invalid ID");
  } catch {
    throw new Error("Invalid Piko audio ID. Copy it again from Record Library.");
  }
  const response = await fetch(recording.url, {method: "HEAD", cache: "no-store"});
  if (response.status === 404) throw new Error("Piko recording no longer exists.");
  if (!response.ok) throw new Error("Piko recording unavailable. Try again.");
  return recording;
}

async function resolveAudioRecording(id) {
    if (typeof id === "string" && id.startsWith("piko:")) return resolvePikoRecording(id);
    // Match the Audio Narrative Library's archive order and first-ID precedence.
    const repos = ["mushroom-audio-narrative-library",
      ...["monday", "tuesday", "wednesday", "thursday",
          "friday", "saturday", "sunday"]
        .map(day => "mushroom-audio-narrative-library-" + day)];
    const results = await Promise.all(repos.map(async (repo, index) => {
      const base = new URL(
        `https://raw.githubusercontent.com/asopozala-prog/${repo}/main/audio_narrative_catalog.json`);
      try {
        const response = await fetch(base, {cache: "no-store"});
        if (response.status === 404 && index !== 0) return {missing: true};
        if (!response.ok) throw new Error("Archive unavailable");
        const catalog = await response.json();
        if (catalog.schema !== "mushroom.audio-narrative.catalog" ||
            catalog.schema_version !== 1 || !Array.isArray(catalog.stories))
          throw new Error("Invalid archive catalog");
        const seen = new Set();
        let match = null;
        for (const story of catalog.stories) {
          for (const scene of story.scenes) {
            for (const recording of scene.recordings) {
              if (!recording.id || seen.has(recording.id) ||
                  !recording.audio?.url || !recording.audio.format)
                throw new Error("Invalid archive recording");
              seen.add(recording.id);
              if (recording.id === id) match = {recording, scene, base};
            }
          }
        }
        return {match};
      } catch {
        return {error: true};
      }
    }));

    if (results[0].error)
      throw new Error("Main audio archive unavailable. Try again.");

    const match = results.find(result => result.match)?.match;
    if (!match) {
      if (results.some(result => result.error))
        throw new Error("Some audio archives are unavailable. Try again.");
      throw new Error("Recording not found. Copy it again from the library.");
    }

    const {recording, scene, base} = match;
    const url = new URL(recording.audio.url, base);
    if (url.origin !== "https://raw.githubusercontent.com" ||
        url.username || url.password || url.search || url.hash ||
        !/^\/asopozala-prog\/mushroom-audio-narrative-library(?:-(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))?\/main\/[A-Za-z0-9_./-]+\.flac$/.test(url.pathname)) {
      throw new Error("Recording source is not supported.");
    }
    if (!validLibraryURL(url.href)) throw new Error("Recording source is not supported.");
    return {id: recording.id, url: url.href, name: scene.title || "Audio recording"};
  }
