import { awake } from "./link.js";
import { ready } from "./impact.js";
import { measurePlayback } from "./effects-video.js";

export function setup(role, render, enable) {
  const tv = role === "tv",
    names = { tv: "Main TV", red: "Red monitor", blue: "Blue monitor" };
  const base = new URL("/familyfeud/", location.origin);
  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = new URL("rehearsal.css", base);
  document.head.append(style);
  const panel = document.createElement("section");
  panel.id = "rehearsal";
  panel.innerHTML =
    "<h1>" +
    names[role] +
    ' rehearsal</h1><p id="check-help"></p><strong></strong><form><label>Rehearsal number<input inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off"></label><button>Connect monitor</button></form><p id="check-status" role="status"></p><button id="begin-check" disabled>Run all three screens</button><div id="check-results" aria-live="polite"></div><p>Each screen shares timing results with the other two for this rehearsal. Only the TV plays sound. Watch the screens too. Browser timing cannot measure panel output.</p><a href="' +
    new URL("listen/check.html", base) +
    '">Choose another screen</a>';
  const get = (s) => panel.querySelector(s),
    form = get("form"),
    button = get("#begin-check"),
    status = get("#check-status"),
    results = get("#check-results");
  panel.insertBefore(document.querySelector(".effects-choice"), status);
  const stop = document.createElement("button");
  stop.id = "leave-check";
  stop.textContent = "Stop rehearsal";
  stop.hidden = true;
  document.body.append(panel, stop);
  document.querySelector("#join").hidden = true;
  document.querySelector("#audio-gate")?.setAttribute("hidden", "");
  get("#check-help").textContent = tv
    ? "Open kulinich.tech/familyfeud/check on both monitors. Choose each monitor’s color and enter this number."
    : "Enter the six digits shown on the main TV.";
  form.hidden = tv;
  button.hidden = !tv;
  let ws,
    offset = 0,
    best = Infinity,
    heartbeat,
    active,
    frame,
    last,
    group = "",
    timers = [],
    connected = [],
    running = false,
    preparing = false;
  const send = (m) => {
    if (ws?.readyState === 1) ws.send(JSON.stringify(m));
  };
  function update() {
    button.disabled =
      preparing || running || connected.length !== 3 || !Number.isFinite(best);
    status.textContent = running
      ? "Rehearsal in progress…"
      : connected.length === 3
        ? "All three connected. " +
          (tv ? "Start when ready." : "Waiting for the TV.")
        : "Connected · " + connected.map((r) => names[r]).join(", ");
  }
  function cancel() {
    timers.forEach(clearTimeout);
    timers = [];
    cancelAnimationFrame(frame);
    measurePlayback(false);
    const old = active;
    active = null;
    if (old)
      render({
        ...old.initial,
        cue: "undo",
        s: { ...old.initial.s, music: "off", muted: true },
      });
    panel.hidden = false;
    stop.hidden = true;
    group = "";
    last = 0;
  }
  function sample(t) {
    if (!active) return;
    if (last && group)
      active.stats[group] = Math.max(active.stats[group], t - last);
    last = t;
    frame = requestAnimationFrame(sample);
  }
  document.addEventListener("feud-playback", ({ detail: r }) => {
    if (!active) return;
    const stats = active.stats;
    if (r.height) {
      stats.clips++;
      stats.resolution = r.height;
      stats.firstFrame = Math.max(stats.firstFrame, r.firstFrame || 0);
      stats.drops += r.dropped || 0;
      stats.frames += r.total || 0;
      stats.videoGap = Math.max(stats.videoGap, r.sampleGap || 0);
    } else if (document.querySelector("video")) stats.fallback++;
  });
  function begin({ run, start, steps, duration }) {
    cancel();
    results.replaceChildren();
    running = true;
    const stats = {
      firstFrame: 0,
      resolution: 0,
      width: innerWidth * devicePixelRatio,
      height: innerHeight * devicePixelRatio,
      flip: 0,
      strike: 0,
      win: 0,
      drops: 0,
      frames: 0,
      videoGap: 0,
      fallback: 0,
      late: 0,
      clips: 0,
      still: 0,
    };
    active = { initial: steps[0].frame, stats };
    status.textContent = "Starting together…";
    stop.hidden = false;
    const zero = start - offset;
    function at(ms, f) {
      timers.push(setTimeout(f, Math.max(0, zero + ms - performance.now())));
    }
    for (const step of steps)
      at(step.at, () => {
        if (!active) return;
        if (!step.at) {
          panel.hidden = true;
          measurePlayback(true);
          frame = requestAnimationFrame(sample);
        }
        stats.late = Math.max(stats.late, performance.now() - zero - step.at);
        group =
          {
            ding: "flip",
            turn: "flip",
            strike: "strike",
            clear: "win",
            failed: "win",
            final: "win",
          }[step.frame.cue] || "";
        render(step.frame);
        stats.still = Number(document.body.dataset.motion !== "full");
      });
    at(duration, () => {
      cancel();
      send({ type: "result", run, ...stats });
      button.textContent = "Run again";
    });
  }
  function show(r) {
    const card = document.createElement("article");
    const title = document.createElement("h2");
    title.textContent = names[r.role] + " · " + r.width + " × " + r.height;
    card.append(title);
    const lines = [
      r.still
        ? "Reduced motion was active"
        : r.clips
          ? r.resolution + "p · " + r.clips + " video cues"
          : "Browser animation",
      "Longest browser gaps in ms",
      "Reveal " + r.flip + " · Strikes " + r.strike + " · Wins " + r.win,
      "Largest scheduling delay · " + r.late + " ms",
    ];
    if (r.clips)
      lines.push(
        (r.frames
          ? r.drops + " / " + r.frames + " reported frames dropped"
          : "Drop count unavailable") +
          (r.videoGap ? " · " + r.videoGap + " ms peak video sample gap" : ""),
      );
    if (r.firstFrame)
      lines.push("First video callback within " + r.firstFrame + " ms");
    if (r.fallback) lines.push(r.fallback + " cues used the browser fallback");
    if (
      !r.still &&
      (r.fallback ||
        r.videoGap > 42 ||
        r.firstFrame > 100 ||
        Math.max(r.flip, r.strike, r.win) > 42)
    ) {
      lines.push(
        r.resolution === 2160
          ? "Compare with 1080p60 on this screen."
          : r.clips || r.fallback
            ? "Compare with Browser animation on this screen."
            : "Compare with 1080p60 on this screen.",
      );
    }
    for (const line of lines) {
      const p = document.createElement("p");
      p.textContent = line;
      card.append(p);
    }
    card.style.order = ["tv", "red", "blue"].indexOf(r.role);
    results.append(card);
    if (results.children.length === 3)
      results.scrollIntoView({ block: "nearest" });
  }
  function connect(code) {
    if (ws) ws.close();
    best = Infinity;
    connected = [];
    running = false;
    results.replaceChildren();
    clearInterval(heartbeat);
    form.querySelector("button").disabled = true;
    status.textContent = "Connecting…";
    const url = new URL("check/" + code + "?role=" + role, base);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const socket = (ws = new WebSocket(url));
    const ping = () => send({ type: "ping", sent: performance.now() });
    socket.onopen = () => {
      if (socket !== ws) return;
      form.hidden = true;
      get("strong").textContent = code;
      ping();
      setTimeout(() => {
        if (socket === ws) ping();
      }, 150);
      setTimeout(() => {
        if (socket === ws) ping();
      }, 450);
      heartbeat = setInterval(ping, 10000);
    };
    socket.onmessage = ({ data }) => {
      if (socket !== ws) return;
      const m = JSON.parse(data);
      if (m.type === "time") {
        const now = performance.now(),
          rt = now - m.sent;
        if (!Number.isFinite(best)) send({ type: "ready" });
        if (rt < best) {
          best = rt;
          offset = m.now - (m.sent + now) / 2;
        }
        if (!running) update();
      }
      if (m.type === "status") {
        connected = m.roles;
        running = m.running;
        update();
      }
      if (m.type === "start") {
        if (document.hidden) send({ type: "cancel" });
        else begin(m);
      }
      if (m.type === "cancel") {
        cancel();
        results.replaceChildren();
      }
      if (m.type === "result") show(m);
    };
    socket.onclose = () => {
      if (socket !== ws) return;
      clearInterval(heartbeat);
      cancel();
      connected = [];
      running = false;
      button.disabled = true;
      form.hidden = tv;
      form.querySelector("button").disabled = false;
      status.textContent = tv
        ? "Connection closed. Reload to get a new number."
        : "Check the TV number and reconnect. Only one monitor of each color can join.";
    };
  }
  stop.onclick = () => send({ type: "cancel" });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && active) {
      send({ type: "cancel" });
      cancel();
    }
  });
  window.addEventListener("pagehide", () => {
    clearInterval(heartbeat);
    ws?.close();
  });
  form.onsubmit = (e) => {
    e.preventDefault();
    awake();
    connect(get("input").value);
  };
  button.onclick = async () => {
    preparing = true;
    button.disabled = true;
    status.textContent = "Preparing sound and artwork…";
    awake();
    try {
      await Promise.all([ready, enable()]);
      preparing = false;
      if (connected.length === 3 && !running) send({ type: "start" });
    } catch {
      preparing = false;
      update();
      status.textContent =
        "Could not start audio. Reload the TV and try again.";
    }
  };
  if (tv)
    connect(
      String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)),
    );
}
