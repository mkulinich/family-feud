// Only the host receives these lines. Rotate by round, with a different
// starting position per room. Reconnecting or opening settings must never
// shuffle a line while the host is reading it.
const pick = (turn, lines) => lines[turn % lines.length];
const points = (n) =>
  n.toLocaleString("en-US") + (n === 1 ? " point" : " points");
const number = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
];

function opening(s, q, venue, turn) {
  const n = q.a.length;
  const board =
    n === 1
      ? "One answer is hiding up there."
      : pick(turn, [
          `The top ${n} answers are on the board.`,
          `We’ve got ${n} answers to uncover.`,
          `I’m looking for the top ${n} answers.`,
          `There are ${n} answers hiding up there.`,
          `I’ve got the top ${n} answers tucked away up there.`,
        ]);
  // Older boards have no turnout. The sum of the visible scores can be lower
  // than the real count when the host excludes answers or more than eight rank.
  const people =
    q.respondents === 1
      ? "one person"
      : q.respondents
        ? q.respondents.toLocaleString("en-US") + " people"
        : "our audience";
  const crowd = people + (venue ? " at " + venue : "");
  const lead = q.survey
    ? pick(turn, [
        `All right, let’s see who knows this crowd! We asked ${crowd} one question.`,
        `If you voted, put on your best poker face. We heard from ${crowd}.`,
        `${s.names[0]}, ${s.names[1]}, send me a player! We heard from ${crowd}.`,
        `Let’s hear it for our players! We put this question to ${crowd}.`,
        `Audience, keep those answers to yourselves! We polled ${crowd}.`,
        `Can you read the room? Let’s see what ${crowd} had to say.`,
        `Who’s got the quickest hand? We’ve counted the votes from ${crowd}.`,
        `How well do you know your neighbors? We polled ${crowd}.`,
        `Step right up! We put this one to ${crowd}.`,
        `If you know it, smile. Don’t shout it! We heard from ${crowd}.`,
        `Let’s put those buzzer fingers to work. We took a poll of ${crowd}.`,
        `Anybody feeling lucky? We ran this one by ${crowd}.`,
      ])
    : pick(turn, [
        "Come on up! Let’s play the face-off.",
        "All right, who’s got the quick hand today?",
        "Let’s hear it for our next two players!",
        "Here we go! Think like the crowd on this one.",
        "Take a good look at that board.",
        "Audience, let’s give them a little encouragement!",
        "I hope those buzzer fingers are warmed up!",
        "Step right up. Let’s see who gets control of the board!",
      ]);
  let stakes = "";
  if (s.sudden)
    stakes = pick(turn, [
      "It’s sudden death! Only the number one answer wins.",
      "Here comes sudden death. Give me number one and the round is yours!",
      "Straight to sudden death! I need the number one answer.",
    ]);
  else if (q.survey) {
    const rate = ["", "one point", "two points", "three points"][s.mult];
    stakes = pick(turn, [
      `Each vote is worth ${rate}.`,
      `We’re giving you ${rate} for every vote!`,
      `You get ${rate} for each vote!`,
      `We’re playing for ${rate} per vote.`,
    ]);
  } else if (s.mult === 2)
    stakes = pick(turn, [
      "Double points this round!",
      "Everything on that board is worth double!",
    ]);
  else if (s.mult === 3)
    stakes = pick(turn, [
      "Triple points!",
      "We’re tripling every point on that board!",
      "Big round here. Points count triple!",
    ]);
  const toss = pick(turn, [
    "Hands on your buzzers!",
    "Ready? Here we go.",
    "Listen closely.",
    "Fingers ready?",
    "Here’s your question.",
    "All right, let’s play!",
    "Buzz in when you’ve got it.",
  ]);
  // Sometimes open with the stakes. Leave a clean pause before the actual question.
  const parts =
    turn % 3 === 2 && (s.sudden || s.mult > 1)
      ? [stakes, lead, board]
      : [lead, board, stakes, turn % 3 === 1 ? "" : toss];
  return parts.filter(Boolean).join(" ") + "\n" + q.q;
}

function inPlay(s, turn, who, other, left) {
  const step = turn + s.shown.length;
  let reaction = "";
  if (s.lastPlay === "firstStrike")
    reaction = pick(turn, [
      `Strike one, ${who}! The board is yours. Shake it off!`,
      `No luck on that one! ${who}, you’re playing with one strike.`,
      `${who}, you’ve got the board. That’s your first strike!`,
    ]);
  else if (s.lastPlay === "pass")
    reaction = pick(turn, [
      `${other} passes! Over to ${who}.`,
      `They’re handing you the board, ${who}!`,
      `${who}, you’re up! ${other} decided to pass.`,
    ]);
  else if (s.lastPlay === "play")
    reaction = pick(turn, [
      `${who} wants to play!`,
      `Let’s go down the line with ${who}.`,
      `All right, ${who}, the board is yours!`,
    ]);
  else if (s.lastPlay === "correct") {
    const rank = s.shown.at(-1) + 1;
    reaction = pick(step, [
      `There it is! Number ${rank}!`,
      `Yes! That brings the bank to ${points(s.pot)}.`,
      `Right up there at number ${rank}! Keep it going, ${who}.`,
      `You got it! ${points(s.pot)} in the bank.`,
      `Look at that! Number ${rank} on the board.`,
      `That’s the one! Let’s hear it for ${who}!`,
    ]);
  } else if (s.strikes === 1)
    reaction = pick(turn, [
      "That’s strike one. Shake it off!",
      "Oh, just missed! That’s your first strike.",
      "One strike. Plenty of room to come back!",
    ]);
  const pressure =
    s.strikes === 2
      ? pick(step, [
          `Two strikes. ${other}, get ready to steal!`,
          `Two strikes, ${who}. One more miss and we go to ${other}.`,
          `Two strikes on the board! ${other}, start talking it over.`,
        ])
      : "";
  const ask =
    left === 1
      ? pick(turn + s.strikes, [
          "One spot left! Can you clear the board?",
          "Just one answer between you and the bank. What is it?",
          "Fill that last spot and the round is yours!",
        ])
      : pick(step + s.strikes, [
          "What else made the board?",
          "Let’s hear your best guess.",
          `Still ${number[left]} up there. Give me one!`,
          "Who’s next? Talk to me!",
          "What do you think they said?",
          "Let’s see if you can light up another spot.",
          "Give me one we haven’t heard yet.",
          "What have you got for me?",
        ]);
  return [reaction, pressure, ask].filter(Boolean).join(" ");
}

