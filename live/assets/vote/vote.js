import { $, esc, connect, send, now, awake, notice } from "../link.js";
import { timeLeft, audienceCode } from "../survey.js";
let poll,
  identified = false,
  pending = false;
const entered = new URLSearchParams(location.search).get("code");
const code = audienceCode(entered);
const person = (localStorage.feudVoter ||= crypto.randomUUID());
$("join").onsubmit = (e) => {
  e.preventDefault();
  location.search =
    "?code=" + encodeURIComponent($("code").value.trim().toUpperCase());
};
function tick() {
  if (poll?.phase !== "open") return;
  $("time").textContent = timeLeft(poll.until, now());
  const closed = now() >= poll.until;
  if (closed) $("progress").textContent = "Time is up";
  for (const b of document.querySelectorAll("#questions button"))
    b.disabled = closed || pending;
}
function render({ s }) {
  if (s.permanentCode && s.code) {
    history.replaceState(
      { permanentCode: s.permanentCode },
      "",
      "?code=" + s.code,
    );
  }
  if (!identified) {
    identified = true;
    send("identify", person);
    return;
  }
  pending = false;
  const fresh = s.id !== poll?.id || s.phase !== poll?.phase;
  poll = s;
  $("time").textContent = "";
  $("progress").textContent = "Audience · " + (s.code || code);
  const root = $("questions");
  if (s.phase !== "open") {
    root.innerHTML =
      "<section><small>FAMILY FEUD</small><h1>" +
      (s.phase === "review" ? "Time’s up!" : "You’re in!") +
      "</h1><p>" +
      (s.phase === "review" ? "The host is preparing the board. " : "") +
      "Keep this page open. The next survey will appear here automatically.</p></section>";
    return;
  }
  $("progress").textContent =
    s.received.length + " of " + s.questions.length + " submitted";
  if (fresh)
    root.innerHTML = s.questions
      .map(
        ({ q, options }, i) =>
          '<form data-i="' +
          i +
          '"><small>QUESTION ' +
          (i + 1) +
          "</small><h2>" +
          esc(q) +
          '</h2><div class="response">' +
          (options.length
            ? options
                .map(
                  (a) =>
                    '<label class="choice"><input required type="radio" name="answer" value="' +
                    esc(a) +
                    '">' +
                    esc(a) +
                    "</label>",
                )
                .join("")
            : '<label>Your answer<input required maxlength="28" name="answer" placeholder="One short answer" autocomplete="off"></label>') +
          "<button>Submit " +
          (options.length ? "vote" : "answer") +
          "</button></div></form>",
      )
      .join("");
  for (const i of s.received) {
    const el = root.querySelector('[data-i="' + i + '"] .response');
    if (el) el.innerHTML = '<strong class="ok">✓ Submitted</strong>';
  }
  if (s.received.length === s.questions.length && !$("thanks"))
    root.insertAdjacentHTML(
      "afterbegin",
      '<section id="thanks"><h2>Thanks for playing!</h2>Stay here for the next survey.</section>',
    );
  tick();
}
$("questions").onsubmit = (e) => {
  e.preventDefault();
  if (pending || now() >= poll.until) return;
  const form = e.target;
  pending = send("vote", {
    id: poll.id,
    index: +form.dataset.i,
    answer: new FormData(form).get("answer"),
  });
  tick();
};
if (code) {
  $("join").hidden = true;
  $("live").hidden = false;
  awake();
  connect(
    audienceCode(history.state?.permanentCode) || code,
    "vote",
    render,
    (msg) => {
      $("status").textContent = msg;
      if (!poll && msg.startsWith("Reconnect"))
        $("progress").textContent =
          "Check the code with your host or try again below.";
      if (msg !== "Live") identified = false;
    },
    undefined,
    undefined,
    () => {
      pending = false;
      tick();
    },
  );
  setInterval(tick, 250);
} else if (entered) notice("Enter 3–12 letters or numbers from the TV.");
