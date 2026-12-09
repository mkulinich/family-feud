import { $, esc, connect, send, now, awake, notice } from "../link.js";
import { timeLeft, audienceCode } from "../survey.js";
let poll,
  identified = false,
  pending = null;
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
  const disabled = closed || pending !== null;
  for (const b of document.querySelectorAll("#questions button"))
    if (b.disabled !== disabled) b.disabled = disabled;
}
function addChoice(list, label, submitted) {
  const row = document.createElement("div");
  row.className = "suggestion";
  const name = document.createElement("span");
  name.textContent = label;
  row.append(name);
  if (!submitted) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Vote";
    button.setAttribute("aria-label", "Vote for " + label);
    button.onclick = () => submit(+list.closest("form").dataset.i, label);
    button.disabled = pending !== null || now() >= poll.until;
    row.append(button);
  }
  list.append(row);
}
function appendSuggestion({ id, index, label }) {
  if (
    !identified ||
    poll?.phase !== "open" ||
    poll.id !== id ||
    !poll.shareAnswers
  )
    return;
  const list = $("choices-" + index);
  if (!list || poll.suggestions[index].includes(label)) return;
  poll.suggestions[index].push(label);
  addChoice(list, label, poll.received.includes(index));
}
function render({ s }) {
  if (
    s.permanentCode &&
    s.code &&
    (history.state?.permanentCode !== s.permanentCode ||
      location.search !== "?code=" + s.code)
  ) {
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
  if (s.id !== poll?.id || s.phase !== "open" || s.received.includes(pending))
    pending = null;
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
          "</h2>" +
          (s.shareAnswers && !options.length
            ? '<p class="guide">Type an answer or vote below. Everyone can see submitted answers. One vote per question.</p>'
            : "") +
          '<div class="response">' +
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
          "</button></div>" +
          (s.shareAnswers && !options.length
            ? '<div class="ideas"><h3>Audience answers</h3><div class="suggestions" id="choices-' +
              i +
              '"></div></div>'
            : "") +
          "</form>",
      )
      .join("");
  for (const i of s.received) {
    const el = root.querySelector('[data-i="' + i + '"] .response');
    if (el) el.innerHTML = '<strong class="ok">✓ Submitted</strong>';
  }
  for (const [i, labels] of (s.suggestions || []).entries()) {
    const list = $("choices-" + i);
    if (!list) continue;
    list.replaceChildren();
    for (const label of labels) addChoice(list, label, s.received.includes(i));
  }
  if (s.received.length === s.questions.length && !$("thanks"))
    root.insertAdjacentHTML(
      "afterbegin",
      '<section id="thanks"><h2>Thanks for playing!</h2>Stay here for the next survey.</section>',
    );
  tick();
}
function submit(index, answer) {
  if (
    !identified ||
    poll?.phase !== "open" ||
    pending !== null ||
    poll.received.includes(index) ||
    now() >= poll.until
  )
    return;
  if (send("vote", { id: poll.id, index, answer })) pending = index;
  tick();
}
$("questions").onsubmit = (e) => {
  e.preventDefault();
  const form = e.target;
  submit(+form.dataset.i, new FormData(form).get("answer"));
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
      if (msg !== "Live") {
        identified = false;
        pending = null;
      }
    },
    undefined,
    undefined,
    () => {
      pending = null;
      tick();
    },
    appendSuggestion,
  );
  setInterval(tick, 250);
} else if (entered) notice("Enter 3–12 letters or numbers from the TV.");