function winner(s, turn, who, left) {
  const bank = points(s.pot);
  const wins = {
    stolen: [
      `They stole it! ${who} walks away with ${bank}!`,
      `What a steal! Put ${bank} up there for ${who}!`,
      `How about that? ${who} swoops in and steals ${bank}!`,
    ],
    defended: [
      `No steal! ${who} holds on to ${bank}!`,
      `No luck on the steal! ${who} keeps ${bank}!`,
      `The bank stays put! ${who} takes ${bank}!`,
    ],
    cleared: [
      `That’s the whole board! Give ${who} ${bank}!`,
      `They found every last one! ${who} takes ${bank}!`,
      `Look at that board! ${who} cleared it for ${bank}!`,
    ],
    sudden: [
      `Number one! ${who} wins sudden death and takes ${bank}!`,
      `That’s the answer we needed! ${bank} for ${who}!`,
    ],
    award: [
      `Give it up for ${who}! They take ${bank}!`,
      `Put ${bank} on the board for ${who}!`,
      `That round belongs to ${who}. That’s ${bank}!`,
    ],
  };
  const result = pick(turn, wins[s.lastPlay] ?? wins.award);
  if (!left) return result;
  if (left === 1)
    return (
      result +
      " " +
      pick(turn, [
        "What was that last answer?",
        "Let’s flip that last one!",
        "Who knows the one we missed?",
      ])
    );
  return (
    result +
    " " +
    pick(turn, [
      "Let’s see what else was up there!",
      "Audience, what did we miss?",
      "Who wants to see the rest of the board?",
    ])
  );
}

export function hostPrompt(s, venue, room = "") {
  if (["intro", "final", "fast"].includes(s.phase)) return null;
  const turn =
    [...room].reduce((n, c) => (31 * n + c.charCodeAt(0)) >>> 0, 0) + s.n - 1;
  const q = s.deck[s.i],
    intro = opening(s, q, venue, turn);
  const who = s.names[s.side],
    other = s.names[1 - s.side],
    left = q.a.length - s.shown.length;
  let line = intro;
  switch (s.phase) {
    case "face":
      if (s.sudden)
        line = pick(turn, [
          `${who}, I need number one!`,
          `Only the top answer will do, ${who}. What is it?`,
        ]);
      else if (s.lastPlay === "miss")
        line = pick(turn, [
          `It’s still up for grabs! ${who}, what do you say?`,
          `Over to you, ${who}. Can you take control?`,
          `${who}, here’s your chance! Give me an answer.`,
        ]);
      else if (s.rank != null && s.rank < 99)
        line = pick(turn, [
          `That’s number ${s.rank + 1}! ${who}, can you beat it?`,
          `${who}, give me something higher than number ${s.rank + 1}!`,
        ]);
      else
        line = pick(turn, [
          `${who}, you got in first! What’s your answer?`,
          `I heard that buzzer! Talk to me, ${who}.`,
          `${who}, you’ve got the buzzer. What do you say?`,
          `Let’s hear it, ${who}! What’s up there?`,
          `First buzz goes to ${who}. Give me your best answer!`,
        ]);
      line += "\n" + q.q;
      break;
    case "choice": {
      const top = s.lastPlay === "correct" && s.shown.at(-1) === 0;
      const votes = q.a[0][1];
      const cheer = top
        ? pick(turn, [
            "Number one! ",
            q.survey
              ? `That’s the top answer with ${votes} ${votes === 1 ? "vote" : "votes"}! `
              : "Right at the top! ",
            "There it is, the big one! ",
          ])
        : "";
      line =
        cheer +
        pick(turn, [
          `${who}, you’ve got control! Play it or pass it to ${other}?`,
          `What’s the call, ${who}? Play the board or let ${other} have it?`,
          `${who}, take a look at your team. Are you playing or passing to ${other}?`,
          `It’s your call, ${who}. Keep it and play, or pass to ${other}?`,
        ]);
      break;
    }
    case "play":
      line = inPlay(s, turn, who, other, left) + "\n" + q.q;
      break;
    case "steal": {
      const bank = points(s.pot);
      line =
        pick(turn, [
          `Strike three! ${who}, you’ve got a shot at ${bank}. Give me one answer to steal it!`,
          `That’s three! ${who}, huddle up. There’s a steal on the line with ${bank} in the bank. What’s your answer?`,
          `Hold on, ${other}! ${who} can still steal it. ${bank} in the bank. I need one answer!`,
          `${who}, this is your shot at a steal! With ${bank} already up there, what’s your team’s final answer?`,
        ]) +
        "\n" +
        q.q;
      break;
    }
    case "won":
      line = winner(s, turn, who, left);
      break;
  }
  return { intro, line };
}
