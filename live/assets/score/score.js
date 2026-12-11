import { accent } from "../motion.js";
import { lighting } from "../stage.js";
import { $, connect, awake, notice } from "../link.js";
const rehearsal = new URLSearchParams(location.search).has("rehearse");
const page = location.pathname.split("/")[2],
  role = { score1: "red", score2: "blue" }[page] ?? page,
  blue = role === "blue",
  id = new URLSearchParams(location.search).get("room")?.toUpperCase();
document.body.classList.toggle("blue", blue);
$("test-effects").href += "?screen=" + role;
document.title = (blue ? "Blue" : "Red") + " · Family Feud";
$("which").textContent = blue ? "BLUE · TEAM 2" : "RED · TEAM 1";
$("code").value = localStorage["feud-" + role] || "";
$("join").onsubmit = (e) => {
  e.preventDefault();
  const value = $("code").value.trim().toUpperCase();
  if (!/^[A-Z2-9]{8}$/.test(value))
    return notice("Enter the eight-character TV room code.");
  location.search = "?room=" + value;
};
function fit(labels) {
  for (const el of labels) el.style.fontSize = "";
  const sizes = labels.map((el) => {
    const factor = Math.min(1, el.clientWidth / el.scrollWidth);
    return factor < 1
      ? parseFloat(getComputedStyle(el).fontSize) * factor * 0.98 + "px"
      : "";
  });
  labels.forEach((el, i) => (el.style.fontSize = sizes[i]));
}
function render({ s, cue }) {
  lighting({ ...s, phase: s.poll ? "survey" : s.phase }, cue);
  const joining = $("screen").hidden;
  if (joining && !rehearsal) localStorage["feud-" + role] = id;
  $("join").hidden = true;
  $("screen").hidden = false;
  const renamed = $("name").textContent !== s.name,
    scored = $("score").textContent !== String(s.score);
  if (renamed) $("name").textContent = s.name;
  if (scored) {
    $("score").textContent = s.score;
    if (!joining) accent($("score"), "score", cue === "clear" ? 330 : 0);
  }
  const round = s.poll
    ? "Audience survey"
    : s.phase === "fast"
      ? "Fast Money"
      : s.phase === "final" || !s.n
        ? "Family Feud"
        : "Round " + s.n;
  if ($("round").textContent !== round) $("round").textContent = round;
  const active = !s.poll && s.active;
  document.body.classList.toggle("active", active);
  const turn = s.poll
    ? "Get ready"
    : s.phase === "armed"
      ? "Buzzers live"
      : active
        ? {
            face: "Your answer",
            choice: "Play or pass?",
            play: "In play " + "×".repeat(s.strikes),
            steal: "Chance to steal",
            won: "Round winner",
            final: "Champions",
          }[s.phase] || "Team score"
        : s.phase === "steal"
          ? "Struck out ×××"
          : s.phase === "ready"
            ? "Face-off"
            : "Team score";
  if (turn !== $("turn").textContent) {
    $("turn").textContent = turn;
    accent($("turn"));
  }
  const changed = [];
  if (joining || renamed) changed.push($("name"));
  if (joining || scored) changed.push($("score"));
  if (changed.length) fit(changed);
}
if (rehearsal)
  import("../rehearsal.js").then(({ setup }) => setup(role, render));
else if (id && /^[A-Z2-9]{8}$/.test(id)) {
  awake();
  connect(
    id,
    role,
    render,
    (msg) => ($("status").textContent = msg === "Live" ? "" : msg),
  );
}
window.addEventListener("resize", () => fit([$("name"), $("score")]));
document.addEventListener("keydown", (e) => {
  if (e.target.matches("input,select") || e.metaKey || e.ctrlKey) return;
  if (e.key.toLowerCase() === "r") location.href = "./";
  if (e.key.toLowerCase() === "f") {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
    awake();
  }
});
