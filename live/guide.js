// Private cues shared by the browser and iPad. The spoken line is separate
// from operator instructions. Older hosts still receive their round script.
import { fastPublic } from "./game.js";
const cue = (line, label, action, value = 0, hint = "") => ({
  line,
  label,
  action,
  value,
  hint,
});
const pts = (n) => n + (n === 1 ? " point" : " points");
const rules = [
  [
    "We’re looking for the most popular answers. The higher the answer, the more points it can put in the bank!",
    "Explain the face-off",
  ],
  [
    "One player from each side, come on down! Buzz first and you get the first guess. The higher answer gets to play or pass.",
    "Explain strikes and steals",
  ],
  [
    "Three misses and the other team gets one shot at the whole bank. One answer can turn this game around!",
    "Explain how to win",
  ],
  [
    "Win the round and the bank goes on your scoreboard. The team with the most points at the end takes the game. Let’s play!",
    "Return TV to board",
  ],
];
function audience(s, p) {
  if (p.phase === "open") {
    const fixed = p.questions.every((q) => q.options.length);
    const how = fixed
      ? "Pick your favorite on your phone."
      : p.shareAnswers
        ? "Add your answer or vote for one you see."
        : "Send in your answer on your phone.";
    return cue(
      "All right, audience, you’re writing the board! " +
        how +
        " Get those votes in before time runs out!",
      "Close voting early",
      "closeVote",
      0,
      "Voting closes automatically. Keep the results private.",
    );
  }
  if (p.phase === "review") {
    const any = p.rows.some((rows) => rows.length);
    return any
      ? cue(
          "That’s time! Let’s see how well our teams know this crowd. Players, get ready!",
          "Choose how to use results",
          "publish",
          0,
          "Review the top eight for each question. Merge similar answers and exclude any you don’t want on TV.",
        )
      : cue(
          "Looks like we need another shot at that one. Keep those phones handy!",
          "Review empty survey",
          "publish",
          0,
          "No votes came in. Discard this empty survey to try again.",
        );
  }
  if (!["intro", "won", "final", "ready"].includes(s.phase))
    return cue(
      "Let’s finish this round before we go back to the audience.",
      "Return to the game",
      "returnGame",
    );
  const invitation =
    "Phones out, everybody! Scan the QR code on the screen or join with code " +
    p.code +
    ". Your answers are going to be part of our game!";
  return p.display
    ? cue(
        invitation,
        "Open voting",
        "openVote",
        0,
        "Check the questions and voting time before sending.",
      )
    : cue(
        "This time, you’re our survey. Get your phones ready!",
        "Show audience QR on TV",
        "showQR",
      );
}
function fast(s) {
  const f = s.fast,
    k = f.player,
    n = f.steps[k],
    i = f.ask ?? 0;
  const total = fastPublic(f).total;
  const review = cue(
    "Let’s see how you did! We asked five questions. Here come your answers.",
    "Save five answers",
    "saveFast",
    0,
    "Check all five answers and scores. Blank answers count as passes.",
  );
  const dirty = cue(
    "Hang on, let’s make sure we’ve got that right!",
    "Save corrections",
    "saveFast",
    0,
    "Save your edits before continuing.",
  );
  let show;
  if (n === 10) {
    if (!k)
      show = cue(
        pts(f.rows[k][4][1]) +
          "! Give it up for our first player! You put " +
          pts(total) +
          " on the board. " +
          (total >= 200
            ? "We’ve hit the target! Let’s see how high we can go."
            : "We need " + pts(200 - total) + " more."),
        "Hide board for player 2",
        "second",
        0,
        "Hide the first player’s answers before player two comes back.",
      );
    else {
      const tie = s.scores[0] === s.scores[1];
      show = cue(
        pts(f.rows[k][4][1]) +
          "! " +
          (total >= 200
            ? "You did it! " +
              pts(total) +
              "! That’s a Fast Money win! Make some noise for both players!"
            : "You finished with " +
              pts(total) +
              ". We needed 200. Give both players a big hand!"),
        tie ? "Choose a tiebreaker" : "Show champions",
        tie ? "roundMenu" : "finish",
        0,
        tie
          ? "The team scores are tied. Pick an unused question and choose Sudden death, or correct scores in setup."
          : "The championship goes to " +
              s.names[+(s.scores[1] > s.scores[0])] +
              " based on the team scores.",
      );
    }
  } else if (n > 0 || (!f.until && f.saved)) {
    const j = Math.floor(n / 2),
      [answer] = f.rows[k][j];
    show =
      n % 2
        ? cue(
            answer === "Pass"
              ? "We passed on this one. Let’s check the board."
              : "You said “" + answer + ".” Survey says…",
            "Reveal points " + (j + 1),
            "flip",
            0,
            pts(total) + " revealed so far. Read the points after the flip.",
          )
        : cue(
            (n ? pts(f.rows[k][j - 1][1]) + "! " : "") +
              (j === 4 ? "One last answer. " : "") +
              "We asked…\n" +
              f.bank[j].q,
            "Reveal answer " + (j + 1),
            "flip",
            0,
            pts(total) + " revealed so far.",
          );
  } else if (i === 5 || (!f.until && !f.left)) show = review;
  else if (f.until) {
    show = cue(
      f.bank[i].q,
      i === 4 ? "Finish questions" : "Ask question " + (i + 2),
      "nextAsk",
      0,
      "Player " +
        (k + 1) +
        " · Question " +
        (i + 1) +
        " of 5" +
        (k
          ? " · Player one said “" +
            f.rows[0][i][0] +
            "”. For a repeat, tap Duplicate sound and ask again."
          : " · They can pass. Record answers now or after the clock."),
    );
  } else {
    const paused = i > 0 || f.left < (k ? 25000 : 20000);
    const welcome = k
      ? "Welcome back! Same five questions, 25 seconds. If you hear the buzzer, give me a different answer. Ready?"
      : "It’s Fast Money! Five questions, 20 seconds. Give me the first answer that comes to mind. You can pass. Together you’re going for 200 points. Ready?";
    show = cue(
      paused ? "Let’s pick up where we left off. Ready?" : welcome,
      paused
        ? "Resume clock"
        : "Start " + (k ? 25 : 20) + "s and ask question 1",
      "timer",
      0,
      paused
        ? "Resume to continue, or finish questions to score."
        : (k
            ? "Keep player one’s answers hidden."
            : "Move player two out of earshot before starting.") +
            " First question · " +
            f.bank[0].q,
    );
  }
  // Expiry happens between messages. Clients switch locally on the same
  // deadline as the TV clock. Saved answers can proceed straight to reveals.
  const first = cue(
    "We asked…\n" + f.bank[0].q,
    "Reveal answer 1",
    "flip",
    0,
    "The clock is over. Check your saved answers before revealing.",
  );
  return { show, expired: f.saved ? first : review, dirty };
}
export function guide(s, p, venue) {
  const survey = audience(s, p);
  const result = { survey };
  if (s.rules >= 0) {
    const [line, label] = rules[s.rules];
    result.show = cue(line, label, "rules", s.rules === 3 ? -1 : s.rules + 1);
  } else if (s.phase === "intro") {
    result.show = cue(
      s.explained
        ? "All right, you know the rules. Let’s get our first question ready!"
        : "Welcome" +
            (venue ? " to " + venue : "") +
            ", everybody! Let’s hear it for " +
            s.names[0] +
            "! And on the other side, make some noise for " +
            s.names[1] +
            "! Who’s ready to play?",
      "Choose how to start",
      "roundMenu",
      0,
      s.explained
        ? "Ask the audience or choose a prepared question."
        : "Introduce both teams. You can explain the rules, ask the audience or start with a prepared question.",
    );
  } else if (s.phase === "final") {
    const w = s.winner;
    result.show = cue(
      "Your champions, with " +
        pts(s.scores[w]) +
        "… " +
        s.names[w] +
        "! Give it up for " +
        s.names[1 - w] +
        " too, and for everyone who played along!",
      "Wrap up or keep playing",
      "roundMenu",
      0,
      "Leave the champions on TV, play another round or choose Fast Money.",
    );
  } else if (s.phase === "fast") Object.assign(result, fast(s));
  return result;
}
