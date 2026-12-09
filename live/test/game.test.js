import test from "node:test";
import assert from "node:assert/strict";
import { initial, act, audience, importDeck } from "../game.js";
function match() {
  const s = initial(),
    go = (type, v, now) => act(s, { type, v }, now);
  go("start", 0);
  go("arm");
  go("hit", 1);
  return { s, go };
}
test("First buzz locks, higher answer gets choice, pass, double points, steal, frozen bank", () => {
  const { s, go } = match();
  assert.throws(() => go("hit", 0));
  go("reveal", 2);
  assert.equal(s.side, 0);
  go("reveal", 0);
  assert.equal(s.phase, "choice");
  go("play", 1);
  go("mult", 2);
  for (let i = 0; i < 3; i++) go("miss");
  assert.equal(s.side, 0);
  go("reveal", 1);
  assert.equal(s.scores[0], 148);
  go("rest");
  assert.equal(s.pot, 148);
  assert.throws(() => go("award", 0));
});
test("Face-off misses do not count as strikes, failed steal awards defending team", () => {
  const { s, go } = match();
  go("miss");
  go("reveal", 1);
  assert.equal(s.strikes, 0);
  go("play", 0);
  for (let i = 0; i < 4; i++) go("miss");
  assert.deepEqual(s.scores, [22, 0]);
});
test("Private prompts and unrevealed scores stay off the TV", () => {
  const { s, go } = match();
  assert(!JSON.stringify(audience(s)).includes("kitchen"));
  go("question");
  go("reveal", 0);
  assert.deepEqual(audience(s).tiles[0], ["Refrigerator", 38]);
  assert(!JSON.stringify(audience(s)).includes("Stove"));
});
test("Sudden death alternates until the top answer", () => {
  const { s, go } = match();
  go("sudden", 0);
  go("arm");
  go("hit", 0);
  const before = structuredClone(s);
  assert.throws(() => go("reveal", 1), /Only #1/);
  assert.deepEqual(s, before);
  assert.equal(go("miss"), "strike");
  assert.equal(go("reveal", 0), "clear");
  assert.equal(go("reveal", 1), "ding");
  assert.deepEqual(s.scores, [0, 38]);
});
test("Timer pause, two private runs, duplicate rejection, sequential scoring and win", () => {
  const { s, go } = match();
  go("fast");
  go("timer", 0, 500);
  go("timer", 0, 4500);
  assert.equal(s.fast.left, 16000);
  const answers = Array.from({ length: 5 }, (_, i) => ["private" + i, 20]);
  go("save", answers);
  assert(!JSON.stringify(audience(s)).includes("private"));
  go("flip");
  assert.deepEqual(audience(s).fast.rows[0][0], ["private0", null]);
  for (let i = 1; i < 10; i++) go("flip");
  go("second");
  assert.equal(s.fast.left, 25000);
  assert(!JSON.stringify(audience(s)).includes("private"));
  assert.throws(() => go("save", answers));
  go(
    "save",
    answers.map(([a, n]) => [a + "b", n]),
  );
  for (let i = 0; i < 9; i++) go("flip");
  assert.equal(go("flip"), "final");
  assert.equal(audience(s).fast.total, 200);
});
test("CSV accepts quoted commas and ranks by points", () => {
  assert.deepEqual(
    importDeck('question,answer,points\n"One, two",B,1\n"One, two",A,2')[0].a,
    [
      ["A", 2],
      ["B", 1],
    ],
  );
  assert.throws(() => importDeck("question,answer,points\na,b,-1"));
});

test("Room titles default for older games and survive rounds and deck changes", () => {
  const s = initial();
  delete s.boardTitle;
  assert.equal(audience(s).boardTitle, "THE BIG BOARD");
  act(s, { type: "boardTitle", v: "  Woodmark   Church  " });
  for (const cmd of [
    { type: "start", v: 0 },
    { type: "reset" },
    { type: "import", v: "question,answer,points\nFruit,Apple,10" },
    { type: "starter" },
  ]) {
    act(s, cmd);
    assert.equal(audience(s).boardTitle, "WOODMARK CHURCH");
  }
  assert.throws(() => act(s, { type: "boardTitle", v: "X".repeat(41) }));
  assert.throws(() => act(s, { type: "boardTitle", v: 42 }));
  act(s, { type: "boardTitle", v: "   " });
  assert.equal(audience(s).boardTitle, "THE BIG BOARD");
});

test("A face-off can start three-strike play in one tap, with one chance to steal", () => {
  const { s, go } = match();
  assert.equal(go("firstStrike"), "strike");
  assert.deepEqual([s.phase, s.side, s.strikes], ["play", 1, 1]);
  assert.throws(() => go("firstStrike"));
  go("reveal", 0);
  assert.equal(s.strikes, 1);
  go("miss");
  assert.deepEqual([s.phase, s.side, s.strikes], ["play", 1, 2]);
  go("miss");
  assert.deepEqual([s.phase, s.side, s.strikes], ["steal", 0, 3]);
  const before = structuredClone(s);
  go("reveal", 1);
  assert.deepEqual(s.scores, [60, 0]);
  assert.equal(s.phase, "won");
  assert.throws(() => go("miss"));
  act(before, { type: "miss" });
  assert.deepEqual(before.scores, [0, 38]);
  assert.equal(before.phase, "won");
  go("sudden", 1);
  go("arm");
  go("hit", 0);
  assert.throws(() => go("firstStrike"));
});

test("Every listed answer reveals without striking in an ordinary face-off, play or steal", () => {
  for (const phase of ["face", "play", "steal", "won"]) {
    for (let i = 0; i < initial().deck[0].a.length; i++) {
      const { s, go } = match();
      if (phase !== "face") {
        go("play", 1);
        go("miss");
        if (phase !== "play") {
          go("miss");
          go("miss");
          if (phase === "won") go("miss");
        }
      }
      const strikes = s.strikes;
      assert.equal(go("reveal", i), phase === "steal" ? "clear" : "ding");
      assert.deepEqual(audience(s).tiles[i], s.deck[0].a[i]);
      assert.equal(s.strikes, strikes);
      assert.equal(s.pot, phase === "won" ? 0 : s.deck[0].a[i][1]);
      const after = structuredClone(s);
      assert.throws(() => go("reveal", i));
      assert.deepEqual(s, after);
    }
  }
});
