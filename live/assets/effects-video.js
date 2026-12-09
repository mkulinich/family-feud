// A television can decode one H.264 picture in hardware while its browser
// composites just the score and lettering. Never wait for media to play a cue.
const tv =
  /smart[- ]?tv|tizen|web[o0]s|hbbtv|viera|hisense|vidaa|roku|android tv|googletv|google tv|bravia|netcast|aft\w+ build|silk\/|firetv|crkey/i.test(
    navigator.userAgent,
  );
const pathRole = location.pathname.match(/\/(red|blue)\//)?.[1];
const testRole =
  location.pathname.endsWith("/listen/display.html") &&
  new URLSearchParams(location.search).get("screen");
const role =
  pathRole || (["red", "blue"].includes(testRole) ? testRole : "board");
const setting = "feudEffects-" + role;
const selector = document.querySelector("#effects");
const status = document.querySelector("#effects-status");
const keys = ["strike1", "strike2", "strike3", "win", "failed", "final"];
const clips = new Map();
// A TV that failed to start a particular clip should not repeat the same
// visible stall on every strike. Manual selections can still retry it.
const failedAutoClips = new Set();
let automatic = false;
let downloads,
  active,
  generation = 0,
  description = "Browser layers";
export let playbackReport = "";
let measuring = false;
export function measurePlayback(on) {
  measuring = on;
}

function report(message) {
  playbackReport = message;
  if (status) status.textContent = message;
}
function readiness() {
  const ready = [...clips.values()].filter(
    (v) =>
      v.readyState >= 2 && !v.error && !failedAutoClips.has(v.dataset.clip),
  ).length;
  return (
    description +
    (clips.size
      ? " · " +
        ready +
        "/" +
        keys.length +
        " ready" +
        (ready < keys.length ? " · others use browser layers" : "")
      : "")
  );
}
async function resolution(mode) {
  if (mode === "hd") return 1080;
  if (mode === "uhd") return 2160;
  if (
    innerWidth * devicePixelRatio <= 1920 &&
    innerHeight * devicePixelRatio <= 1080
  )
    return 1080;
  try {
    const info = await navigator.mediaCapabilities.decodingInfo({
      type: "file",
      video: {
        contentType: 'video/mp4; codecs="avc1.640034"',
        width: 3840,
        height: 2160,
        bitrate: 32000000,
        framerate: 60,
      },
    });
    if (info.supported && info.smooth && info.powerEfficient) return 2160;
  } catch {}
  return 1080;
}
// Native preload may stop after the first few frames, especially for the
// longer championship clip. Keep the whole file local for the room lifetime.
async function prepare(v, url, signal) {
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error("Clip unavailable");
    const data = await response.blob();
    if (signal.aborted) return;
    v.src = URL.createObjectURL(data);
  } catch {
    if (!signal.aborted) v.src = url;
  }
}
function release() {
  downloads?.abort();
  for (const v of clips.values()) {
    v.onloadeddata = v.onerror = null;
    if (v.src.startsWith("blob:")) URL.revokeObjectURL(v.src);
    v.removeAttribute("src");
    v.load();
    v.remove();
  }
  clips.clear();
}
export function setupPlayback(plates) {
  let saved;
  try {
    saved = localStorage.getItem(setting);
  } catch {}
  const query = new URLSearchParams(location.search).get("effects");
  const choice = query || saved;
  const mode = ["auto", "layers", "video", "hd", "uhd"].includes(choice)
    ? choice
    : "auto";
  if (selector) {
    selector.value = mode;
    selector.onchange = () => {
      try {
        localStorage.setItem(setting, selector.value);
      } catch {}
      const url = new URL(location.href);
      url.searchParams.set("effects", selector.value);
      history.replaceState(null, "", url);
      configure(selector.value);
    };
  }
  if (query)
    try {
      localStorage.setItem(setting, mode);
    } catch {}
  async function configure(mode) {
    const id = ++generation;
    active?.fail();
    failedAutoClips.clear();
    automatic = mode === "auto";
    release();
    description = "Browser layers";
    if (mode === "layers" || (mode === "auto" && !tv))
      return report(description);
    if (
      !document
        .createElement("video")
        .canPlayType('video/mp4; codecs="avc1.64002A"')
    )
      return report("H.264 unavailable · browser layers");
    const h = await resolution(mode);
    if (id !== generation) return;
    downloads = new AbortController();
    description = h + "p60 video";
    for (const key of keys) {
      const v = document.createElement("video");
      v.hidden = v.muted = v.defaultMuted = v.playsInline = true;
      v.setAttribute("aria-hidden", "true");
      v.preload = "auto";
      v.disablePictureInPicture = true;
      v.onloadeddata = v.onerror = () => {
        if (!active) report(readiness());
      };
      v.dataset.clip = key;
      const url = new URL("./show/" + key + "-" + h + ".mp4", import.meta.url)
        .href;
      prepare(v, url, downloads.signal);
      clips.set(key, v);
      plates[Number(key === "win" || key === "final")].append(v);
    }
    report(readiness());
  }
  configure(mode);
}
export function stopPlayback() {
  active?.stop();
}
// Each invocation owns its listeners. A rejected play from an interrupted
// strike must never replace a newer win, undo or reduced-motion setting.
export function playEffect(root, key, elapsed, duration, recover) {
  const v = clips.get(key);
  if (!v || v.readyState < 2 || v.error || failedAutoClips.has(key)) {
    document.dispatchEvent(
      new CustomEvent("feud-playback", {
        detail: { key, height: 0, total: 0, dropped: null },
      }),
    );
    report(readiness() + (v ? " · " + key + " used layers" : ""));
    return false;
  }
  const start = performance.now() - elapsed;
  const before = v.getVideoPlaybackQuality?.();
  // Some WebKit versions reset their counters on replay. Discard an
  // ambiguous delta instead of showing a negative or misleading count.
  let reset = false;
  function checkCounters() {
    const q = v.getVideoPlaybackQuality?.();
    if (
      q &&
      before &&
      (q.totalVideoFrames < before.totalVideoFrames ||
        q.droppedVideoFrames < before.droppedVideoFrames)
    )
      reset = true;
  }
  v.addEventListener("playing", checkCounters);
  // Sample only while the operator runs diagnostics. A late JS callback
  // can span multiple submitted frames, so label this as a sample gap.
  let callback,
    lastTime,
    firstFrame = 0,
    peak = 0;
  function sample(_, frame) {
    if (active?.stop !== stop || !measuring) return;
    if (lastTime === undefined)
      firstFrame = Math.max(0, Math.round(performance.now() - start));
    if (lastTime !== undefined)
      peak = Math.max(peak, (frame.mediaTime - lastTime) * 1000);
    lastTime = frame.mediaTime;
    callback = v.requestVideoFrameCallback(sample);
  }
  let watchdog;
  function stop() {
    if (active?.stop !== stop) return;
    active = null;
    clearInterval(watchdog);
    if (callback !== undefined) v.cancelVideoFrameCallback?.(callback);
    v.removeEventListener("error", fail);
    v.removeEventListener("pause", paused);
    v.removeEventListener("playing", checkCounters);
    checkCounters();
    const q = reset ? null : v.getVideoPlaybackQuality?.();
    const dropped =
      q && before ? q.droppedVideoFrames - before.droppedVideoFrames : null;
    const total =
      q && before ? q.totalVideoFrames - before.totalVideoFrames : 0;
    const message =
      description +
      " · " +
      key +
      (total
        ? " · " + dropped + "/" + total + " dropped"
        : " · frame count unavailable");
    report(message);
    document.dispatchEvent(
      new CustomEvent("feud-playback", {
        detail: {
          key,
          height: v.videoHeight,
          total,
          dropped,
          firstFrame,
          sampleGap: Math.round(peak),
        },
      }),
    );
    delete root.dataset.video;
    v.hidden = true;
    v.pause();
    if (v.readyState) v.currentTime = 0;
  }
  function fail() {
    if (active?.stop !== stop) return;
    if (automatic) failedAutoClips.add(key);
    stop();
    document.dispatchEvent(
      new CustomEvent("feud-playback", {
        detail: { key, height: 0, total: 0, dropped: null },
      }),
    );
    recover(performance.now() - start);
    report(key + " · continued with browser layers");
  }
  function paused() {
    if (!v.ended && v.paused) fail();
  }
  active = { stop, fail };
  root.dataset.video = key;
  v.hidden = false;
  report(description + " · " + key);
  v.addEventListener("error", fail);
  v.addEventListener("pause", paused);
  try {
    if (elapsed > 30 || v.currentTime > 0.03) v.currentTime = elapsed / 1000;
    // Catch denied autoplay, decoder exhaustion and a frozen network stream.
    // The game clock and audio stay authoritative even after a handoff.
    watchdog = setInterval(() => {
      const t = performance.now() - start;
      if (t < duration - 50 && t - v.currentTime * 1000 > 175) fail();
    }, 70);
    if (measuring) callback = v.requestVideoFrameCallback?.(sample);
    v.play()?.catch(fail);
  } catch {
    stop();
    return false;
  }
  return true;
}
