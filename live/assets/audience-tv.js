import { qrcode } from "./qr.js";
import { $, now } from "./link.js";
import { voteURL, timeLeft } from "./survey.js";
let current, code;
export function totals(t) {
  $("voted").textContent =
    t.people + " participating   ·   " + t.answers + " submitted";
}
export function surveyTV(p) {
  current = p;
  $("survey").hidden = !p?.display;
  if (!p?.display) return;
  if (code !== p.code) {
    code = p.code;
    const qr = qrcode(0, "M");
    qr.addData(voteURL(code, p.customCode));
    qr.make();
    $("qr").innerHTML = qr.createSvgTag({
      cellSize: 10,
      margin: 40,
      scalable: true,
    });
    $("publicCode").textContent = code;
    $("publicCode").style.fontSize = Math.min(6, 42 / code.length) + "vh";
  }
  const open = p.phase === "open",
    closed = p.phase === "review";
  $("surveyTitle").textContent = closed
    ? "Answers are in!"
    : p.prompt ||
      (open
        ? p.size === 1
          ? "Send your answer"
          : "Answer " + p.size + " questions"
        : "Join the audience");
  $("surveyTitle").classList.toggle(
    "long",
    $("surveyTitle").textContent.length > 48,
  );
  $("surveyHelp").textContent = closed
    ? "The host is preparing the board."
    : open
      ? "Scan to answer on your phone."
      : "Scan now. Questions will appear on your phone.";
  $("voted").hidden = !open && !closed;
  totals(p.totals);
  tick();
}
function tick() {
  const deadline =
    current?.display && current.phase === "open"
      ? timeLeft(current.until, now())
      : "";
  if ($("deadline").textContent !== deadline)
    $("deadline").textContent = deadline;
}
setInterval(tick, 250);
