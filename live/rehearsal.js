// Isolated, temporary display checks. These sockets never see a live room,
// use no game storage and relay only fixed cues and numeric timing summaries.
import { initial, act, audience } from "./game.js";
const roles = ["tv", "red", "blue"];
export function sequence(role) {
  const s = initial();
  s.names = ["Woodmark", "Seattle"];
  s.music = "auto";
  s.motion = "full";
  const steps = [];
  let at = 0;
  function step(ms, type, v) {
    const cue = type ? act(s, { type, v }) : "";
    const i = roles.indexOf(role) - 1;
    const view =
      i < 0
        ? audience(s)
        : {
            name: s.names[i],
            motion: s.motion,
            score: s.scores[i],
            phase: s.phase,
            n: s.n,
            active: s.side === i,
            winner: s.winner === i,
            strikes: s.strikes,
          };
    steps.push({
      at,
      frame: structuredClone({ s: view, cue, survey: { display: false } }),
    });
    at += ms;
  }
  step(700);
  step(500, "start", 0);
  step(400, "question");
  step(350, "arm");
  step(650, "hit", 0);
  step(1050, "reveal", 0);
  step(450, "play", 1);
  for (let i = 0; i < 3; i++) step(i === 2 ? 2050 : 1770, "miss", 0);
  step(4200, "reveal", 1);
  step(600, "start", 1);
  step(450, "play", 0);
  for (let i = 0; i < 3; i++) step(i === 2 ? 2050 : 1770, "miss", 0);
  step(4300, "miss", 0);
  // Skip directly to the decisive Fast Money reveal. Use the real game
  // transitions so the TV and both score monitors celebrate together.
  act(s, { type: "fast" });
  for (let player = 0; player < 2; player++) {
    if (player) act(s, { type: "second" });
    for (const type of ["timer", "nextAsk", "finishQuestions"])
      act(s, { type });
    act(s, {
      type: "save",
      v: ["Sunday", "Coffee", "Music", "Family", "Seattle"].map((a, i) => [
        player ? ["Friday", "Tea", "Dancing", "Friends", "Tacoma"][i] : a,
        20,
      ]),
    });
    for (let i = 0; i < (player ? 8 : 10); i++) act(s, { type: "flip", v: 0 });
  }
  step(950);
  step(950, "flip", 0);
  step(5900, "flip", 0);
  step(5200, "finish");
  return { steps, duration: at };
}
export class Rehearsal {
  peers = new Map();
  run = 0;
  running = false;
  send(peer, data) {
    if (peer.ws.readyState === 1) peer.ws.send(JSON.stringify(data));
  }
  broadcast(data) {
    for (const p of this.peers.values()) this.send(p, data);
  }
  status() {
    this.broadcast({
      type: "status",
      roles: [...this.peers].filter(([, p]) => p.ready).map(([role]) => role),
      running: this.running,
    });
  }
  cancel() {
    this.running = false;
    this.broadcast({ type: "cancel" });
    this.status();
  }
  connect(role) {
    if (
      !roles.includes(role) ||
      this.peers.has(role) ||
      (!this.peers.has("tv") && role !== "tv")
    )
      return new Response("Check the rehearsal number or screen.", {
        status: 409,
      });
    const [client, ws] = Object.values(new WebSocketPair());
    const peer = { ws };
    this.peers.set(role, peer);
    ws.accept();
    const timeout = setTimeout(
      () => ws.close(1000, "Rehearsal expired"),
      30 * 60 * 1000,
    );
    ws.addEventListener("close", () => {
      clearTimeout(timeout);
      if (this.peers.get(role) !== peer) return;
      this.peers.delete(role);
      this.cancel();
      if (role === "tv")
        for (const other of this.peers.values())
          other.ws.close(1000, "Board left");
    });
    ws.addEventListener("message", ({ data }) => {
      if (typeof data !== "string" || data.length > 1024) return;
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (msg?.type === "ready" && !peer.ready) {
        peer.ready = true;
        this.status();
      }
      if (msg?.type === "ping")
        this.send(peer, {
          type: "time",
          now: Date.now(),
          sent: Number(msg.sent),
        });
      if (msg?.type === "cancel" && this.running) this.cancel();
      if (
        role === "tv" &&
        msg?.type === "start" &&
        !this.running &&
        this.peers.size === 3 &&
        [...this.peers.values()].every((p) => p.ready)
      ) {
        this.running = true;
        this.run++;
        const start = Date.now() + 2000;
        for (const [screen, p] of this.peers) {
          p.done = false;
          this.send(p, {
            type: "start",
            run: this.run,
            start,
            ...sequence(screen),
          });
        }
        this.status();
      }
      if (
        msg?.type === "result" &&
        this.running &&
        msg.run === this.run &&
        !peer.done
      ) {
        const summary = {};
        for (const k of [
          "firstFrame",
          "resolution",
          "width",
          "height",
          "flip",
          "strike",
          "win",
          "drops",
          "frames",
          "videoGap",
          "fallback",
          "late",
          "clips",
          "still",
        ]) {
          const n = msg[k];
          if (!Number.isFinite(n) || n < 0 || n > 1000000) return;
          summary[k] = Math.round(n);
        }
        peer.done = true;
        this.broadcast({ type: "result", role, ...summary });
        if ([...this.peers.values()].every((p) => p.done)) {
          this.running = false;
          this.status();
        }
      }
    });
    this.status();
    return new Response(null, { status: 101, webSocket: client });
  }
}
