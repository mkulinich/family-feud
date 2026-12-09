import { $, esc, send, now, notice } from "../link.js";
import { rank, timeLeft, voteURL } from "../survey.js";
let codeDraft = "",
  poll = {},
  draft = [{ q: "", options: "" }],
  duration = 120,
  showPrompt = false,
  shareAnswers = true,
  edits = {},
  redraw,
  playable = true;
const btn = (action, label, cls = "", extra = "") =>
  '<button type="button" data-survey="' +
  action +
  '" class="' +
  cls +
  '" ' +
  extra +
  ">" +
  label +
  "</button>";
export function updateSurvey(p, phase, refresh) {
  if (p?.id !== poll.id) {
    edits = p?.id
      ? JSON.parse(sessionStorage.getItem("review-" + p.id) || "{}")
      : {};
    if (poll.id && !p?.id) {
      sessionStorage.removeItem("review-" + poll.id);
      draft = [{ q: "", options: "" }];
    }
  }
  if (p?.code !== poll.code) codeDraft = "";
  poll = p || {};
  playable = ["intro", "won", "ready", "final"].includes(phase);
  redraw = refresh;
}
function liveAnswers() {
  const root = $("live-answers");
  if (!root || poll.phase !== "open") return;
  const rows = poll.totals.liveRows || poll.rows;
  root.innerHTML = poll.questions
    .map(({ q, options }, i) => {
      const list = [...(rows[i] || [])].sort((a, b) => a.id - b.id);
      return (
        "<article><h3>" +
        (i + 1) +
        ". " +
        esc(q) +
        "</h3>" +
        (list.length
          ? list
              .map((row) => {
                const hidden = poll.hidden?.includes(row.id);
                const control =
                  poll.shareAnswers && !options.length
                    ? btn(
                        hidden ? "showAnswer" : "hideAnswer",
                        hidden ? "Show on phones" : "Hide from phones",
                        "",
                        "data-index=" + row.id,
                      )
                    : "";
                return (
                  '<div class="row"><span>' +
                  esc(row.label) +
                  " · " +
                  row.count +
                  (hidden ? " · Hidden" : "") +
                  "</span>" +
                  control +
                  "</div>"
                );
              })
              .join("")
          : "<p>Waiting for answers…</p>") +
        "</article>"
      );
    })
    .join("");
}
export function updateTotals(t) {
  poll.totals = t;
  liveAnswers();
  if ($("responses"))
    $("responses").textContent =
      t.people +
      " participant" +
      (t.people === 1 ? "" : "s") +
      " · " +
      t.answers +
      " answer" +
      (t.answers === 1 ? "" : "s");
}
export function tickSurvey() {
  if ($("surveyTime"))
    $("surveyTime").textContent = timeLeft(poll.until, now());
}
function composer() {
  return (
    "<section><small>New survey</small><h2>Ask the audience</h2><p>Send one question or a set with a shared deadline. Everyone can answer once per question on their browser.</p>" +
    draft
      .map(
        (item, i) =>
          '<div class="prompt"><label>Question ' +
          (i + 1) +
          '<input class="wide" data-q="' +
          i +
          '" maxlength="125" placeholder="Name something you always forget to pack" value="' +
          esc(item.q) +
          '"></label><details ' +
          (item.options ? "open" : "") +
          '><summary>Offer multiple choices instead of free text</summary><textarea data-options="' +
          i +
          '" placeholder="One choice per line. Leave empty for typed answers.">' +
          esc(item.options) +
          "</textarea></details>" +
          (draft.length > 1
            ? btn("remove", "Remove question", "", 'data-index="' + i + '"')
            : "") +
          "</div>",
      )
      .join("") +
    btn("add", "+ Add question", "", draft.length >= 10 ? "disabled" : "") +
    '<hr><label>Time for the whole survey, in seconds<input class="wide" id="duration" type="number" min="1" max="3600" value="' +
    duration +
    '"></label><div class="row">' +
    [30, 60, 120, 180, 300]
      .map((n) =>
        btn(
          "duration",
          n < 60 ? n + " sec" : n / 60 + " min",
          "",
          'data-seconds="' + n + '"',
        ),
      )
      .join("") +
    "</div>" +
    (draft.length === 1
      ? '<label><input type="checkbox" id="showPrompt" ' +
        (showPrompt ? "checked" : "") +
        "> Also show the question on the TV</label>"
      : "") +
    '<label><input type="checkbox" id="shareAnswers" ' +
    (shareAnswers ? "checked" : "") +
    '> Let the audience see and vote for submitted answers</label><p class="hint">Typed answers appear immediately on phones. Only you see counts. Multiple choice keeps your fixed options.</p>' +
    '<p class="hint">By default, only phones see the prompts. The TV shows the QR code, countdown and response count.</p>' +
    btn("open", "Send to audience", "wide gold", playable ? "" : "disabled") +
    (!playable
      ? "<p>Finish the current round before opening the survey.</p>"
      : "") +
    "</section>"
  );
}
function review() {
  return (
    "<section><small>Private results</small><h2>Review the top answers</h2><p>Each vote earns one point. Matching labels combine automatically. To merge synonyms, give them the same board label. Clear a label to exclude it. Ties follow the first submission.</p>" +
    (poll.hidden?.length
      ? "<p>Answers hidden from phones still count. Exclude any you want to leave off the board.</p>"
      : "") +
    poll.questions
      .map(
        ({ q }, i) =>
          "<article><h3>" +
          esc(q) +
          '</h3><div id="preview' +
          i +
          '" class="ranking"></div><details open><summary>Group or exclude answers</summary>' +
          poll.rows[i]
            .map(
              (r) =>
                '<label class="group"><span>' +
                esc(r.label) +
                (poll.hidden?.includes(r.id) ? " (hidden on phones)" : "") +
                " <b>× " +
                r.count +
                '</b></span><input aria-label="Board label for ' +
                esc(r.label) +
                '" data-label="' +
                r.id +
                '" maxlength="28" list="labels' +
                i +
                '" placeholder="Excluded" value="' +
                esc(edits[r.id] ?? r.label) +
                '">' +
                btn("exclude", "Exclude", "", 'data-index="' + r.id + '"') +
                "</label>",
            )
            .join("") +
          '<datalist id="labels' +
          i +
          '">' +
          poll.rows[i]
            .map((r) => '<option value="' + esc(r.label) + '"></option>')
            .join("") +
          "</datalist></details></article>",
      )
      .join("") +
    '<div class="publish"><p id="summary"></p>' +
    btn("play", "Save and play first board", "wide gold") +
    btn("save", "Save boards for later", "wide") +
    "</div></section>"
  );
}
export function surveys() {
  if (!poll.code)
    return "<section>Reconnect the host to get an audience code.</section>";
  const open = poll.phase === "open",
    closed = poll.phase === "review";
  return (
    '<div class="layout"><div>' +
    (open
      ? '<section><small>Accepting answers</small><h2 id="surveyTime"></h2>' +
        btn("close", "Close voting now", "wide gold") +
        (poll.shareAnswers
          ? "<p>Hiding an answer removes it from phones. Its votes remain for your private review.</p>"
          : "<p>Typed answers are private.</p>") +
        '<div id="live-answers"></div>' +
        "</section>"
      : closed
        ? review()
        : composer()) +
    "</div><div>" +
    ("<section><small>Audience access · Separate from the TV code</small><h2>" +
      poll.code +
      '</h2><p>Scan the audience QR on the TV or open <a href="' +
      voteURL(poll.code, poll.customCode) +
      '" target="_blank" rel="noopener">the audience page</a>. Phones can stay connected between rounds.</p>' +
      (poll.customCode ? "<p>" + voteURL(poll.code, true) + "</p>" : "") +
      btn("copy", "Copy audience link", "wide") +
      '<form id="audience-code-form"><label>Choose an audience code<input id="custom-code" value="' +
      esc(codeDraft) +
      '" placeholder="JESUS or 2027" autocapitalize="characters" autocomplete="off" minlength="3" maxlength="12" required></label>' +
      "<p>Use 3–12 letters or digits. Uppercase and lowercase work. The TV QR and share link update together. Custom codes last 30 days.</p>" +
      '<button class="gold">Save audience code</button></form>' +
      (poll.customCode
        ? "<p>Your original code " +
          poll.permanentCode +
          " still works. Changing or releasing this custom code frees it for another game.</p>" +
          btn("releaseCode", "Use original code")
        : "") +
      btn(
        "display",
        poll.display ? "Hide survey on TV" : "Show audience QR on TV",
        "wide",
      ) +
      '<p id="responses"></p>' +
      (closed
        ? "<p>Voting has closed. The rankings are private until you reveal answers during play.</p>"
        : "") +
      "</section>") +
    (poll.id ? btn("discard", "Discard this survey", "", "") : "") +
    "</div></div>"
  );
}
function preview() {
  if (!$("summary")) return;
  let n = 0,
    error = "";
  poll.rows.forEach((rows, i) => {
    try {
      const answers = rank(rows, edits);
      if (answers.length) n++;
      $("preview" + i).innerHTML =
        answers
          .map(
            ([label, count], j) =>
              "<div><span>" +
              (j + 1) +
              ". " +
              esc(label) +
              "</span><strong>" +
              count +
              "</strong></div>",
          )
          .join("") ||
        "<p>No eligible responses. This question will be skipped.</p>";
    } catch (e) {
      error = e.message;
      $("preview" + i).textContent = error;
    }
  });
  $("summary").textContent =
    error ||
    n +
      " of " +
      poll.questions.length +
      " questions ready. Saved boards appear in Next question.";
  for (const a of ["save", "play"])
    document.querySelector('[data-survey="' + a + '"]').disabled =
      !!error || !n || (a === "play" && !playable);
}
export function afterSurveyDraw() {
  updateTotals(poll.totals || { answers: 0, people: 0 });
  tickSurvey();
  preview();
}
document.addEventListener("submit", (e) => {
  if (e.target.id !== "audience-code-form") return;
  e.preventDefault();
  send("audienceCode", $("custom-code").value);
});
document.addEventListener("input", (e) => {
  if (e.target.id === "custom-code") codeDraft = e.target.value;
  const el = e.target,
    d = el.dataset;
  if (d.q !== undefined) draft[d.q].q = el.value;
  if (d.options !== undefined) draft[d.options].options = el.value;
  if (el.id === "duration") duration = Number(el.value);
  if (el.id === "shareAnswers") shareAnswers = el.checked;
  if (el.id === "showPrompt") showPrompt = el.checked;
  if (d.label !== undefined) {
    edits[d.label] = el.value.trim();
    sessionStorage.setItem("review-" + poll.id, JSON.stringify(edits));
    preview();
  }
});
document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-survey]");
  if (!el) return;
  const { survey: a, index, seconds } = el.dataset;
  if (a === "hideAnswer" || a === "showAnswer")
    send("pollHide", { poll: poll.id, id: +index, hide: a === "hideAnswer" });
  if (a === "releaseCode") send("audienceCode", "");
  if (a === "copy") {
    try {
      await navigator.clipboard.writeText(voteURL(poll.code, poll.customCode));
      notice("Audience link copied");
    } catch {
      notice(voteURL(poll.code, poll.customCode));
    }
  }
  if (a === "display") send("pollDisplay", !poll.display);
  if (a === "add" || a === "remove") {
    if (a === "add") draft.push({ q: "", options: "" });
    else draft.splice(+index, 1);
    redraw();
  }
  if (a === "duration") $("duration").value = duration = +seconds;
  if (a === "open")
    send("pollOpen", {
      duration,
      shareAnswers,
      showPrompt: draft.length === 1 && showPrompt,
      questions: draft.map(({ q, options }) => ({
        q,
        options: options
          .split(/\n/)
          .map((x) => x.trim())
          .filter(Boolean),
      })),
    });
  if (a === "close") send("pollClose");
  if (a === "discard" && confirm("Discard this survey and all its responses?"))
    send("pollDiscard");
  if (a === "exclude") {
    const field = document.querySelector('[data-label="' + index + '"]');
    field.value = "";
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (a === "play" || a === "save")
    send("pollPublish", { play: a === "play", edits });
});

export function surveyCue(cue) {
  const i = draft.findIndex(({ q }) => !q.trim());
  if (cue.action === "openVote" && i >= 0)
    return {
      ...cue,
      label: "Enter question " + (i + 1),
      action: "enter",
      value: i,
      hint: "Type the question, then check the voting time.",
    };
  if (cue.action === "closeVote")
    return {
      ...cue,
      hint:
        timeLeft(poll.until, now()) +
        " · " +
        (poll.totals?.people || 0) +
        " participating · " +
        cue.hint,
    };
  return cue;
}
