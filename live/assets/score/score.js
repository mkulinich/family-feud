import { lighting, moving } from "../stage.js";
import { $, connect, awake, notice } from "../link.js";
const role = location.pathname.split("/")[2],
  blue = role === "blue",
  id = new URLSearchParams(location.search).get("room")?.toUpperCase();
document.body.classList.toggle("blue", blue);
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
function fit() {
  const labels = [$("name"), $("score")];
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
  localStorage["feud-" + role] = id;
  const joining = $("screen").hidden;
  $("join").hidden = true;
  $("screen").hidden = false;
  const renamed = $("name").textContent !== s.name,
    scored = $("score").textContent !== String(s.score);
  if (renamed) $("name").textContent = s.name;
  if (scored) {
    $("score").textContent = s.score;
    if (moving() && !joining)
      $("score").animate(
        [
          { transform: "scale(.86)" },
          { transform: "scale(1.03)", offset: 0.56 },
          { transform: "scale(1)" },
        ],
        { duration: 550, easing: "ease-out" },
      );
  }
  $("round").textContent = s.poll
    ? "Audience survey"
    : s.phase === "fast"
      ? "Fast Money"
      : s.phase === "final" || !s.n
        ? "Family Feud"
        : "Round " + s.n;
  const active = !s.poll && s.active;
  document.body.classList.toggle("active", active);
  $("turn").textContent = s.poll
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
  if (joining || renamed || scored) fit();
}
if (id && /^[A-Z2-9]{8}$/.test(id)) {
  awake();
  connect(
    id,
    role,
    render,
    (msg) => ($("status").textContent = msg === "Live" ? "" : msg),
  );
}
window.addEventListener("resize", fit);
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.metaKey || e.ctrlKey) return;
  if (e.key.toLowerCase() === "r") location.href = "./";
  if (e.key.toLowerCase() === "f") {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
    awake();
  }
});
