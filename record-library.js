"use strict";
const libraryProjects = document.getElementById("library-projects");
const libraryStatus = document.getElementById("library-status");
const libraryRefresh = document.getElementById("library-refresh");
const librarySearch = document.getElementById("library-search");
let libraryRecordings = [];
const openProjects = new Set();
const projectSections = new Map();
let renderedQuery = "";

function libraryElement(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function renderRecording(recording) {
  const row = libraryElement("article", undefined, "library-record");
  const heading = libraryElement("div", undefined, "library-record-heading");
  const title = libraryElement("div", undefined, "library-record-title");
  title.append(
    libraryElement("p", recording.kind, "eyebrow"),
    libraryElement("h4", recording.name)
  );
  const copy = libraryElement("button", "Copy ID", "library-copy");
  copy.type = "button";
  copy.setAttribute("aria-label", "Copy ID for " + recording.name);
  let feedbackTimer;
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(recording.id);
      copy.textContent = "Copied";
      clearTimeout(feedbackTimer);
      feedbackTimer = setTimeout(() => { copy.textContent = "Copy ID"; }, 1600);
      libraryStatus.textContent = "Audio ID copied.";
    } catch {
      libraryStatus.textContent = "Clipboard unavailable. Allow clipboard access and try again.";
    }
  });
  heading.append(title, copy);
  const audio = libraryElement("audio");
  audio.controls = true;
  audio.preload = "none";
  audio.src = recording.url;
  audio.setAttribute("aria-label", "Play " + recording.name);
  audio.addEventListener("play", () => {
    for (const other of libraryProjects.querySelectorAll("audio"))
      if (other !== audio) other.pause();
  });
  row.append(heading, audio);
  return row;
}

function renderPikoLibrary() {
  if (!renderedQuery) {
    for (const [project, section] of projectSections) {
      if (section.open) openProjects.add(project);
      else openProjects.delete(project);
    }
  }
  projectSections.clear();
  for (const audio of libraryProjects.querySelectorAll("audio")) audio.pause();
  libraryProjects.replaceChildren();
  const query = librarySearch.value.trim().toLowerCase();
  renderedQuery = query;
  const groups = new Map();
  let count = 0;
  for (const recording of libraryRecordings) {
    const key = recording.project;
    const projectName = key ?? "Unfiled recordings";
    if (query && ![projectName, recording.name, recording.kind].some(
      value => value.toLowerCase().includes(query))) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(recording);
    count++;
  }
  const sorted = [...groups].sort(([a], [b]) =>
    a === null ? 1 : b === null ? -1 : a.localeCompare(b));
  for (const [project, entries] of sorted) {
    const section = libraryElement("details", undefined, "library-project");
    const summary = libraryElement("summary");
    summary.append(
      libraryElement("span", project ?? "Unfiled recordings", "library-project-name"),
      libraryElement("span", `${entries.length}`, "library-count")
    );
    section.append(summary);
    const content = libraryElement("div", undefined, "library-project-content");
    section.append(content);
    entries.sort((a,b) => a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind));
    let populated = false;
    const populate = () => {
      if (populated) return;
      populated = true;
      for (const recording of entries) content.append(renderRecording(recording));
    };
    section.open = Boolean(query) || openProjects.has(project);
    if (section.open) populate();
    section.addEventListener("toggle", () => {
      if (!section.isConnected) return;
      if (section.open) populate();
      else for (const audio of content.querySelectorAll("audio")) audio.pause();
    });
    projectSections.set(project, section);
    libraryProjects.append(section);
  }
  libraryStatus.textContent = query
    ? `${count} of ${libraryRecordings.length} recordings`
    : `${count} saved recordings · ${groups.size} folders`;
  if (!count) libraryStatus.textContent = query ? "No matching recordings." : "No saved recordings yet.";
}

async function refreshPikoLibrary() {
  libraryRefresh.disabled = true;
  librarySearch.disabled = true;
  libraryStatus.textContent = "Loading recordings…";
  try {
    libraryRecordings = await listPikoRecordings();
    renderPikoLibrary();
  } catch (error) {
    libraryStatus.textContent = error.message || "Unable to load recordings.";
  } finally {
    libraryRefresh.disabled = false;
    librarySearch.disabled = false;
  }
}
librarySearch.addEventListener("input", renderPikoLibrary);
libraryRefresh.addEventListener("click", refreshPikoLibrary);
refreshPikoLibrary();
