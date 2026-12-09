import { accent } from "./motion.js";
import { qrcode } from "./qr.js";
import { $, now } from "./link.js";
import { voteURL, timeLeft } from "./survey.js";
let current, code;
function setText(id, value) {
  const el = $(id);
  if (el.textContent !== value) el.textContent = value;
}
export function totals(t) {
  setText(
    "voted",
    t.people + " participating   ·   " + t.answers + " submitted",
  );
}
export function surveyTV(p) {
  const changed = !current?.display || current.phase !== p?.phase;
  current = p;
  $("survey").hidden = !p?.display;
  // Prepare the vector QR when the room pairs, before its on-air entrance.
  if (p?.code && code !== p.code) {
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
  if (!p?.display) return;
  const open = p.phase === "open",
    closed = p.phase === "review";
  setText(
    "surveyTitle",
    closed
      ? "Answers are in!"
      : p.prompt ||
          (open
            ? p.size === 1
              ? "Send your answer"
              : "Answer " + p.size + " questions"
            : "Join the audience"),
  );
  $("surveyTitle").classList.toggle(
    "long",
    $("surveyTitle").textContent.length > 48,
  );
  setText(
    "surveyHelp",
    closed
      ? "The host is preparing the board."
      : open
        ? "Scan to answer on your phone."
        : "Scan now. Questions will appear on your phone.",
  );
  $("voted").hidden = !open && !closed;
  if (changed) accent($("surveyTitle"));
  totals(p.totals);
  tick();
}
function tick() {
  const deadline =
    current?.display && current.phase === "open"
      ? timeLeft(current.until, now())
      : "";
  setText("deadline", deadline);
}
setInterval(tick, 250);
