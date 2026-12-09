// Local rehearsal with 100 independent simulated audience browsers.
import WebSocket from "ws";
import assert from "node:assert/strict";
const origin = "http://localhost:8797",
  base = origin + "/familyfeud/",
  connections = [];
function join(id, role, cookie) {
  const ws = new WebSocket(
    base.replace("http:", "ws:") + "room/" + id + "?role=" + role,
    { origin, headers: cookie ? { Cookie: cookie } : {} },
  );
  connections.push(ws);
  const queue = [],
    waiters = [];
  ws.on("message", (data) => {
    const m = JSON.parse(data);
    if (m.error) throw Error(m.error);
    if (!m.s) return;
    const cb = waiters.shift();
    if (cb) cb(m);
    else queue.push(m);
  });
  return {
    next: () =>
      queue.length
        ? Promise.resolve(queue.shift())
        : new Promise((r) => waiters.push(r)),
    send: (type, v, rev) => ws.send(JSON.stringify({ type, v, rev })),
    close: () => ws.close(),
  };
}
const timer = setTimeout(() => {
  throw Error("Local rehearsal timed out");
}, 45000);
try {
  const response = await fetch(base + "create", {
      method: "POST",
      headers: { Origin: origin },
    }),
    { id } = await response.json();
  const cookie = response.headers.get("set-cookie").split(";")[0];
  const host = join(id, "host", cookie),
    m = await host.next();
  host.send(
    "pollOpen",
    { duration: 10, questions: [{ q: "Pick one", options: [] }] },
    m.rev,
  );
  const { survey } = await host.next();
  host.close();
  await Promise.all(
    Array.from({ length: 100 }, async (_, i) => {
      const phone = join(survey.code, "vote");
      await phone.next();
      phone.send("identify", crypto.randomUUID());
      await phone.next();
      for (let j = 0; j < 2; j++) {
        phone.send("vote", {
          id: survey.id,
          index: 0,
          answer: j ? "Second tap" : "Answer " + (i % 10),
        });
        assert.deepEqual((await phone.next()).s.received, [0]);
      }
      const closed = await phone.next();
      assert.equal(closed.s.phase, "review");
      phone.close();
    }),
  );
  const resumed = join(id, "host", cookie),
    result = await resumed.next();
  assert.deepEqual(result.survey.totals, { people: 100, answers: 100 });
  assert.equal(result.survey.rows[0].length, 10);
  resumed.send("pollPublish", { play: true, edits: {} }, result.rev);
  const board = (await resumed.next()).s.deck.at(-1);
  assert.equal(board.a.length, 8);
  assert(board.a.every(([, n]) => n === 10));
  console.log(
    "100 simulated voters, 100 repeat taps ignored, unattended deadline, room resume and top eight passed.",
  );
} finally {
  clearTimeout(timer);
  for (const w of connections) w.close();
}
