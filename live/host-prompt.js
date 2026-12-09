// Only the host receives the script. Never infer turnout from the top eight.
export function hostPrompt(s, venue) {
  if (["intro", "final", "fast"].includes(s.phase)) return null;
  const q = s.deck[s.i],
    count = q.respondents,
    n = q.a.length;
  const place = venue ? " at " + venue : "";
  const audience =
    count === 1
      ? "one person"
      : count
        ? count.toLocaleString("en-US") + " people"
        : "our audience";
  const opening = q.survey
    ? "We asked " + audience + place + " one question. "
    : "";
  const board =
    n === 1
      ? "One answer is on the board."
      : q.survey
        ? "The top " + n + " answers are on the board."
        : "There are " + n + " answers on the board.";
  const scoring = s.sudden
    ? "It’s sudden death. Only the number one answer wins!"
    : q.survey
      ? "Each vote is worth " +
        ["", "one point", "two points", "three points"][s.mult] +
        "."
      : ["", "", "Points are doubled!", "Points are tripled!"][s.mult];
  const intro =
    [opening + board, scoring, "Hands on your buzzers!"]
      .filter(Boolean)
      .join(" ") +
    "\n" +
    q.q;
  const who = s.names[s.side],
    other = s.names[1 - s.side];
  const bank = s.pot + (s.pot === 1 ? " point" : " points");
  let line = intro;
  switch (s.phase) {
    case "face":
      line =
        who +
        (s.sudden
          ? ", give me the number one answer!"
          : s.shown.length
            ? ", can you give me a higher answer?"
            : ", what’s your answer?") +
        "\n" +
        q.q;
      break;
    case "choice":
      line =
        who +
        ", you’ve got control! Are you going to play or pass to " +
        other +
        "?";
      break;
    case "play":
      line =
        (s.strikes === 2
          ? "Two strikes! One more and " + other + " gets a chance to steal. "
          : "") +
        who +
        ", give me another answer on the board.\n" +
        q.q;
      break;
    case "steal":
      line =
        other +
        ", that’s three strikes! " +
        who +
        ", one answer on the board will steal " +
        bank +
        ". What’s your answer?\n" +
        q.q;
      break;
    case "won":
      line =
        "Give it up for " +
        who +
        "! They take the round with " +
        bank +
        "." +
        (s.shown.length < n ? " Let’s see what else was on the board!" : "");
      break;
  }
  return { intro, line };
}
