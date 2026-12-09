import test from "node:test";
import assert from "node:assert/strict";
import { sequence } from "../rehearsal.js";

test("the three rehearsal timelines use the same beats and score both steals and Fast Money", () => {
  const [board, red, blue] = ["tv", "red", "blue"].map(sequence);
  for (const side of [red, blue]) {
    assert.equal(side.duration, board.duration);
    assert.deepEqual(
      side.steps.map((x) => [x.at, x.frame.cue]),
      board.steps.map((x) => [x.at, x.frame.cue]),
    );
    for (const [i, step] of side.steps.entries()) {
      assert.equal(
        step.frame.s.score,
        board.steps[i].frame.s.scores[side === red ? 0 : 1],
      );
      assert.equal(step.frame.s.strikes, board.steps[i].frame.s.strikes);
    }
  }
  const frames = board.steps.map((x) => x.frame);
  assert.deepEqual(
    frames.filter((x) => x.cue === "strike").map((x) => x.s.strikes),
    [1, 2, 3, 1, 2, 3],
  );
  assert(frames.some((x) => x.cue === "failed"));
  assert(frames.some((x) => x.cue === "clear"));
  assert.equal(frames.at(-2).s.fast.total, 200);
  assert.equal(frames.at(-2).cue, "final");
  assert.equal(frames.at(-1).s.phase, "final");
});
