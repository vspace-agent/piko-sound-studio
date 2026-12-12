
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const recorder = window.PikoPerformanceRecording;
  const dialog = $("performancePublication");
  const record = $("performanceRecord");
  const stop = $("performanceStop");
  const review = $("performanceReview");
  const publish = $("performancePublish");
  const approval = $("performanceApproval");
  const playlist = $("performancePlaylist");
  const status = $("performancePublicationStatus");
  const preview = $("performancePreview");
  const destinations = $("performanceDestinations");
  const check = $("performanceCheck");
  const reconcile = $("performanceReconcile");
  let cloudStatus = null;
  const discard = $("performanceDiscard");
  const referenceKey = "piko-performance-publication-reference-v1";
  const savedReference = localStorage.getItem(referenceKey) || "";
  let url = null, busy = false,
      runId = /^[a-f0-9]{32}$/.test(savedReference) ? savedReference : null,
      submitted = !!runId;

  function preserveReference(value) {
    if (!/^[a-f0-9]{32}$/.test(value))
      throw new Error("Invalid publication reference.");
    localStorage.setItem(referenceKey, value);
    runId = value;
  }

  // Deployment must provide the verified HTTPS ingestion endpoint.
  const endpoint = "https://piko-performance-ingestion-ne47r3hq3a-uc.a.run.app";

  function token() {
    const value = localStorage.getItem("piko-device-token") || "";
    if (!/^[a-f0-9]{64}$/.test(value))
      throw new Error("Authorize this Piko device before publishing.");
    return value;
  }

  async function api(path, method="GET", body, binary=false) {
    if (!endpoint) throw new Error("Cloud publication is not deployed yet.");
    const headers = {Authorization: "Bearer " + token()};
    if (body !== undefined)
      headers["Content-Type"] = binary ? "application/octet-stream" : "application/json";
    const response = await fetch(endpoint + path, {
      method, headers, cache:"no-store",
      body: body === undefined ? undefined : binary ? body : JSON.stringify(body)
    });
    if (!response.ok) throw new Error("Cloud request failed (" + response.status + ").");
    return response.json();
  }

  function update() {
    publish.disabled = busy || submitted || !!runId || !approval.checked ||
      !playlist.value || !recorder.current() ||
      !$("performanceTitle").value.trim() ||
      !$("performanceDescription").value.trim();
    discard.disabled = busy;
    destinations.disabled = busy || submitted || !!runId;
    $("performanceClose").disabled = busy;
    check.disabled = busy;
    check.hidden = !runId;
    reconcile.hidden = !runId || cloudStatus !== "video_id_saved";
    reconcile.disabled = busy;
    record.disabled = busy || !!runId || !recorder.supported() ||
      !!recorder.current() ||
      ["starting","recording"].includes(recorder.state());
    review.hidden = !runId && !recorder.current();
    review.textContent = runId ? "Publication status" : "Review";
    discard.textContent = runId ? "Forget publication reference" : "Discard recording";
    for (const id of ["performanceTitle","performanceDescription","performanceApproval"])
      $(id).disabled = busy || !!runId;
    playlist.disabled = busy || !!runId || playlist.options.length < 2;
  }

  function releasePreview() {
    preview.pause();
    preview.removeAttribute("src");
    preview.load();
    if (url) URL.revokeObjectURL(url);
    url = null;
  }

  function openReview() {
    const media = recorder.current();
    if (!media) {
      if (!runId) return;
      preview.hidden = true;
      $("performanceMediaInfo").textContent =
        "Saved publication reference. Recording bytes are not retained.";
      if (!dialog.open) dialog.showModal();
      update();
      return;
    }
    preview.hidden = false;
    if (!url) {
      url = URL.createObjectURL(media.blob);
      preview.src = url;
    }
    $("performanceMediaInfo").textContent =
      (media.durationMs/1000).toFixed(1) + " s · " +
      media.width + " × " + media.height + " · " +
      (media.blob.size/1048576).toFixed(2) + " MiB";
    if (!dialog.open) dialog.showModal();
    update();
  }

  if (!recorder || !recorder.supported()) {
    record.disabled = true;
    $("performanceRecordingStatus").textContent = "Recording unavailable in this browser.";
    if (!recorder) return;
  }

  record.addEventListener("click", () => {
    if (record.disabled || runId) return;
    record.disabled = true;
    stop.hidden = false;
    $("performanceRecordingStatus").textContent = "Recording…";
    recorder.start().then(() => {
      stop.hidden = true;
      review.hidden = false;
      $("performanceRecordingStatus").textContent = "Recording ready";
      openReview();
    }).catch(error => {
      stop.hidden = true;
      $("performanceRecordingStatus").textContent = error.message;
      update();
    });
  });

  stop.addEventListener("click", () => {
    if (recorder.state() === "recording") recorder.stop().catch(() => {});
  });

  review.addEventListener("click", openReview);
  $("performanceClose").addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => {
    if (busy) event.preventDefault();
  });

  discard.addEventListener("click", () => {
    if (busy) return;
    if (runId && !window.confirm(
      "Forget this publication reference? This does not cancel cloud publication or delete a YouTube video."
    )) return;
    localStorage.removeItem(referenceKey);
    releasePreview();
    recorder.discard();
    runId = null;
    cloudStatus = null;
    submitted = false;
    approval.checked = false;
    status.textContent = "";
    review.hidden = true;
    $("performanceRecordingStatus").textContent = "";
    dialog.close();
    update();
  });

  destinations.addEventListener("click", async () => {
    busy = true;
    update();
    try {
      const channel = await api("/destinations");
      playlist.replaceChildren(new Option("Select playlist", ""));
      for (const item of channel.playlists)
        playlist.add(new Option(item.title, item.id));
      status.textContent = "Destination channel: " + channel.title;
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      update();
    }
  });

  dialog.addEventListener("input", update);
  dialog.addEventListener("change", update);

  publish.addEventListener("click", async () => {
    if (publish.disabled) return;
    const media = recorder.current();
    const metadata = {
      approved: approval.checked,
      title: $("performanceTitle").value.trim(),
      description: $("performanceDescription").value.trim(),
      playlist_id: playlist.value
    };
    busy = true;
    update();
    try {
      const session = await api("/performances", "POST", {
        size: media.blob.size,
        media_type: media.blob.type.split(";")[0]
      });
      preserveReference(session.run_id);
      const chunk = session.chunk_bytes;
      if (!Number.isInteger(chunk) || chunk <= 0 || chunk > 8388608)
        throw new Error("Invalid cloud upload configuration.");
      for (let offset=0,index=0; offset<media.blob.size; offset+=chunk,index++) {
        status.textContent = "Uploading recording · " +
          Math.floor(offset/media.blob.size*100) + "%";
        await api("/performances/"+runId+"/chunks/"+index, "PUT",
          media.blob.slice(offset,offset+chunk), true);
      }
      status.textContent = "Submitting approved publication…";
      await api("/performances/"+runId+"/publish", "POST", metadata);
      submitted = true;
      status.textContent = "Submitted. Use Check status to verify publication.";
    } catch (error) {
      status.textContent = error.message +
        (runId ? " Submission interrupted. Check status before taking further action." : "");
    } finally {
      busy = false;
      update();
    }
  });

  check.addEventListener("click", async () => {
    if (!runId || busy) return;
    busy = true;
    update();
    try {
      const result = await api("/performances/"+runId);
      cloudStatus = result.status;
      status.textContent = result.status === "published_verified"
        ? "Published and verified · " + result.video_id
        : "Cloud status: " + result.status +
          (result.video_id ? " · " + result.video_id : "");
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      update();
    }
  });

  reconcile.addEventListener("click", async () => {
    if (!runId || busy || cloudStatus !== "video_id_saved") return;
    busy = true;
    update();
    try {
      const result = await api("/performances/"+runId+"/reconcile", "POST");
      cloudStatus = result.status;
      status.textContent = result.status === "published_verified"
        ? "Published and verified · " + result.video_id
        : "Verification submitted. Use Check status after processing.";
    } catch (error) {
      cloudStatus = null;
      status.textContent = error.message + " Check status before further action.";
    } finally {
      busy = false;
      update();
    }
  });

  if (runId) {
    status.textContent = "Saved publication reference. Use Check status.";
    $("performanceRecordingStatus").textContent = "Publication reference saved";
  }
  update();
})();
