import {
  surveyCue,
  updateSurvey,
  updateTotals,
  tickSurvey,
  surveys,
  afterSurveyDraw,
} from "./surveys.js";
let surveyScreen = false,
  venueDraft,
  showIntro = false,
  expanded = true,
  titleDraft = "";
import { $, esc, connect, send, awake, seconds, notice } from "../link.js";
let id,
  s,
  tab = "show",
  selected = -1,
  next,
  canUndo = false,
  draft = null,
  live = false;
const b = (t, label, v = "", cls = "", disabled = false) =>
  '<button data-act="' +
  t +
  '" data-v="' +
  esc(v) +
  '" class="' +
  cls +
  '" ' +
  (disabled ? "disabled" : "") +
  ">" +
  label +
  "</button>";
const row = (...x) => '<div class="row">' + x.join("") + "</div>";
const panel = (label, html) =>
  "<section><small>" + label + "</small>" + html + "</section>";
const name = (i) => esc(s.names[i]),
  teams = (type, prefix) =>
    row(...[0, 1].map((i) => b(type, prefix + name(i), i, i ? "blue" : "red")));
function rooms() {
  try {
    return JSON.parse(localStorage.feudRooms || "[]");
  } catch {
    return [];
  }
}
for (const code of rooms()) {
  $("welcome").insertBefore(
    Object.assign(document.createElement("button"), {
      textContent: "Resume " + code,
      onclick: () => start(code),
    }),
    $("resume"),
  );
}
$("create").onclick = async () => {
  try {
    $("create").disabled = true;
    const r = await fetch("../create", { method: "POST" });
    if (!r.ok) throw Error("Could not create game. Try again.");
    start((await r.json()).id, true);
  } catch (e) {
    notice(e.message);
    $("create").disabled = false;
  }
};
function start(code, fresh = false) {
  id = code;
  awake();
  localStorage.feudRooms = JSON.stringify(
    [id, ...rooms().filter((x) => x !== id)].slice(0, 10),
  );
  $("welcome").hidden = true;
  $("room").hidden = false;
  $("room").textContent = id;
  $("big").textContent = id;
  for (const role of ["red", "blue"])
    $(role + "Link").href = "../" + role + "/?room=" + id;
  if (fresh) $("pair").showModal();
  connect(
    id,
    "host",
    (m) => {
      $("step-dialog").close();
      const prev = s;
      s = m.s;
      if (prev?.hostPrompt?.line !== s.hostPrompt?.line) showIntro = false;
      if (m.cue === "venue") {
        venueDraft = undefined;
        notice("Host location saved");
      }
      if (m.cue === "boardTitle") titleDraft = "";
      if (prev && s.deck.length > prev.deck.length && s.deck.at(-1).survey) {
        tab = "show";
        next = prev.deck.length;
        notice("Audience boards saved in Next question");
      }
      surveyScreen = !!m.survey?.display;
      updateSurvey(m.survey, s.phase, draw);
      canUndo = m.undo;
      if (
        prev &&
        s.fast &&
        prev.fast &&
        JSON.stringify(s.fast.rows) !== JSON.stringify(prev.fast.rows)
      )
        notice("Answers saved");
      if (!prev || s.n !== prev.n || s.phase !== prev.phase) {
        selected = -1;
        next = undefined;
      }
      if (prev?.side !== s.side || s.shown.includes(selected)) selected = -1;
      if (
        !s.fast ||
        s.fast.player !== prev?.fast?.player ||
        JSON.stringify(s.fast.rows) !== JSON.stringify(prev?.fast?.rows)
      )
        draft = null;
      $("console").hidden = false;
      draw();
    },
    (msg) => {
      live = msg === "Live";
      if (!live) $("step-dialog").close();
      $("prompt-next").disabled = !live || cooling;
      $("status").textContent = msg;
      $("status").className = live ? "" : "bad";
    },
    (n, screens = [0, 0, 0]) => {
      $("count").textContent =
        n +
        " TV · " +
        screens[0] +
        " red · " +
        screens[1] +
        " blue · " +
        screens[2] +
        " audience";
    },
    updateTotals,
  );
}
$("room").onclick = () => $("pair").showModal();
$("close").onclick = () => $("pair").close();
$("leave").onclick = () => location.reload();
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(
      location.origin + "/familyfeud/?room=" + id,
    );
    $("copy").textContent = "Copied";
  } catch {
    $("copy").textContent = "Enter the code manually";
  }
};
function scores() {
  return (
    '<div class="scores">' +
    [0, 1]
      .map(
        (i) =>
          '<div class="' +
          (i ? "blue" : "red") +
          (s.side === i ? " on" : "") +
          '">' +
          name(i) +
          " <b>" +
          s.scores[i] +
          "</b></div>",
      )
      .join("") +
    '<div class="bank">Bank <b>' +
    s.pot +
    "</b></div></div>"
  );
}
function choose() {
  if (next === undefined) {
    next = s.deck.findIndex((q, i) => q.survey && !s.used.includes(i));
    if (next < 0) next = s.deck.findIndex((_, i) => !s.used.includes(i));
    if (next < 0) next = 0;
  }
  return (
    '<label>Next question<select id="next">' +
    s.deck
      .map(
        (q, i) =>
          '<option value="' +
          i +
          '" ' +
          (i === next ? "selected" : "") +
          ">" +
          (s.used.includes(i) ? "✓ " : "") +
          (q.survey ? "Audience · " : "") +
          (i + 1) +
          ". " +
          esc(q.q) +
          "</option>",
      )
      .join("") +
    "</select></label>" +
    b("start", "Start round " + (s.n + 1), next, "wide gold") +
    row(
      b("sudden", "Sudden death", next),
      b("finish", "Crown winner", "", "", s.scores[0] === s.scores[1]),
    ) +
    b("fast", "Go to Fast Money", "", "wide")
  );
}
function sound() {
  return (
    panel(
      "TV board title",
      "<h2>" +
        esc(s.boardTitle || "THE BIG BOARD") +
        "</h2>" +
        '<form id="title-form"><label>New title · up to 40 characters<input id="board-title" autocapitalize="characters" placeholder="WOODMARK CHURCH or NEW YEAR 2027" value="' +
        esc(titleDraft) +
        '"></label>' +
        "<p>Shown after the TV room code is entered and on the opening board. A blank title restores THE BIG BOARD.</p>" +
        row(
          '<button class="gold">Save title</button>',
          '<button type="button" id="default-title">Restore default</button>',
        ) +
        "</form>",
    ) +
    panel(
      "Host prompt",
      '<form id="venue-form"><label>Place or group · up to 40 characters<input id="venue" maxlength="40" value="' +
        esc(venueDraft ?? s.venue ?? "") +
        '"></label><p>Used only in your spoken introduction. Leave blank to skip the location.</p><button class="gold">Save location</button></form>',
    ) +
    panel(
      "Stage lighting · All displays",
      row(
        ...["full", "soft", "off"].map((v, i) =>
          b(
            "motion",
            ["Show", "Gentle", "Still"][i],
            v,
            (s.motion || "full") === v ? "on" : "",
          ),
        ),
      ) +
        "<p>Show follows the game with moving spotlights and gold celebrations. Gentle slows the lights. Still holds the stage steady. Each screen also respects its reduced motion setting.</p>",
    ) +
    (panel(
      "Audio on the TV",
      "<h2>Show music</h2>" +
        row(
          ...["auto", "theme", "off"].map((v, i) =>
            b(
              "music",
              ["Automatic", "Play theme", "Music off"][i],
              v,
              s.music === v ? "on" : "",
            ),
          ),
        ) +
        "<p>Automatic plays the opening theme, fades it for questions, runs the Fast Money clock music and brings the theme back for the champions. Effects stay on unless muted.</p><label>Master volume · " +
        s.volume +
        '% <input class="wide" type="range" min="0" max="100" value="' +
        s.volume +
        '" id="volume"></label>' +
        b("mute", s.muted ? "Unmute TV" : "Mute TV") +
        "<p>To use a licensed theme, select the file on the TV before joining.</p>",
    ) +
      panel(
        "Audience instructions",
        row(
          ...["The game", "Face-off", "Strikes", "Winning"].map((x, i) =>
            b("rules", x, i, s.rules === i ? "on" : ""),
          ),
        ) + b("rules", "Return to board", -1, "wide gold"),
      ))
  );
}
function setup() {
  return (
    panel(
      "Teams and score corrections",
      '<form id="teams">' +
        [0, 1]
          .map(
            (i) =>
              "<label>Team " +
              (i + 1) +
              ' and points</label><div class="row"><input required aria-label="Team ' +
              (i + 1) +
              ' name" maxlength="18" id="name' +
              i +
              '" value="' +
              name(i) +
              '"><input required aria-label="Team ' +
              (i + 1) +
              ' score" type="number" min="0" max="99999" id="score' +
              i +
              '" value="' +
              s.scores[i] +
              '"></div>',
          )
          .join("") +
        '<button class="gold">Save teams and scores</button></form>',
    ) +
    panel(
      "Question library · " + s.deck.length + " questions",
      "<p>The starter questions have illustrative scores. Import your own surveys as CSV. Use one row per answer, up to eight answers per question. The last five questions form the Fast Money set. Smaller decks use the starter finale.</p>" +
        row(
          b("download", "Export current CSV"),
          b("starter", "Restore starter deck"),
        ) +
        '<label>Load a CSV file <input id="file" type="file" accept=".csv,text/csv,text/plain"></label><textarea id="csv" aria-label="Custom questions" placeholder="question,answer,points&#10;Name a pet,Dog,60&#10;Name a pet,Cat,40"></textarea>' +
        b("import", "Replace deck and restart", "", "gold") +
        "<p>Replacing a deck clears scores and undo history.</p>",
    ) +
    panel("New match", b("reset", "Reset scores and rounds", "", "red"))
  );
}
function strikeMeter(n) {
  return (
    '<div class="strike-meter" aria-label="' +
    n +
    ' strikes">' +
    [1, 2, 3]
      .map(
        (i) =>
          '<span class="' +
          (i <= n ? "lit" : "") +
          '">' +
          (i <= n ? "✕" : "") +
          "</span>",
      )
      .join("") +
    "</div>"
  );
}
function show() {
  const p = s.phase,
    q = s.deck[s.i],
    who = name(s.side),
    other = name(1 - s.side);
  if (p === "fast") return fast();
  if (p === "intro" || p === "final")
    return (
      scores() +
      '<div class="layout"><div>' +
      panel(
        p === "intro" ? "Opening · Theme music" : "Champions",
        p === "intro"
          ? "<h2>Ready for the face-off?</h2><p>Connect the TV using the room code above. Name both teams in Game setup, then choose a question. The TV won’t show it until you tap Show question.</p>"
          : "<h2>" +
              name(s.winner) +
              " wins!</h2>" +
              b("fast", "Start Fast Money", "", "gold"),
      ) +
      panel(
        "Before you play",
        "<p>Plug the buzzers into the TV computer. Use keys 1 and 2 to rehearse, or award the buzz manually here. Keep the TV page focused.</p><p>Round 1 is single points, round 2 doubles, then points triple. You can override the multiplier.</p>",
      ) +
      "</div>" +
      panel("Run the show", choose()) +
      "</div>"
    );
  let prompt = "",
    actions = "";
  if (p === "ready" || p === "armed") {
    prompt =
      p === "ready"
        ? "Read the question. Arm when ready."
        : "Listening for the first buzz";
    actions =
      p === "ready"
        ? b("arm", "Arm buzzers", "", "gold wide")
        : "<p>Press 1 or 2 on the TV, or choose who buzzed below.</p>" +
          teams("hit", "");
    if (!s.sudden && p === "ready")
      actions +=
        "<p>Or skip the face-off and start three-strike play</p>" +
        teams("play", "Play · ");
  }
  if (p === "face") {
    prompt = who + (s.rank === null ? " answers first" : " answers next");
    actions =
      (s.sudden
        ? "<p>Only the top answer wins. A miss gives the other team a turn.</p>"
        : b(
            "firstStrike",
            "Strike 1 · " + who + " plays",
            "",
            "wide red",
            selected >= 0,
          ) +
          "<p>Strike 1 starts this team’s three-strike turn. Use Face-off miss to finish or continue the face-off without counting a strike.</p>") +
      b("miss", "Face-off miss", "", "wide", selected >= 0) +
      b("arm", "Reset buzzers", "", "wide");
  }
  if (p === "choice") {
    prompt = who + " chooses";
    actions = row(
      b("play", "Play · " + who, s.side, "gold"),
      b("play", "Pass to " + other, 1 - s.side),
    );
  }
  if (p === "play") {
    prompt = who + " plays";
    actions =
      "<p>" +
      s.strikes +
      " of 3 strikes</p>" +
      strikeMeter(s.strikes) +
      b(
        "miss",
        "Strike " +
          (s.strikes + 1) +
          (s.strikes === 2 ? " · " + other + " can steal" : ""),
        "",
        "wide red",
        selected >= 0,
      );
  }
  if (p === "steal") {
    prompt = who + " can steal";
    actions =
      strikeMeter(3) +
      "<p>One chance. Select and reveal a correct answer to win the bank plus that answer. A miss leaves the bank with " +
      other +
      ".</p>" +
      b(
        "miss",
        "Miss · " + other + " keeps the bank",
        "",
        "wide red",
        selected >= 0,
      );
  }
  if (p === "won") {
    prompt = who + " wins " + s.pot + " points";
    actions =
      b(
        "rest",
        "Reveal remaining answers",
        "",
        "wide",
        s.shown.length === q.a.length,
      ) +
      "<hr>" +
      choose();
  }
  const can = ["face", "play", "steal", "won"].includes(p);
  return (
    scores() +
    '<div class="layout"><section><small>' +
    (s.sudden
      ? "Sudden death · Only #1 counts"
      : "Round " + s.n + " · " + s.mult + "× points") +
    "</small><h2>" +
    esc(q.q) +
    "</h2>" +
    b("question", s.visible ? "Hide question on TV" : "Show question on TV") +
    '<p class="hint">Select privately, then tap Reveal. ' +
    (p === "won" ? "The bank is locked." : "") +
    "</p>" +
    q.a
      .map(([a, v], i) =>
        b(
          "pick",
          "<span>" +
            (s.shown.includes(i) ? "✓" : i + 1) +
            "</span>" +
            esc(a) +
            "<b>" +
            v +
            "</b>",
          i,
          "answer " + (selected === i ? "selected" : ""),
          !can || s.shown.includes(i) || (s.sudden && p !== "won" && i !== 0),
        ),
      )
      .join("") +
    b(
      "reveal",
      selected < 0 ? "Reveal answer" : "Reveal " + esc(q.a[selected][0]),
      selected,
      "wide gold",
      !can || selected < 0,
    ) +
    (selected >= 0
      ? b("pick", "Clear selection", -1, "wide") +
        (p !== "won" ? "<p>Clear the selection before calling a miss.</p>" : "")
      : "") +
    '</section><div class="controls">' +
    panel("Next action", "<h2>" + prompt + "</h2>" + actions) +
    (p === "won"
      ? ""
      : panel(
          "Round controls",
          row(
            ...[1, 2, 3].map((n) =>
              b("mult", n + "×", n, s.mult === n ? "on" : ""),
            ),
          ) +
            "<details><summary>Override team or award bank</summary><p>Choosing who plays clears strikes.</p>" +
            teams("play", "Play · ") +
            teams("award", "Award · ") +
            "</details>",
        )) +
    "</div></div>"
  );
}
function fast() {
  const f = s.fast,
    k = f.player,
    step = f.steps[k];
  draft ??= structuredClone(f.rows[k]);
  const total = f.rows.reduce(
    (sum, list, p) =>
      sum +
      list.reduce((a, r, i) => a + (f.steps[p] > 2 * i + 1 ? r[1] : 0), 0),
    0,
  );
  const fields = f.bank
    .map(
      (q, i) =>
        '<label for="a' +
        i +
        '">' +
        (i + 1) +
        ". " +
        esc(q.q) +
        "</label>" +
        (k
          ? '<div class="hint">Player 1 · ' + esc(f.rows[0][i][0]) + "</div>"
          : "") +
        '<div class="fm"><input id="a' +
        i +
        '" data-answer="' +
        i +
        '" autocomplete="off" maxlength="28" placeholder="Pass" value="' +
        esc(draft[i][0] === "Pass" ? "" : draft[i][0]) +
        '"><input aria-label="Points ' +
        (i + 1) +
        '" id="p' +
        i +
        '" data-points="' +
        i +
        '" type="number" min="0" max="100" value="' +
        draft[i][1] +
        '"></div><details><summary>Survey scores</summary>' +
        q.a
          .map(([a, v], j) => b("fill", esc(a) + " · " + v, i + "," + j))
          .join(" ") +
        "</details>",
    )
    .join("<hr>");
  const dirty = JSON.stringify(draft) !== JSON.stringify(f.rows[k]);
  return (
    '<div class="layout"><section><small>Private answers · Player ' +
    (k + 1) +
    "</small><p>Read all five prompts. Enter answers during or after the clock. Exact matches fill scores. Use Survey scores for synonyms or edit points manually.</p>" +
    fields +
    b("save", "Save five answers", "", "wide gold") +
    '</section><div class="controls">' +
    panel(
      "Fast Money · Player " + (k + 1),
      '<div id="clock"></div>' +
        row(
          b(
            "timer",
            f.until ? "Pause clock" : "Start clock",
            "",
            "gold",
            step > 0,
          ),
          b("clockReset", "Reset clock", "", "", step > 0),
        ) +
        (step === 0 &&
        (f.until || f.ask || f.left < (k ? 25000 : 20000)) &&
        f.ask !== 5
          ? b("finishQuestions", "Finish questions and review", "", "wide")
          : "") +
        (k ? b("duplicate", "Duplicate sound", "", "wide") : "") +
        "<hr><h2>" +
        total +
        " / 200 points</h2>" +
        b("save", "Save answers", "", "wide") +
        (step < 10
          ? b(
              "flip",
              "Reveal " +
                (step % 2 ? "points" : "answer") +
                " " +
                (1 + Math.floor(step / 2)),
              "",
              "wide gold",
              dirty,
            )
          : k
            ? "<h2>" +
              (total >= 200 ? "Fast Money won!" : "Final score · " + total) +
              "</h2>" +
              (s.scores[0] === s.scores[1]
                ? choose()
                : b("finish", "Show champions", "", "wide", dirty))
            : b("second", "Hide board for player 2", "", "wide gold", dirty)) +
        '<p class="hint">Save edits before revealing. Each tap shows one answer or its points. Player 1 stays hidden during the second clock.</p>',
    ) +
    "</div></div>"
  );
}
// The prompt can perform a single unambiguous action. Decisions reuse
// the live controls, so overrides, answer locks and scoring stay identical.
function activePrompt() {
  if (!s?.guide) return s?.hostPrompt;
  if (tab === "survey") return surveyCue(s.guide.survey);
  if (surveyScreen)
    return {
      ...surveyCue(s.guide.survey),
      action: "manage",
      label: "Manage audience voting",
    };
  let cue = s.guide.show ?? s.hostPrompt;
  const f = s.fast;
  if (s.phase === "fast" && s.rules < 0) {
    if (cue.action === "nextAsk" && !seconds(f)) cue = s.guide.expired;
    if (
      draft &&
      JSON.stringify(draft) !== JSON.stringify(f.rows[f.player]) &&
      ["flip", "second", "finish", "roundMenu"].includes(cue.action)
    )
      cue = s.guide.dirty;
    if (cue.action === "nextAsk")
      cue = { ...cue, hint: seconds(f) + "s left · " + cue.hint };
  }
  return cue;
}
function navigate(page) {
  tab = page;
  showIntro = false;
  draw();
  window.scrollTo(0, 0);
}
function guided(c) {
  const survey = (a) =>
    document.querySelector('[data-survey="' + a + '"]')?.click();
  switch (c.action) {
    case "roundMenu":
      return roundMenu();
    case "manage":
      return navigate("survey");
    case "returnGame":
      if (surveyScreen) send("pollDisplay", false);
      return navigate("show");
    case "showQR":
      return survey("display");
    case "enter": {
      const input = document.querySelector('[data-q="' + c.value + '"]');
      input?.focus();
      input?.scrollIntoView({ block: "center" });
      return;
    }
    case "openVote":
      return survey("open");
    case "closeVote":
      if (confirm("Close voting now for everyone?")) survey("close");
      return;
    case "publish":
      return choices(
        "[data-survey=play],[data-survey=save],[data-survey=discard]",
        $("summary")?.textContent,
      );
    case "saveFast":
      if (draft.every(([a]) => a === "Pass") && !confirm("Save five passes?"))
        return;
      return send("save", draft);
    case "rules":
    case "timer":
    case "nextAsk":
    case "flip":
    case "second":
    case "finish":
      return send(c.action, c.value);
  }
}
function roundMenu() {
  choices(
    "[data-act=start],[data-act=sudden],[data-act=finish],[data-act=fast]",
    null,
    true,
  );
}
function promptStep(prompt = activePrompt()) {
  if (prompt?.action) return [prompt.label, () => guided(prompt)];
  if (showIntro)
    return [
      "Return to live cue",
      () => {
        $("intro-toggle").click();
      },
    ];
  const direct = (label, action) => [
    label,
    () => document.querySelector('#body [data-act="' + action + '"]').click(),
  ];
  if (s.rules >= 0) return direct("Return TV to board", "rules");
  if (selected >= 0)
    return direct("Reveal " + s.deck[s.i].a[selected][0], "reveal");
  const who = s.names[s.side];
  switch (s.phase) {
    case "ready":
      return s.visible
        ? direct("Arm buzzers", "arm")
        : direct("Show question on TV", "question");
    case "armed":
      return [
        "Wait for buzz or pick team",
        () =>
          choices(
            "[data-act=hit]",
            "Buzzers are live. A buzz closes this window automatically.",
          ),
      ];
    case "choice":
      return [
        "Choose play or pass",
        () =>
          choices(
            ".controls section:first-child [data-act=play]",
            who + " has control.",
          ),
      ];
    case "won":
      if (s.shown.length < s.deck[s.i].a.length)
        return direct("Reveal remaining answers", "rest");
      return ["Next round or finish", roundMenu];
    default:
      return [
        "Judge " + who + (s.phase === "steal" ? "’s steal" : "’s answer"),
        () =>
          choices(
            ".answer,[data-act=firstStrike],[data-act=miss]",
            s.deck[s.i].q +
              " Pick privately, then tap Reveal in the host prompt.",
          ),
      ];
  }
}
function choices(selector, hint, menu = false) {
  const dialog = $("step-dialog"),
    options = $("step-options");
  $("step-title").textContent = promptStep()[0];
  options.replaceChildren();
  if (hint) {
    const p = document.createElement("p");
    p.textContent = hint;
    options.append(p);
  }
  function option(label, run) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.onclick = () => {
      dialog.close();
      run();
    };
    options.append(b);
  }
  if (menu) {
    if (s.phase === "final")
      option("Leave champions on TV", () => {
        expanded = false;
        drawPrompt();
      });
    if (s.phase === "intro")
      option("Explain rules on TV", () => send("rules", 0));
    if (s.phase !== "fast")
      option("Ask the audience", () => navigate("survey"));
  }
  if (menu && $("next")) {
    const original = $("next"),
      label = document.createElement("label"),
      select = original.cloneNode(true);
    select.removeAttribute("id");
    select.value = original.value;
    select.onchange = () => {
      original.value = select.value;
      original.dispatchEvent(new Event("change", { bubbles: true }));
      choices(selector, hint, menu);
    };
    label.append("Next question", select);
    options.append(label);
  }
  for (const source of $("body").querySelectorAll(selector)) {
    if (
      menu &&
      source.dataset.act === "fast" &&
      (source !== $("body").querySelector("[data-act=fast]") ||
        s.phase === "fast")
    )
      continue;
    const button = source.cloneNode(true);
    button.removeAttribute("data-act");
    button.removeAttribute("data-survey");
    button.onclick = () => {
      if (!live || !source.isConnected || $("console").disabled) return;
      dialog.close();
      source.click();
    };
    options.append(button);
  }
  if (!dialog.open) dialog.showModal();
}
$("step-cancel").onclick = () => $("step-dialog").close();
$("step-dialog").onclose = () => {
  if (!$("step-dialog").open) $("step-options").replaceChildren();
};
let cooling = false;
$("prompt-next").onclick = () => {
  if (!live || $("console").disabled || cooling) return;
  // A rapid second tap must never run the newly displayed action.
  cooling = true;
  $("prompt-next").disabled = true;
  setTimeout(() => {
    cooling = false;
    $("prompt-next").disabled = !live;
  }, 450);
  const step = promptStep();
  if (step[0] === $("prompt-next").querySelector("strong").textContent)
    step[1]();
  else drawPrompt();
};
function drawPrompt() {
  const prompt = activePrompt();
  $("script").hidden = !["show", "survey"].includes(tab) || !prompt;
  if ($("script").hidden) return;
  if (!prompt.intro) showIntro = false;
  const label = $("prompt-next").querySelector("strong"),
    title = promptStep(prompt)[0];
  if (label.textContent !== title) label.textContent = title;
  const hint = $("guide-hint");
  hint.hidden = !expanded || !prompt.hint;
  if (hint.textContent !== (prompt.hint || ""))
    hint.textContent = prompt.hint || "";
  $("intro-toggle").hidden =
    !expanded || !prompt.intro || prompt.line === prompt.intro;
  $("intro-toggle").textContent = showIntro ? "Live cue" : "Round intro";
  $("script-toggle").textContent = expanded ? "Hide" : "Show";
  $("script-toggle").setAttribute("aria-expanded", String(expanded));
  $("spoken").hidden = !expanded;
  const text = showIntro ? prompt.intro : prompt.line;
  if ($("spoken").textContent !== text) {
    $("spoken").textContent = text;
    $("spoken").scrollTop = 0;
  }
}
$("intro-toggle").onclick = () => {
  showIntro = !showIntro;
  drawPrompt();
};
$("script-toggle").onclick = () => {
  expanded = !expanded;
  drawPrompt();
};
new ResizeObserver(() => {
  document.documentElement.style.setProperty(
    "--script-height",
    $("script").offsetHeight + "px",
  );
}).observe($("script"));
function draw() {
  document
    .querySelectorAll("[data-tab]")
    .forEach((el) => el.classList.toggle("active", tab === el.dataset.tab));
  $("undo").disabled = !canUndo;
  $("body").innerHTML =
    (surveyScreen && tab !== "survey"
      ? '<button class="wide gold" data-tab="survey">Audience screen is on TV · Manage survey</button>'
      : "") +
    (s.rules >= 0
      ? b("rules", "Instructions on TV · Return to board", -1, "wide gold")
      : "") +
    (s.muted ? b("mute", "TV muted · Unmute", "", "wide") : "") +
    (tab === "survey"
      ? surveys()
      : tab === "show"
        ? show()
        : tab === "setup"
          ? setup()
          : sound());
  if (tab === "survey") afterSurveyDraw();
  drawPrompt();
  tick();
}
function tick() {
  tickSurvey();
  if (s && (surveyScreen || tab === "survey" || s.fast?.until)) drawPrompt();
  if ($("clock") && s.fast) {
    const t = seconds(s.fast),
      label = t + " s";
    if ($("clock").textContent !== label) $("clock").textContent = label;
    if (!t)
      for (const el of $("body").querySelectorAll(
        "[data-act=timer],[data-act=finishQuestions]",
      ))
        el.hidden = true;
  }
}
setInterval(tick, 150);
document.addEventListener("submit", (e) => {
  if (e.target.id === "venue-form") {
    e.preventDefault();
    send("venue", $("venue").value.trim());
    return;
  }
  if (e.target.id === "title-form") {
    e.preventDefault();
    send("boardTitle", $("board-title").value);
    return;
  }
  if (e.target.id !== "teams") return;
  e.preventDefault();
  send("teams", [
    $("name0").value,
    $("name1").value,
    +$("score0").value,
    +$("score1").value,
  ]);
  tab = "show";
});
document.addEventListener("input", (e) => {
  if (tab === "survey") drawPrompt();
  if (e.target.id === "venue") venueDraft = e.target.value;
  if (e.target.id === "board-title") titleDraft = e.target.value;
});
document.addEventListener("change", async (e) => {
  const el = e.target;
  if (el.id === "next") {
    next = +el.value;
    draw();
  }
  if (el.id === "volume") send("volume", +el.value);
  if (el.id === "file" && el.files[0])
    $("csv").value = await el.files[0].text();
});
document.addEventListener("input", (e) => {
  const el = e.target,
    i = el.dataset.answer,
    j = el.dataset.points;
  if (i !== undefined) {
    const a = el.value.trim();
    const points =
      s.fast.bank[i].a.find(
        ([t]) => t.toLowerCase() === a.toLowerCase(),
      )?.[1] || 0;
    draft[i] = [a || "Pass", points];
    $("p" + i).value = points;
  } else if (j !== undefined) draft[j][1] = +el.value;
  else return;
  document
    .querySelectorAll("[data-act=flip],[data-act=second]")
    .forEach(
      (x) =>
        (x.disabled =
          JSON.stringify(draft) !== JSON.stringify(s.fast.rows[s.fast.player])),
    );
  drawPrompt();
});
document.addEventListener("click", (e) => {
  const el = e.target.closest("button");
  if (!el) return;
  if (el.id === "default-title") {
    send("boardTitle", "");
    return;
  }
  if (el.dataset.tab) {
    tab = el.dataset.tab;
    draw();
    return;
  }
  let t = el.dataset.act,
    v = el.dataset.v;
  if (!t) return;
  if (t === "pick") {
    selected = +v;
    draw();
    return;
  }
  if (selected >= 0 && (t === "miss" || t === "firstStrike")) return;
  if (t === "fill") {
    const [i, j] = v.split(",").map(Number);
    draft[i] = [...s.fast.bank[i].a[j]];
    draw();
    return;
  }
  if (t === "download") {
    const csv = [
      "question,answer,points",
      ...s.deck.flatMap((q) =>
        q.a.map(([a, n]) =>
          [q.q, a, n]
            .map((x) => '"' + String(x).replaceAll('"', '""') + '"')
            .join(","),
        ),
      ),
    ].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "feud-questions.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    return;
  }
  if (
    ["import", "starter", "reset"].includes(t) &&
    !confirm("Restart this match and clear scores and undo history?")
  )
    return;
  if (t === "award" && !confirm("Award this bank now?")) return;
  if (t === "save") v = draft;
  else if (t === "import") v = $("csv").value;
  else if (t !== "music" && t !== "motion") v = +v;
  if (t === "undo" || t === "fast") draft = null;
  if (send(t, v) && ["reset", "import", "starter"].includes(t)) {
    next = undefined;
    tab = "show";
  }
});
