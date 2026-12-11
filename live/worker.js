import { Rehearsal } from "./rehearsal.js";
import { DurableObject } from "cloudflare:workers";
import { act, initial, audience, defaultTitle } from "./game.js";
import { guide } from "./guide.js";
import { hostPrompt } from "./host-prompt.js";
import { audienceCode, clean } from "./assets/survey.js";
import { makePoll, ballot, boards, publicPoll, suggestions } from "./polls.js";
const base = "/familyfeud/",
  alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
// Every room keeps its original audience address. A short, reusable name
// is a second public route, with a lifetime matching host access.
const aliasLifetime = 30 * 24 * 60 * 60 * 1000;
const activeAlias = (d) => (d.aliasUntil > Date.now() ? d.alias : "");
const fail = (message, status = 400) => new Response(message, { status });
const hash = async (value) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
// Some asset bindings return the entire file for a byte request. Safari
// probes a few bytes before playing, and seeking needs an exact 206 response.
async function mediaRange(req, res) {
  if (req.method !== "GET" || res.status !== 200) return res;
  res.headers.set("Accept-Ranges", "bytes");
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("Range") || "");
  if (!range || (!range[1] && !range[2])) return res;
  // Only the bundled preview and audio clips reach here. The binding can
  // omit Content-Length. Leave full downloads and native 206 replies streaming.
  const media = await res.blob();
  const size = media.size;
  const first = range[1]
    ? Number(range[1])
    : Math.max(0, size - Number(range[2]));
  const last =
    range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
  if (first > last)
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + size },
    });
  const headers = new Headers(res.headers);
  headers.set("Content-Range", `bytes ${first}-${last}/${size}`);
  headers.set("Content-Length", String(last - first + 1));
  return new Response(media.slice(first, last + 1, media.type), {
    status: 206,
    headers,
  });
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url),
      path = u.pathname;
    if (
      path === "/familyfeud" ||
      ["host", "vote", "red", "blue", "score1", "score2", "listen"].some(
        (x) => path === base + x,
      )
    )
      return Response.redirect(u.origin + path + "/" + u.search, 302);
    if (!path.startsWith(base)) return fail("Missing", 404);
    let file = path.slice(base.length);
    if (file === "check" || file === "check/")
      return Response.redirect(u.origin + base + "listen/check.html", 302);
    const check = /^check\/(\d{6})$/.exec(file);
    if (check) {
      if (
        req.headers.get("Origin") !== u.origin ||
        req.headers.get("Upgrade")?.toLowerCase() !== "websocket"
      )
        return fail("Open the display check on this site.", 403);
      return env.ROOM.getByName("check:" + check[1]).fetch(req);
    }
    const short = /^vote\/([a-z0-9]{3,12})\/?$/i.exec(file);
    if (short)
      return Response.redirect(
        u.origin + base + "vote/?code=" + short[1].toUpperCase(),
        302,
      );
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
      if (!create && u.searchParams.get("role") === "vote") {
        const code = audienceCode(id);
        if (!code || req.method !== "GET")
          return fail("Check the audience code.");
        const target = await env.ROOM.getByName("audience:" + code).lookup();
        if (!target) return fail("Unknown audience code", 404);
        u.pathname = "/" + target;
        u.searchParams.set("audience", code);
        return env.ROOM.getByName(target).fetch(new Request(u, req));
      }
      if (!/^[A-Z2-9]{8}$/.test(id)) return fail("Check the room code.");
      if (
        (create && req.method !== "POST") ||
        (!create && req.method !== "GET")
      )
        return fail("Use POST", 405);
      u.pathname = "/" + id;
      return env.ROOM.getByName(id).fetch(new Request(u, req));
    }
    // score1 and score2 are shorter names for the red and blue displays.
    if (["red/", "blue/", "score1/", "score2/"].includes(file))
      file = "score/index.html";
    if (!file || file === "host/" || file === "vote/" || file === "listen/")
      file += "index.html";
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
        "; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    );
    return /\.(mp4|mp3)$/.test(file) ? mediaRange(req, out) : out;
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
  // Public audience codes resolve only to the voting socket. Never share a TV code with voters.
  async lookup() {
    const entry = await this.ctx.storage.get(["target", "until"]);
    if (entry.get("until") && entry.get("until") <= Date.now()) return null;
    return entry.get("target") || null;
  }
  async reserve(id, until = 0) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const current = await this.lookup();
      if (current && current !== id) return false;
      await this.ctx.storage.put({ target: id, until });
      return true;
    });
  }
  async release(id) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const entry = await this.ctx.storage.get(["target", "until"]);
      if (entry.get("target") === id && entry.get("until"))
        await this.ctx.storage.delete(["target", "until"]);
    });
  }
  async changeCode(ws, cmd) {
    const code = audienceCode(cmd.v);
    if (!code && cmd.v !== "")
      throw Error("Use 3–12 letters A–Z or digits 0–9.");
    const directory = (name) => this.env.ROOM.getByName("audience:" + name);
    // Serialize claims with game updates. The directory also serializes
    // competing rooms, so a failed claim leaves the old link intact.
    await this.ctx.blockConcurrencyWhile(async () => {
      const d = this.read();
      if (cmd.rev !== d.rev) {
        this.send(ws, d);
        this.push(ws, { error: "The game changed. Try saving again." });
        return;
      }
      const id = await directory(d.code).lookup();
      if (!id || code === id) {
        this.push(ws, {
          error: "Choose a separate audience code. Keep the TV code private.",
        });
        return;
      }
      const old = d.alias,
        next = code === d.code ? "" : code,
        until = Date.now() + aliasLifetime;
      if (next && !(await directory(next).reserve(id, until))) {
        this.push(ws, {
          error:
            "That audience code is taken. Try another word or add a number.",
        });
        return;
      }
      d.alias = next;
      d.aliasUntil = next ? until : 0;
      d.rev++;
      this.write(d);
      if (old && old !== next) await directory(old).release(id);
      this.broadcast(d, "audienceCode", true);
    });
  }
  async ensureCode(id) {
    if (this.read().code) return;
    for (let i = 0; i < 5; i++) {
      const code = Array.from(
        crypto.getRandomValues(new Uint8Array(6)),
        (n) => alphabet[n % 32],
      ).join("");
      if (await this.env.ROOM.getByName("audience:" + code).reserve(id)) {
        const d = this.read();
        if (!d.code) {
          d.code = code;
          this.write(d);
        }
        return;
      }
    }
    throw Error("Could not allocate audience code.");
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
    if (u.pathname.startsWith(base + "check/")) {
      this.rehearsal ??= new Rehearsal();
      return this.rehearsal.connect(u.searchParams.get("role"));
    }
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
    const role = u.searchParams.get("role") || "tv";
    if (!["host", "tv", "red", "blue", "vote", "title"].includes(role))
      return fail("Unknown screen");
    if (
      role === "vote" &&
      ![d.code, activeAlias(d)].includes(u.searchParams.get("audience"))
    )
      return fail("This audience code has changed.", 404);
    if (host) await this.ensureCode(id);
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws, [role]);
    this.send(ws, this.read());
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
    for (const w of this.ctx.getWebSockets("host"))
      this.push(w, {
        count,
        screens: ["red", "blue", "vote"].map(
          (role) =>
            this.ctx.getWebSockets(role).filter((x) => x.readyState === 1)
              .length,
        ),
      });
  }
  push(ws, msg) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {}
  }
  totals() {
    return this.sql
      .exec(
        "SELECT count(*) AS answers,count(DISTINCT person) AS people FROM votes",
      )
      .one();
  }
  results(p) {
    const list = p.questions.map(() => []);
    for (const r of this.sql.exec(
      "SELECT question,min(rowid) AS id,answer AS label,count(*) AS count FROM votes GROUP BY question,canonical ORDER BY count DESC,id",
    ))
      list[r.question].push(r);
    return list;
  }
  received(ws) {
    const person = ws.deserializeAttachment()?.person;
    return person
      ? this.sql
          .exec("SELECT question FROM votes WHERE person=?", person)
          .toArray()
          .map((r) => r.question)
      : [];
  }
  send(ws, d, cue = "", shared) {
    const role = this.ctx.getTags(ws)[0],
      p = d.poll,
      info = {
        ...publicPoll(p, activeAlias(d) || d.code),
        customCode: !!activeAlias(d),
      };
    if (role === "title")
      return this.push(ws, { boardTitle: d.s.boardTitle || defaultTitle });
    if (role === "vote")
      return this.push(ws, {
        s: {
          code: info.code,
          permanentCode: d.code,
          phase: info.phase,
          id: info.id,
          until: info.until,
          questions: p?.phase === "open" ? p.questions : [],
          received: p?.id ? this.received(ws) : [],
          shareAnswers: !!p?.shareAnswers && p.phase === "open",
          suggestions:
            shared ??
            (p?.shareAnswers && p.phase === "open"
              ? suggestions(p, this.results(p))
              : []),
        },
        now: Date.now(),
      });
    if (role === "red" || role === "blue") {
      const i = role === "red" ? 0 : 1,
        g = d.s;
      return this.push(ws, {
        s: {
          name: g.names[i],
          motion: g.motion,
          score: g.scores[i],
          phase: g.phase,
          n: g.n,
          active: g.side === i,
          winner: g.winner === i,
          strikes: g.strikes,
          poll: info.display ? info.phase : null,
        },
        cue,
        now: Date.now(),
      });
    }
    const totals = p?.id ? this.totals() : { answers: 0, people: 0 };
    const survey =
      role === "host"
        ? {
            ...info,
            ...p,
            permanentCode: d.code,
            totals,
            rows: p?.id ? this.results(p) : [],
          }
        : { ...info, totals };

    const host = this.host(ws);
    const venue = d.venue ?? "Woodmark";
    this.push(ws, {
      s: host
        ? {
            ...d.s,
            venue,
            guide: guide(d.s, survey, venue),
            hostPrompt: hostPrompt(d.s, venue, d.code),
          }
        : audience(d.s),
      survey,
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
  broadcast(d, cue = "", phones = false) {
    const shared =
      phones && d.poll?.shareAnswers && d.poll.phase === "open"
        ? suggestions(d.poll, this.results(d.poll))
        : [];
    for (const w of this.ctx.getWebSockets())
      if (phones || this.ctx.getTags(w)[0] !== "vote")
        this.send(w, d, cue, shared);
  }
  closePoll(d) {
    if (d.poll?.phase !== "open") return;
    d.poll.phase = "review";
    d.rev++;
    this.write(d);
    this.broadcast(d, "pollEnd", true);
  }
  async alarm() {
    const d = this.read();
    if (d?.poll?.phase === "open") {
      if (Date.now() >= d.poll.until) this.closePoll(d);
      else await this.ctx.storage.setAlarm(d.poll.until);
    }
  }
  vote(ws, d, cmd) {
    if (
      cmd.type === "identify" &&
      typeof cmd.v === "string" &&
      /^[a-f0-9-]{36}$/.test(cmd.v)
    ) {
      ws.serializeAttachment({ person: cmd.v });
      return this.send(ws, d);
    }
    const person = ws.deserializeAttachment()?.person;
    if (!person || cmd.type !== "vote") throw Error("Join the audience first.");
    const [i, k, a] = ballot(d.poll, cmd.v);
    const sharing = d.poll.shareAnswers && !d.poll.questions[i].options.length;
    const existing = sharing
      ? this.sql
          .exec(
            "SELECT rowid AS id FROM votes WHERE question=? AND canonical=? ORDER BY rowid LIMIT 1",
            i,
            k,
          )
          .toArray()[0]
      : null;
    if (existing && d.poll.hidden.includes(existing.id))
      throw Error("That answer is no longer available. Choose another.");
    const inserted = this.sql.exec(
      "INSERT OR IGNORE INTO votes VALUES(?,?,?,?)",
      person,
      i,
      k,
      a,
    ).rowsWritten;
    this.send(ws, d);
    if (!inserted) return;
    if (sharing && !existing) {
      const suggestion = { id: d.poll.id, index: i, label: a };
      for (const w of this.ctx.getWebSockets("vote"))
        if (w !== ws) this.push(w, { suggestion });
    }
    const tally = this.totals();
    for (const w of this.ctx.getWebSockets("tv")) this.push(w, { tally });
    const hostTally = { ...tally, liveRows: this.results(d.poll) };
    for (const w of this.ctx.getWebSockets("host"))
      this.push(w, { tally: hostTally });
  }
  survey(d, cmd) {
    const p = d.poll,
      t = cmd.type,
      v = cmd.v;
    if (t === "pollClose") {
      if (p?.phase !== "open") throw Error("Already closed.");
      return this.closePoll(d);
    }
    if (t === "pollHide") {
      if (
        p?.phase !== "open" ||
        !p.shareAnswers ||
        Date.now() >= p.until ||
        v?.poll !== p.id ||
        typeof v.hide !== "boolean" ||
        !this.results(p).some(
          (rows, i) =>
            !p.questions[i].options.length &&
            rows.some((row) => row.id === v.id),
        )
      )
        throw Error("This answer is no longer available.");
      p.hidden = p.hidden.filter((id) => id !== v.id);
      if (v.hide) p.hidden.push(v.id);
      d.rev++;
      this.write(d);
      const shared = suggestions(p, this.results(p));
      for (const role of ["host", "vote"])
        for (const w of this.ctx.getWebSockets(role))
          this.send(w, d, "", shared);
      return;
    }
    if (t === "pollDisplay") {
      d.poll = { ...(p || { phase: "waiting" }), display: !!v };
    } else if (t === "pollOpen") {
      if (p?.id) throw Error("Save or discard the previous survey first.");
      if (!["intro", "won", "final", "ready"].includes(d.s.phase))
        throw Error("Finish this round before sending a survey.");
      d.poll = makePoll(v);
      this.sql.exec(
        "CREATE TABLE IF NOT EXISTS votes(person TEXT,question INTEGER,canonical TEXT,answer TEXT,PRIMARY KEY(person,question))",
      );
      this.sql.exec(
        "CREATE INDEX IF NOT EXISTS vote_answers ON votes(question,canonical)",
      );
      this.sql.exec("DELETE FROM votes");
      this.ctx.storage.setAlarm(d.poll.until);
    } else if (t === "pollPublish" || t === "pollDiscard") {
      if (!p?.id) throw Error("No pending survey.");
      if (t === "pollPublish") {
        const added = boards(p, this.results(p), v.edits || {}),
          first = d.s.deck.length;
        if (v.play && !["intro", "won", "final", "ready"].includes(d.s.phase))
          throw Error("Finish the current round or save for later.");
        d.s.deck.push(...added);
        if (v.play) {
          const { deck, ...before } = structuredClone(d.s);
          d.undo.push(before);
          d.undo = d.undo.slice(-32);
          act(d.s, { type: "start", v: first });
        }
      }
      this.sql.exec("DELETE FROM votes");
      this.ctx.storage.deleteAlarm();
      d.poll = null;
    } else throw Error("Unknown survey action.");
    d.rev++;
    this.write(d);
    this.broadcast(
      d,
      t === "pollPublish" && v.play ? "round" : t === "pollOpen" ? "turn" : "",
      true,
    );
  }
  async webSocketMessage(ws, data) {
    try {
      if (data === "ping") {
        // The alarm closes unattended surveys. A connected host can also finish a delayed alarm.
        if (this.host(ws)) {
          const d = this.read();
          if (d?.poll?.phase === "open" && Date.now() >= d.poll.until)
            this.closePoll(d);
        }
        return this.push(ws, { now: Date.now() });
      }
      if (typeof data !== "string" || data.length > 90000)
        throw Error("Message too large.");
      const cmd = JSON.parse(data),
        d = this.read();
      const role = this.ctx.getTags(ws)[0];
      if (role === "vote") return this.vote(ws, d, cmd);
      if (!this.host(ws) && !(role === "tv" && cmd.type === "hit"))
        throw Error("Host only.");
      // A host can show the question while a valid buzz is in flight. Only accept it within the same arming.
      const sameArm =
        cmd.type === "hit" && d.s.phase === "armed" && cmd.arm === d.arm;
      if (cmd.rev !== d.rev && !sameArm) {
        this.send(ws, d);
        throw Error("Board changed. Check the current play.");
      }
      if (cmd.type === "venue") {
        // Private room setting. Leave the TV, buzzers, and gameplay undo untouched.
        d.venue = cmd.v === "" ? "" : clean(cmd.v, 40);
        this.write(d);
        for (const w of this.ctx.getWebSockets("host"))
          this.send(w, d, "venue");
        return;
      }
      if (cmd.type === "audienceCode") return await this.changeCode(ws, cmd);
      if (cmd.type?.startsWith("poll")) return this.survey(d, cmd);
      if (
        d.poll?.display &&
        !["mute", "music", "volume", "motion", "boardTitle"].includes(cmd.type)
      )
        throw Error("Hide the audience screen before continuing the game.");
      let cue = "";
      if (cmd.type === "undo") {
        if (!d.undo.length) throw Error("Nothing to undo.");
        d.s = {
          ...d.undo.pop(),
          deck: d.s.deck,
          boardTitle: d.s.boardTitle || defaultTitle,
        };
      } else if (cmd.type === "boardTitle") {
        // Room branding survives gameplay undo, including snapshots from older rooms.
        act(d.s, cmd);
        cue = "boardTitle";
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
      this.broadcast(d, cue);
    } catch (e) {
      this.push(ws, { error: e.message });
    }
  }
}
