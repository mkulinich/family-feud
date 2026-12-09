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
  assert.match(hostPrompt(s, "").line, /one person.*One answer.*two points/);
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
  assert.match(cue(), /Red.*answer/);
  go("reveal", 0);
  assert.match(cue(), /Number one!.*Play.*pass.*Blue/);
  go("play", 0);
  go("miss");
  go("miss");
  assert.match(cue(), /Two strikes/);
  go("miss");
  assert.match(cue(), /Blue.*12 points.*steal/);
  go("reveal", 1);
  assert.match(cue(), /Blue.*21 points/);
  assert.equal(hostPrompt(s, "Woodmark").intro, intro);
});

test("Twelve different audience openings stay put through arming, settings and reconnects", () => {
  const q = {
    q: "What is the song of the year?",
    survey: true,
    respondents: 86,
    a: [
      ["Secret A", 40],
      ["Secret B", 30],
    ],
  };
  const s = initial([q]),
    openings = new Set();
  for (let i = 0; i < 12; i++) {
    act(s, { type: "start", v: 0 });
    // Keep every fact identical so only the wording can make the lines distinct.
    act(s, { type: "mult", v: 1 });
    const prompt = hostPrompt(s, "Woodmark", "ROOM");
    openings.add(prompt.intro);
    assert.match(prompt.intro, /86 people at Woodmark.*2 answers/);
    assert.ok(prompt.intro.endsWith(q.q));
    assert.doesNotMatch(prompt.intro, /Secret|undefined/);
    act(s, { type: "arm" });
    act(s, { type: "question" });
    act(s, { type: "mute" });
    assert.deepEqual(
      hostPrompt(JSON.parse(JSON.stringify(s)), "Woodmark", "ROOM"),
      prompt,
    );
    assert.deepEqual(
      hostPrompt({ ...s, lastPlay: undefined }, "Woodmark", "ROOM"),
      prompt,
    );
  }
  assert.equal(openings.size, 12);
});

test("A pass, last slot, failed steal and successful steal each get their own call", () => {
  const s = initial([
    {
      q: "Name a fruit",
      a: [
        ["Apple", 4],
        ["Pear", 3],
        ["Lime", 2],
      ],
    },
  ]);
  const go = (type, v) => act(s, { type, v }),
    line = () => hostPrompt(s, "").line;
  go("start", 0);
  go("arm");
  go("hit", 0);
  go("reveal", 1);
  assert.match(line(), /number 2.*Blue/i);
  go("reveal", 0);
  go("play", 0);
  assert.match(line(), /Blue passes.*Red/);
  assert.match(line(), /One spot left/);
  go("miss");
  assert.match(line(), /strike one/i);
  go("miss");
  assert.match(line(), /two strikes/i);
  go("miss");
  const before = structuredClone(s);
  go("miss");
  assert.match(line(), /No steal.*Red.*7 points/);
  const defended = line();
  Object.assign(s, before);
  go("reveal", 2);
  assert.match(line(), /stole it.*Blue.*9 points/);
  assert.notEqual(line(), defended);
  assert.ok(!("beat" in audience(s)));
});

test("Intro and play calls rotate on starter boards and never reveal hidden answers", () => {
  const s = initial([
    {
      q: "Name a fruit",
      a: [
        ["Apple", 4],
        ["Pear", 3],
        ["Lime", 2],
        ["Plum", 1],
      ],
    },
  ]);
  const go = (type, v) => act(s, { type, v }),
    line = () => hostPrompt(s, "Woodmark").line;
  let previous = [];
  for (let i = 0; i < 10; i++) {
    go("start", 0);
    const lines = [line()];
    go("arm");
    go("hit", 0);
    lines.push(line());
    go("reveal", 0);
    lines.push(line());
    go("play", 0);
    lines.push(line());
    go("reveal", 1);
    lines.push(line());
    go("miss");
    lines.push(line());
    go("miss");
    lines.push(line());
    go("miss");
    lines.push(line());
    go("miss");
    lines.push(line());
    for (const [j, text] of lines.entries()) {
      assert.notEqual(text, previous[j]);
      assert.doesNotMatch(text, /Apple|Pear|Lime|Plum|Woodmark|undefined/);
    }
    previous = lines;
  }
});
