import test from "node:test";
import assert from "node:assert/strict";
import { initial, act, audience } from "../game.js";
import { boards } from "../polls.js";
import { hostPrompt } from "../host-prompt.js";

test("Count actual ballots for each saved question before merging, exclusion and the top-eight cutoff", () => {
  const questions = [
    { q: "What is the song of the year?" },
    { q: "Name a fruit" },
  ];
  const rows = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    label: "Song " + i,
    count: i + 1,
  }));
  const deck = boards(
    { phase: "review", questions },
    [rows, [{ id: 20, label: "Apple", count: 1 }]],
    { 1: "", 2: "Song 2" },
  );
  assert.deepEqual(
    deck.map((q) => q.respondents),
    [78, 1],
  );
  const s = initial(JSON.parse(JSON.stringify(deck)));
  act(s, { type: "start", v: 0 });
  const { intro, line } = hostPrompt(s, "Woodmark");
  assert.equal(intro, line);
  assert.match(intro, /78 people at Woodmark/);
  assert.match(intro, /top 8 answers/);
  assert.ok(intro.endsWith(questions[0].q));
  assert.doesNotMatch(intro, /Song 2/);
  assert.doesNotMatch(
    JSON.stringify(audience(s)),
    /respondents|hostPrompt|Woodmark/,
  );
  act(s, { type: "start", v: 1 });
  assert.match(
    hostPrompt(s, "").line,
    /one person one question.*One answer.*two points/,
  );
  assert.doesNotMatch(hostPrompt(s, "").line, / at /);
});
test("No invented turnout on starter or legacy rounds, and sudden death overrides scoring", () => {
  const s = initial();
  assert.equal(hostPrompt(s, "Woodmark"), null);
  act(s, { type: "start", v: 0 });
  assert.doesNotMatch(hostPrompt(s, "Woodmark").intro, /people|Woodmark|vote/);
  s.deck = [{ ...s.deck[0], survey: true }];
  act(s, { type: "sudden", v: 0 });
  assert.match(
    hostPrompt(s, "Woodmark").intro,
    /our audience at Woodmark.*sudden death/,
  );
  assert.doesNotMatch(hostPrompt(s, "Woodmark").intro, /people|worth/);
});
test("Live cues track the face-off, choice, strikes, steal and winning bank", () => {
  const s = initial([
    {
      q: "Name a fruit",
      a: [
        ["Apple", 4],
        ["Pear", 3],
        ["Lime", 2],
      ],
      survey: true,
      respondents: 9,
    },
  ]);
  const go = (type, v) => act(s, { type, v }),
    cue = () => hostPrompt(s, "Woodmark").line;
  go("start", 0);
  go("mult", 3);
  const intro = cue();
  assert.match(intro, /three points/);
  go("arm");
  assert.equal(cue(), intro);
  go("hit", 0);
  assert.match(cue(), /Red, what/);
  go("reveal", 0);
  assert.match(cue(), /play or pass to Blue/);
  go("play", 0);
  go("miss");
  go("miss");
  assert.match(cue(), /Two strikes/);
  go("miss");
  assert.match(cue(), /Blue.*steal 12 points/);
  go("reveal", 1);
  assert.match(cue(), /Blue.*21 points/);
  assert.equal(hostPrompt(s, "Woodmark").intro, intro);
});
