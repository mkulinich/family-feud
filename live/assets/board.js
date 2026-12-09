import { accent, turn, onDisplayResize } from "./motion.js";
import { championshipHold } from "./impact.js";
import { lighting } from "./stage.js";
import { surveyTV, totals } from "./audience-tv.js";
import { $, esc, connect, send, awake, seconds, notice } from "./link.js";
import { enable, music, cue } from "./sound.js";
const rehearsal = new URLSearchParams(location.search).has("rehearse");
let state,
  painted,
  locked = false,
  timers = [],
  toast,
  id,
  joining = false;
$("code").value =
  new URLSearchParams(location.search).get("room") || localStorage.feudTV || "";
// Preview just the heading once the TV knows its room. Waiting screens
// do not count as connected TVs or receive game actions.
const defaultTitle = $("join-title").textContent;
let preview, retry;
function stopPreview() {
  clearTimeout(retry);
  const old = preview;
  preview = null;
  old?.close();
}
function previewTitle() {
  if (rehearsal) return;
  stopPreview();
  $("join-title").textContent = defaultTitle;
  const code = $("code").value.toUpperCase().replace(/\s/g, "");
  if (joining || !/^[A-Z2-9]{8}$/.test(code)) return;
  const url = new URL("room/" + code + "?role=title", location.href);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const ws = (preview = new WebSocket(url));
  ws.onmessage = ({ data }) => {
    if (preview === ws)
      $("join-title").textContent = JSON.parse(data).boardTitle || defaultTitle;
  };
  ws.onclose = () => {
    if (preview === ws) retry = setTimeout(previewTitle, 5000);
  };
}
$("code").addEventListener("input", previewTitle);
window.addEventListener("pagehide", stopPreview);
window.addEventListener("pageshow", previewTitle);
$("join").onsubmit = (e) => {
  e.preventDefault();
  const next = $("code").value.toUpperCase().replace(/\s/g, "");
  if (!/^[A-Z2-9]{8}$/.test(next))
    return notice("Enter the eight characters shown on the iPad.");
  if (joining) {
    location.search = "?room=" + next;
    return;
  }
  joining = true;
  stopPreview();
  id = next;
  enable($("track").files[0]).catch(() =>
    notice("Audio unavailable. Check the browser sound settings."),
  );
  awake();
  connect(
    id,
    "tv",
    render,
    (msg) => {
      $("status").textContent = msg === "Live" ? "" : msg;
      $("offline").textContent = state && msg !== "Live" ? msg : "";
    },
    undefined,
    totals,
  );
};
let testing = false;
$("test").onclick = () => {
  testing = !testing;
  $("test").textContent = testing ? "End button test" : "Test USB buttons";
  $("tested").textContent = testing
    ? "Press each buzzer. Red should send 1 and blue should send 2."
    : "";
};
$("code").onfocus = () => {
  if (testing) $("test").click();
};
document.addEventListener("keydown", (e) => {
  if (testing && !state && ["1", "2"].includes(e.key)) {
    e.preventDefault();
    $("tested").textContent =
      e.key === "1" ? "1 received · Red" : "2 received · Blue";
    return;
  }
  if (!state || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape" && !document.fullscreenElement) {
    location.href = "./";
    return;
  }
  if (e.key.toLowerCase() === "f") {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
    return;
  }
  if (
    $("survey").hidden &&
    !locked &&
    state.phase === "armed" &&
    ["1", "2"].includes(e.key)
  ) {
    e.preventDefault();
    locked = send("hit", +e.key - 1);
  }
});
// Only four announcements are possible for a given pair of teams.
// Prepare the lettering at output resolution between cues. Keep ordinary
// wrapping text for long names and browsers without canvas support.
const banners = new Map();
function prepareBanners() {
  banners.clear();
  if (!state) return;
  const style = getComputedStyle($("toast"));
  const font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
  const scale = Math.min(devicePixelRatio || 1, 4096 / Math.max(1, innerWidth));
  const height = Math.ceil(parseFloat(style.fontSize) * 1.22);
  for (const team of state.names)
    for (const suffix of [" buzzed first", " can steal!"]) {
      const msg = team + suffix;
      const canvas = document.createElement("canvas");
      const g = canvas.getContext("2d");
      if (!g) return;
      g.font = font;
      g.letterSpacing = style.letterSpacing;
      const text = msg.toUpperCase(),
        m = g.measureText(text);
      const width = Math.ceil(m.width + height * 0.14);
      if (width > innerWidth * 0.95 - innerHeight * 0.06) continue;
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      g.scale(scale, scale);
      g.font = font;
      g.letterSpacing = style.letterSpacing;
      g.fillStyle = style.color;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, width / 2, height / 2);
      canvas.textContent = msg;
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", msg);
      canvas.addEventListener("contextlost", () => {
        banners.delete(msg);
        if (canvas.isConnected) canvas.replaceWith(msg);
      });
      banners.set(msg, canvas);
    }
}
onDisplayResize(prepareBanners);
function banner(msg, delay = 0) {
  clearTimeout(toast);
  $("toast").replaceChildren(banners.get(msg) ?? msg);
  $("toast").style.animationDelay = delay + "ms";
  $("toast").hidden = false;
  toast = setTimeout(() => ($("toast").hidden = true), 1450 + delay);
}
function tile(i, a, empty = false) {
  const el = $("board").children[i],
    key = JSON.stringify([a, empty]);
  if (el.dataset.key === key) return;
  const flip =
    a &&
    el.firstElementChild?.querySelector(".slot__num") &&
    !el.classList.contains("revealed");
  el.dataset.key = key;
  el.classList.add("socket");
  const face = document.createElement("div");
  face.className = "slot" + (empty ? " empty" : a ? " revealed" : "");
  face.innerHTML = empty
    ? ""
    : a
      ? '<div class="slot__answer">' +
        esc(a[0]) +
        '</div><div class="slot__points">' +
        a[1] +
        "</div>"
      : '<div class="slot__num">' + (i + 1) + "</div>";
  turn(el, face, flip);
}
function money(f, previous) {
  for (let i = 0; i < 10; i++) {
    const k = i % 2,
      j = Math.floor(i / 2),
      a = f.rows[k][j],
      old = previous?.rows[k][j];
    let cell = $("grid").children[i];
    if (!cell) {
      cell = document.createElement("div");
      cell.className = "socket";
      $("grid").append(cell);
    }
    if (
      cell.firstChild &&
      JSON.stringify(old) === JSON.stringify(a) &&
      previous
    )
      continue;
    // Player one's column returns as context. Only turn the new answer.
    if (a && old && old[0] === a[0]) {
      const points = cell.querySelector("b");
      points.textContent = a[1] ?? "";
      if (a[1] != null) accent(points, "score");
      continue;
    }
    const face = document.createElement("div");
    face.className = "money-face";
    if (a)
      face.innerHTML =
        "<span>" + esc(a[0]) + "</span><b>" + (a[1] ?? "") + "</b>";
    turn(cell, face, !!previous && !!a && !old && k === f.player);
  }
}
for (let i = 0; i < 8; i++) $("board").append(document.createElement("div"));
function clock(upcoming) {
  if (!state) return;
  music(state, upcoming);
  const f = state.fast;
  if (f) {
    const shown = f.rows.flat().some(Boolean);
    const total = f.done
      ? (f.total >= 200 ? "YOU DID IT!  " : "FINAL SCORE  ") + f.total
      : shown
        ? "TOTAL   " + f.total + " / 200"
        : "PLAYER " + (f.player + 1) + "     ·     " + seconds(f) + " s";
    if ($("total").textContent !== total) {
      $("total").textContent = total;
      if (shown) accent($("total"), "score");
    }
  }
}
setInterval(clock, 120);
// A private question advance, audio adjustment or reconnect can arrive
// during a staggered reveal. Leave its timers and the steal banner intact.
function sameBoard({ volume, muted, music, motion, survey, ...board }, next) {
  return (
    survey?.display === next.survey?.display &&
    Object.keys(board).every(
      (key) => JSON.stringify(board[key]) === JSON.stringify(next[key]),
    )
  );
}
let pendingFinal;
function finishBoard() {
  if (!pendingFinal) return;
  clearTimeout(pendingFinal);
  pendingFinal = undefined;
  paintBoard(state, "final");
}
// A hidden tab dismisses the overlay. Its board must already be current
// when it becomes visible again, even if background timers are suspended.
document.addEventListener("visibilitychange", finishBoard);
function render({ s, cue: c, survey }) {
  // A title edit must not interrupt a reveal sequence, strike or music.
  if (c === "boardTitle" && state) {
    state.boardTitle = s.boardTitle;
    if (state.phase === "intro")
      $("question-text").textContent = s.boardTitle || defaultTitle;
    return;
  }
  surveyTV(survey);
  if (c === "audienceCode" && state) {
    state.survey = survey;
    return;
  }
  lighting({ ...s, phase: survey?.display ? "survey" : s.phase }, c);
  s.survey = survey;
  const old = state;
  state = s;
  if (!old || old.names.some((name, i) => name !== s.names[i]))
    prepareBanners();
  locked = false;
  if (old && !c && sameBoard(old, s)) {
    clock();
    return;
  }
  if (!old && !rehearsal) localStorage.feudTV = id;
  $("audio-gate").hidden = true;
  clearTimeout(pendingFinal);
  pendingFinal = undefined;
  timers.forEach(clearTimeout);
  timers = [];
  $("toast").hidden = true;
  clock(c);
  const strikes =
    c === "failed" || s.phase === "face" || s.phase === "choice"
      ? 1
      : s.strikes || 1;
  const top = !!s.tiles[0] && !old?.tiles[0];
  cue(c, { top, strikes });
  // The championship immediately covers the board. Build its resting
  // scoreboard during the hold, clear of the entrance. The room state,
  // sound and input remain live. A replacement cue cancels this timer
  // and compares against the last board actually drawn.
  if (
    c === "final" &&
    s.phase === "final" &&
    document.body.dataset.motion === "full" &&
    !document.hidden
  ) {
    pendingFinal = setTimeout(finishBoard, championshipHold);
  } else paintBoard(s, c);
}
function paintBoard(s, c) {
  const old = painted;
  painted = s;
  const p = s.phase,
    side = s.names[s.side],
    title = ["intro", "final"].includes(p);
  $("instructions").hidden = s.rules < 0;
  document
    .querySelectorAll(".instructions__page")
    .forEach((el, i) => el.classList.toggle("is-active", i === s.rules));
  if (old?.rules !== s.rules)
    $("instructions-page-num").textContent = s.rules + 1 + " / 4";
  $("money").hidden = !s.fast;
  if (s.fast) money(s.fast, old?.fast);
  else if (old?.fast) $("grid").replaceChildren();
  for (const [i, k] of ["left", "right"].entries()) {
    if (old?.names[i] !== s.names[i])
      $("name-" + k).textContent = s.names[i].toUpperCase();
    if (old?.scores[i] !== s.scores[i]) {
      $("num-" + k).textContent = s.scores[i];
      if (old) accent($("num-" + k), "score", c === "clear" ? 330 : 0);
    }
    $("score-" + k).classList.toggle("active", s.side === i);
    const tally = $("tally-" + k);
    tally.hidden = !(
      (p === "play" && s.side === i) ||
      (p === "steal" && s.side !== i)
    );
    if (
      !tally.hidden &&
      tally.getAttribute("aria-label") !== s.strikes + " of 3 strikes"
    ) {
      tally.setAttribute("aria-label", s.strikes + " of 3 strikes");
      tally.innerHTML = [1, 2, 3]
        .map((n) =>
          n <= s.strikes
            ? '<svg viewBox="0 0 100 104"><use href="#strike-mark"/></svg>'
            : '<svg class="unused" viewBox="0 0 100 104"></svg>',
        )
        .join("");
    }
  }
  $("title").hidden = !title;
  $("board").hidden = $("pot").hidden = title;
  if (
    title &&
    (old?.phase !== p || old?.names[s.winner] !== s.names[s.winner])
  ) {
    $("title").innerHTML =
      p === "intro"
        ? '<div class="logo">FAMILY<br>FEUD</div><small>LET’S PLAY</small>'
        : esc(s.names[s.winner]) + "<small>CHAMPIONS</small>";
    accent($("title"));
  }
  const labels = {
    intro: s.boardTitle || defaultTitle,
    ready: "Face-off",
    armed: "Buzzers live",
    face: side + " answers",
    choice: side + " · Play or pass?",
    play: side + " plays",
    steal: side + " · One chance to steal",
    won: side + " wins " + s.pot + " points",
    final: "We have a winner!",
  };
  const question = title ? labels[p] : s.question || labels[p] || "Fast Money";
  if ($("question-text").textContent !== question) {
    $("question-text").textContent = question;
    accent($("question-text"));
  }
  const brand = title
    ? "FAMILY FEUD"
    : (s.sudden ? "SUDDEN DEATH" : "ROUND " + s.n + "   ·   " + s.mult + "×") +
      "   ·   " +
      labels[p];
  if ($("brand").textContent !== brand) $("brand").textContent = brand;
  if (old?.pot !== s.pot) {
    $("pot").textContent = s.pot;
    if (s.pot) accent($("pot"), "score", 325);
  }
  let delay = 0;
  for (let i = 0; i < 8; i++) {
    if (c === "rest" && s.tiles[i] && !old?.tiles[i]) {
      timers.push(
        setTimeout(() => {
          tile(i, s.tiles[i]);
          cue("ding", { top: i === 0 });
        }, delay),
      );
      delay += 870;
    } else tile(i, s.tiles[i], i >= s.tiles.length);
  }
  if (c === "hit") banner(side + " buzzed first");
  if (p === "steal" && c === "strike") {
    // Prepare the banner during the hold, after the moving wings leave.
    // Bring it up under the outgoing marks without doing layout at the cut.
    const message = side + " can steal!";
    if (document.body.dataset.motion === "full")
      timers.push(setTimeout(() => banner(message, 680), 720));
    else timers.push(setTimeout(() => banner(message), 1640));
  }
}

if (rehearsal)
  import("./rehearsal.js").then(({ setup }) => setup("tv", render, enable));
