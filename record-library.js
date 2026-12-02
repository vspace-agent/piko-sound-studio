"use strict";
const libraryProjects = document.getElementById("library-projects");
const libraryStatus = document.getElementById("library-status");
const libraryRefresh = document.getElementById("library-refresh");

function libraryElement(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function renderPikoLibrary(recordings) {
  libraryProjects.replaceChildren();
  const groups = new Map();
  for (const recording of recordings) {
    const key = recording.project;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(recording);
  }
  const sorted = [...groups].sort(([a], [b]) =>
    a === null ? 1 : b === null ? -1 : a.localeCompare(b));
  for (const [project, entries] of sorted) {
    const section = libraryElement("section", undefined, "library-project");
    section.append(libraryElement("h3", project ?? "Unfiled recordings"));
    entries.sort((a,b) => a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind));
    for (const recording of entries) {
      const row = libraryElement("article", undefined, "library-record");
      row.append(libraryElement("p", recording.kind, "eyebrow"));
      row.append(libraryElement("h4", recording.name));
      const audio = libraryElement("audio");
      audio.controls = true;
      audio.preload = "none";
      audio.src = recording.url;
      audio.setAttribute("aria-label", "Play " + recording.name);
      audio.addEventListener("play", () => {
        for (const other of libraryProjects.querySelectorAll("audio"))
          if (other !== audio) other.pause();
      });
      const id = libraryElement("input", undefined, "library-id");
      id.type = "text";
      id.readOnly = true;
      id.value = recording.id;
      id.setAttribute("aria-label", "Audio ID for " + recording.name);
      const copy = libraryElement("button", "Copy ID");
      copy.type = "button";
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(recording.id);
          libraryStatus.textContent = "Copied audio ID: " + recording.name;
        } catch {
          id.focus();
          id.select();
          libraryStatus.textContent = "Clipboard unavailable. Copy the selected ID manually.";
        }
      });
      const actions = libraryElement("div", undefined, "library-actions");
      actions.append(id, copy);
      row.append(audio, actions);
      section.append(row);
    }
    libraryProjects.append(section);
  }
}

async function refreshPikoLibrary() {
  libraryRefresh.disabled = true;
  libraryStatus.textContent = "Loading recordings…";
  try {
    const recordings = await listPikoRecordings();
    for (const audio of libraryProjects.querySelectorAll("audio")) audio.pause();
    renderPikoLibrary(recordings);
    libraryStatus.textContent = recordings.length
      ? `${recordings.length} saved recordings`
      : "No saved recordings yet.";
  } catch (error) {
    libraryStatus.textContent = error.message || "Unable to load recordings.";
  } finally {
    libraryRefresh.disabled = false;
  }
}
libraryRefresh.addEventListener("click", refreshPikoLibrary);
refreshPikoLibrary();
