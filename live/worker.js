import { DurableObject } from "cloudflare:workers";
import { act, initial, audience } from "./game.js";
const base = "/familyfeud/",
  alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const fail = (message, status = 400) => new Response(message, { status });
const hash = async (value) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
export default {
  async fetch(req, env) {
    const u = new URL(req.url),
      path = u.pathname;
    if (path === "/familyfeud" || path === base + "host")
      return Response.redirect(u.origin + path + "/" + u.search, 302);
    if (!path.startsWith(base)) return fail("Missing", 404);
    let file = path.slice(base.length);
    if (file === "create" || file.startsWith("room/")) {
      if (req.headers.get("Origin") !== u.origin)
        return fail("Open the game on this site.", 403);
      const create = file === "create",
        id = create
          ? Array.from(
              crypto.getRandomValues(new Uint8Array(8)),
              (n) => alphabet[n % 32],
            ).join("")
          : file.slice(5);
      if (!/^[A-Z2-9]{8}$/.test(id)) return fail("Check the room code.");
      if (
        (create && req.method !== "POST") ||
        (!create && req.method !== "GET")
      )
        return fail("Use POST", 405);
      u.pathname = "/" + id;
      return env.ROOM.getByName(id).fetch(new Request(u, req));
    }
    if (!file || file === "host/") file += "index.html";
    u.pathname = "/" + file;
    const res = await env.ASSETS.fetch(new Request(u, req)),
      out = new Response(res.body, res);
    out.headers.set("X-Robots-Tag", "noindex, nofollow");
    out.headers.set("Cache-Control", "no-cache, no-transform");
    out.headers.set(
      "Content-Security-Policy",
      "default-src 'self'; connect-src 'self' " +
        (u.protocol === "https:" ? "wss://" : "ws://") +
        u.host +
        "; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    );
    return out;
  },
};
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS game (id INTEGER PRIMARY KEY, data TEXT)",
    );
  }
  read() {
    return JSON.parse(
      this.sql.exec("SELECT data FROM game WHERE id=1").toArray()[0]?.data ||
        "null",
    );
  }
  write(d) {
    this.sql.exec("INSERT OR REPLACE INTO game VALUES(1,?)", JSON.stringify(d));
  }
  async fetch(req) {
    const u = new URL(req.url),
      id = u.pathname.slice(1),
      cookie = "feud_" + id;
    if (req.method === "POST") {
      const key = crypto.randomUUID() + crypto.randomUUID(),
        owner = await hash(key);
      if (this.read()) return fail("Try again", 409);
      this.write({ owner, s: initial(), undo: [], rev: 0 });
      return Response.json(
        { id },
        {
          headers: {
            "Cache-Control": "no-store",
            "Set-Cookie":
              cookie +
              "=" +
              key +
              "; HttpOnly; SameSite=Strict; Path=" +
              base +
              "room/" +
              id +
              "; Max-Age=2592000" +
              (u.protocol === "https:" ? "; Secure" : ""),
          },
        },
      );
    }
    const host = u.searchParams.get("role") === "host",
      proof = host
        ? await hash(
            (req.headers.get("Cookie") || "")
              .split("; ")
              .find((c) => c.startsWith(cookie + "="))
              ?.slice(cookie.length + 1) || "",
          )
        : "";
    const d = this.read();
    if (!d) return fail("Room not found", 404);
    if (host && proof !== d.owner)
      return fail("Use the browser that created this room.", 403);
    if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return fail("WebSocket required", 426);
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws, [host ? "host" : "tv"]);
    this.send(ws, d);
    this.presence();
    return new Response(null, { status: 101, webSocket: client });
  }
  host(ws) {
    return this.ctx.getTags(ws).includes("host");
  }
  presence() {
    const count = this.ctx
      .getWebSockets("tv")
      .filter((x) => x.readyState === 1).length;
    for (const w of this.ctx.getWebSockets("host")) this.push(w, { count });
  }
  push(ws, msg) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {}
  }
  send(ws, d, cue = "") {
    const host = this.host(ws);
    this.push(ws, {
      s: host ? d.s : audience(d.s),
      undo: host && !!d.undo.length,
      rev: d.rev,
      arm: d.arm ?? 0,
      cue,
      now: Date.now(),
    });
  }
  webSocketClose(ws, code) {
    try {
      ws.close(code === 1000 ? 1000 : 4000);
    } catch {}
    this.presence();
  }
  webSocketMessage(ws, data) {
    try {
      if (data === "ping") return this.push(ws, { now: Date.now() });
      if (typeof data !== "string" || data.length > 90000)
        throw Error("Message too large.");
      const cmd = JSON.parse(data),
        d = this.read();
      if (!this.host(ws) && cmd.type !== "hit") throw Error("Host only.");
      // A host can show the question while a valid buzz is in flight. Only accept it within the same arming.
      const sameArm =
        cmd.type === "hit" && d.s.phase === "armed" && cmd.arm === d.arm;
      if (cmd.rev !== d.rev && !sameArm) {
        this.send(ws, d);
        throw Error("Board changed. Check the current play.");
      }
      let cue = "";
      if (cmd.type === "undo") {
        if (!d.undo.length) throw Error("Nothing to undo.");
        d.s = { ...d.undo.pop(), deck: d.s.deck };
      } else {
        const { deck, ...before } = structuredClone(d.s);
        cue = act(d.s, cmd);
        if (["import", "starter", "reset"].includes(cmd.type)) d.undo = [];
        else {
          d.undo.push(before);
          if (d.undo.length > 32) d.undo.shift();
        }
      }
      d.rev++;
      if (cmd.type === "arm" || cmd.type === "undo") d.arm = d.rev;
      this.write(d);
      for (const w of this.ctx.getWebSockets()) this.send(w, d, cue);
    } catch (e) {
      this.push(ws, { error: e.message });
    }
  }
}
