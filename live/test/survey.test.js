import test from "node:test";
import assert from "node:assert/strict";
import { makePoll, ballot, boards, publicPoll } from "../polls.js";
import { rank, key } from "../assets/survey.js";
import { initial, act, audience } from "../game.js";
const input = {
  questions: [
    { q: "A pet?", options: [] },
    { q: "Color?", options: ["Red", "Blue"] },
  ],
  duration: 120,
};
test("Deadline is exclusive, previous ballots expire and choices are enforced", () => {
  const p = makePoll(input, 1000),
    v = { id: p.id, index: 0, answer: "  DoG! " };
  assert.deepEqual(ballot(p, v, 120999), [0, "dog", "DoG!"]);
  assert.throws(() => ballot(p, v, 121000));
  assert.throws(() => ballot(p, { ...v, id: "old" }, 1001));
  assert.throws(() => ballot(p, { ...v, index: 1 }, 1001));
  assert.equal(key("  Hot   DOGS. "), "hot dogs");
  assert.equal(publicPoll(p, "ABCDEF").prompt, "");
  assert(!JSON.stringify(publicPoll(p, "ABCDEF")).includes("Color?"));
});
test("Moderation merges before truncation, exclusions promote lower answers, ties preserve arrival order", () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    label: "Item " + i,
    count: 1,
  }));
  const a = rank(rows, { 1: "", 10: "Item 8", 11: "Item 8" });
  assert.equal(a.length, 8);
  assert.deepEqual(a[0], ["Item 8", 3]);
  assert.deepEqual(a[1], ["Item 1", 1]);
  assert.deepEqual(a.at(-1), ["Item 7", 1]);
});
test("Empty questions skipped, hidden answers score actual votes and do not replace Fast Money", () => {
  const p = { ...makePoll(input), phase: "review" },
    s = initial(),
    last = s.deck.slice(-5);
  s.deck.push(...boards(p, [[{ id: 1, label: "Cat", count: 126 }], []], {}));
  assert.equal(s.deck.length, 21);
  const go = (type, v) => act(s, { type, v });
  go("start", 20);
  assert.deepEqual(audience(s).tiles, [null]);
  go("arm");
  go("hit", 0);
  go("reveal", 0);
  assert.equal(s.scores[0], 126);
  go("fast");
  assert.deepEqual(s.fast.bank, last);
});

test("Audience names accept words, digits and legacy codes without changing leading zeros", async () => {
  const { audienceCode } = await import("../assets/survey.js");
  for (const [input, result] of [
    [" jesus ", "JESUS"],
    ["2027", "2027"],
    ["001", "001"],
    ["AB2D3F", "AB2D3F"],
    ["Woodmark2027", "WOODMARK2027"],
  ])
    assert.equal(audienceCode(input), result);
  for (const value of [
    "",
    "AA",
    "ABCDEFGHIJKLM",
    "A B",
    "../vote",
    "a?b",
    "ééé",
    12,
    null,
  ])
    assert.equal(audienceCode(value), "");
});
test("Live phone lists contain only visible, distinct group labels in arrival order while open", async () => {
  const { suggestions } = await import("../polls.js");
  const p = makePoll(input);
  const rows = [
    [
      { id: 3, label: "Dog", count: 8 },
      { id: 1, label: "Cat", count: 1 },
      { id: 2, label: "Hidden", count: 2 },
    ],
    [{ id: 4, label: "Red", count: 2 }],
  ];
  p.hidden = [2];
  assert.deepEqual(suggestions(p, rows), [["Cat", "Dog"], []]);
  assert.deepEqual(suggestions({ ...p, shareAnswers: false }, rows), []);
  assert.deepEqual(suggestions({ ...p, phase: "review" }, rows), []);
});
