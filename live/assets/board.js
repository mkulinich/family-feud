import { lighting, moving } from "./stage.js";
import { surveyTV, totals } from "./audience-tv.js";
import { $, esc, connect, send, awake, seconds, notice } from "./link.js";
import { enable, music, cue } from "./sound.js";
let state,
  locked = false,
  timers = [],
  flash,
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
function party() {
  if (!moving()) return;
  for (let i = 0; i < 36; i++) {
    const b = document.createElement("i");
    b.className = "confetti";
    b.style.cssText =
      "left:" +
      Math.random() * 100 +
      "%;background:" +
      ["#ffc24a", "#61bbff", "#ff4664", "#fff"][i % 4] +
      ";--drift:" +
      (Math.random() * 24 - 12) +
      "vw;animation-delay:" +
      Math.random() +
      "s";
    document.body.append(b);
    setTimeout(() => b.remove(), 4200);
  }
}
function banner(msg) {
  clearTimeout(toast);
  $("toast").textContent = msg;
  $("toast").hidden = false;
  toast = setTimeout(() => ($("toast").hidden = true), 1450);
}
function strike(n) {
  clearTimeout(flash);
  const el = $("strikes");
  el.hidden = true;
  void el.offsetHeight;
  el.setAttribute("aria-label", n + (n === 1 ? " X" : " Xs"));
  // SVG elements do not implement HTMLElement.hidden. Set the attribute.
  [...el.children].forEach((x, i) => x.toggleAttribute("hidden", i >= n));
  el.hidden = false;
  flash = setTimeout(() => (el.hidden = true), 1630);
}
function tile(i, a, empty = false) {
  const el = $("board").children[i],
    key = JSON.stringify([a, empty]);
  if (el.dataset.key === key) return;
  const flip =
    moving() && a && el.querySelector(".slot__num") && el.offsetWidth;
  if (flip) {
    const face = el.cloneNode(true),
      box = el.getBoundingClientRect();
    face.classList.add("outgoing-tile");
    Object.assign(face.style, {
      left: box.left + "px",
      top: box.top + "px",
      width: box.width + "px",
      height: box.height + "px",
    });
    document.body.append(face);
    setTimeout(() => face.remove(), 180);
  }
  el.dataset.key = key;
  el.className = "slot" + (empty ? " empty" : a ? " revealed" : "");
  if (flip) el.classList.add("turning");
  el.innerHTML = empty
    ? ""
    : a
      ? '<div class="slot__answer">' +
        esc(a[0]) +
        '</div><div class="slot__points">' +
        a[1] +
        "</div>"
      : '<div class="slot__num">' + (i + 1) + "</div>";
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
    if ($("total").textContent !== total) $("total").textContent = total;
  }
}
setInterval(clock, 120);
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
  locked = false;
  localStorage.feudTV = id;
  $("audio-gate").hidden = true;
  timers.forEach(clearTimeout);
  timers = [];
  $("toast").hidden = true;
  $("strikes").hidden = true;
  const p = s.phase,
    side = s.names[s.side],
    title = ["intro", "final"].includes(p);
  $("instructions").hidden = s.rules < 0;
  document
    .querySelectorAll(".instructions__page")
    .forEach((el, i) => el.classList.toggle("is-active", i === s.rules));
  $("instructions-page-num").textContent = s.rules + 1 + " / 4";
  $("money").hidden = !s.fast;
  if (s.fast) {
    $("grid").innerHTML = Array.from({ length: 5 }, (_, i) =>
      s.fast.rows
        .map((row) => {
          const a = row[i];
          return (
            "<div>" +
            (a ? esc(a[0]) + "<b>" + (a[1] ?? "") + "</b>" : "") +
            "</div>"
          );
        })
        .join(""),
    ).join("");
  }
  for (const [i, k] of ["left", "right"].entries()) {
    $("name-" + k).textContent = s.names[i].toUpperCase();
    $("num-" + k).textContent = s.scores[i];
    $("score-" + k).classList.toggle("active", s.side === i);
    const tally = $("tally-" + k);
    tally.hidden = !(
      (p === "play" && s.side === i) ||
      (p === "steal" && s.side !== i)
    );
    if (!tally.hidden) {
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
  $("title").innerHTML =
    p === "intro"
      ? '<div class="logo">FAMILY<br>FEUD</div><small>LET’S PLAY</small>'
      : esc(s.names[s.winner]) + "<small>CHAMPIONS</small>";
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
  $("question-text").textContent = title
    ? labels[p]
    : s.question || labels[p] || "Fast Money";
  $("brand").textContent = title
    ? "FAMILY FEUD"
    : (s.sudden ? "SUDDEN DEATH" : "ROUND " + s.n + "   ·   " + s.mult + "×") +
      "   ·   " +
      labels[p];
  $("pot").textContent = s.pot;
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
  clock(c);
  const strikes =
    c === "failed" || p === "face" || p === "choice" ? 1 : s.strikes || 1;
  const top = !!s.tiles[0] && !old?.tiles[0];
  cue(c, { top, strikes });
  if (c === "strike" || c === "failed") strike(strikes);
  if (c === "hit") banner(side + " buzzed first");
  if (c === "final" || c === "clear" || c === "win") party();
  if (p === "steal" && c === "strike")
    timers.push(setTimeout(() => banner(side + " can steal!"), 1640));
}
