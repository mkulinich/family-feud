import starter from "./deck.json" with { type: "json" };
import { parse } from "csv-parse/browser/esm/sync";
export const defaultTitle = "THE BIG BOARD";
function check(ok, msg = "That action is unavailable now.") {
  if (!ok) throw Error(msg);
}
function str(v, n) {
  check(
    typeof v === "string" && v.trim() && v.trim().length <= n,
    "Check the text length.",
  );
  return v.trim();
}
function int(v, max) {
  check(Number.isInteger(v) && v >= 0 && v <= max, "Check the number.");
  return v;
}
export function importDeck(csv) {
  const [head, ...rows] = parse(csv, {
    bom: true,
    trim: true,
    skip_empty_lines: true,
  });
  check(
    head?.join(",").toLowerCase() === "question,answer,points",
    "Use question,answer,points as the first line.",
  );
  const groups = new Map();
  for (const [q, a, p] of rows) {
    const name = str(q, 125),
      answer = str(a, 28);
    check(/^\d{1,6}$/.test(p), "Points must be whole numbers.");
    if (!groups.has(name)) groups.set(name, []);
    const list = groups.get(name);
    check(
      list.length < 8 &&
        !list.some(([t]) => t.toLowerCase() === answer.toLowerCase()),
      "Use up to eight distinct answers per question.",
    );
    list.push([answer, int(+p, 999999)]);
  }
  check(groups.size >= 1 && groups.size <= 80, "Use 1–80 questions.");
  return Array.from(groups, ([q, a]) => ({
    q,
    a: a.sort((x, y) => y[1] - x[1]),
  }));
}
function round(i = 0, n = 0) {
  return {
    i,
    n,
    phase: "intro",
    mult: n < 2 ? 1 : n === 2 ? 2 : 3,
    pot: 0,
    shown: [],
    strikes: 0,
    visible: false,
    side: null,
    rank: null,
    winner: null,
    rules: -1,
    explained: false,
    fast: null,
    sudden: false,
    // Remember the last play for the spoken line across reconnects and Undo.
    lastPlay: null,
  };
}
export function initial(deck = starter) {
  return {
    ...round(),
    deck,
    boardTitle: defaultTitle,
    names: ["Red", "Blue"],
    scores: [0, 0],
    volume: 65,
    muted: false,
    music: "auto",
    motion: "full",
    used: [],
  };
}
function award(s, t, lastPlay = "award") {
  s.lastPlay = lastPlay;
  s.scores[t] += s.pot;
  s.winner = t;
  s.phase = "won";
  s.side = t;
  return "win";
}
function face(s, rank) {
  if (rank === 0) {
    s.phase = "choice";
    return;
  }
  if (s.rank === null) {
    s.rank = rank;
    s.side = 1 - s.side;
    return;
  }
  if (s.rank === 99 && rank === 99) {
    s.rank = null;
    s.side = 1 - s.side;
    return;
  }
  if (rank >= s.rank) s.side = 1 - s.side;
  s.phase = "choice";
}
export function fastPublic(f) {
  if (!f) return null;
  let total = 0;
  const rows = f.rows.map((list, p) =>
    list.map(([a, v], i) => {
      const step = f.steps[p] - 2 * i;
      if ((f.player === 1 && f.steps[1] === 0) || step <= 0) return null;
      if (step >= 2) total += v;
      return [a, step >= 2 ? v : null];
    }),
  );
  return {
    player: f.player,
    until: f.until,
    left: f.left,
    rows,
    total,
    done: f.steps[1] === 10,
  };
}
export function audience(s) {
  const {
    names,
    motion,
    scores,
    phase,
    n,
    mult,
    pot,
    strikes,
    side,
    winner,
    rules,
    volume,
    muted,
    music,
    sudden,
  } = s;
  const q = s.deck[s.i];
  return {
    boardTitle: s.boardTitle || defaultTitle,
    names,
    motion,
    scores,
    phase,
    n,
    mult,
    pot,
    strikes,
    side,
    winner,
    rules,
    volume,
    muted,
    music,
    sudden,
    question: s.visible ? q.q : "",
    tiles: q.a.map((a, i) => (s.shown.includes(i) ? a : null)),
    fast: fastPublic(s.fast),
  };
}
// All changes run once in the room. Cues are transient and never replay on reconnect.
export function act(s, { type: t, v }, now = Date.now()) {
  const q = s.deck[s.i],
    p = s.phase,
    f = s.fast;
  const team = () => int(v, 1),
    phase = (...allowed) => check(allowed.includes(p));
  switch (t) {
    case "boardTitle": {
      check(typeof v === "string", "Enter a board title.");
      const title = v
        .replace(/[\p{Cc}\p{Cf}]/gu, " ")
        .replace(/\s+/gu, " ")
        .trim()
        .toUpperCase();
      check(
        [...title].length <= 40,
        "Use up to 40 characters for the board title.",
      );
      s.boardTitle = title || defaultTitle;
      break;
    }
    case "teams":
      s.names = [str(v[0], 18), str(v[1], 18)];
      s.scores = [int(v[2], 99999), int(v[3], 99999)];
      break;
    case "volume":
      s.volume = int(v, 100);
      break;
    case "mute":
      s.muted = !s.muted;
      break;
    case "motion":
      check(["full", "soft", "off"].includes(v));
      s.motion = v;
      break;
    case "music":
      check(["auto", "theme", "off"].includes(v));
      s.music = v;
      break;
    case "rules":
      check([-1, 0, 1, 2, 3].includes(v));
      if (s.phase === "intro" && s.rules === 3 && v === -1) s.explained = true;
      s.rules = v;
      break;
    case "reset":
    case "import":
    case "starter": {
      const deck =
        t === "import" ? importDeck(v) : t === "starter" ? starter : s.deck;
      const { names, volume, muted, motion, boardTitle = defaultTitle } = s;
      Object.assign(s, initial(deck), {
        names,
        volume,
        muted,
        motion,
        boardTitle,
      });
      break;
    }
    case "start":
    case "sudden": {
      const i = int(v, s.deck.length - 1);
      Object.assign(s, round(i, s.n + 1), {
        phase: "ready",
        sudden: t === "sudden",
      });
      s.used.push(i);
      if (s.sudden) s.mult = 1;
      return "round";
    }
    case "arm":
      phase("ready", "armed", "face", "choice");
      s.lastPlay = null;
      s.phase = "armed";
      s.side = null;
      s.rank = null;
      s.rules = -1;
      return "arm";
    case "hit":
      phase("armed");
      s.side = team();
      s.phase = "face";
      return "hit";
    case "question":
      s.visible = !s.visible;
      break;
    case "mult":
      phase("ready", "armed", "face", "choice", "play", "steal");
      check([1, 2, 3].includes(v));
      s.mult = v;
      s.pot = s.shown.reduce((a, i) => a + q.a[i][1] * v, 0);
      break;
    case "play": {
      phase("ready", "armed", "face", "choice", "play", "steal");
      const playing = team();
      s.lastPlay = p === "choice" && playing !== s.side ? "pass" : "play";
      s.side = playing;
      s.phase = "play";
      s.strikes = 0;
      break;
    }
    case "firstStrike":
      // The host can give the buzzing team control and count its first miss
      // in a single undoable action. A standard face-off miss still passes.
      phase("face");
      check(!s.sudden);
      s.phase = "play";
      s.strikes = 1;
      s.lastPlay = "firstStrike";
      return "strike";
    case "miss":
      phase("face", "play", "steal");
      s.lastPlay = "miss";
      if (p === "face") {
        if (s.sudden) s.side = 1 - s.side;
        else face(s, 99);
      } else if (p === "steal") {
        award(s, 1 - s.side, "defended");
        return "failed";
      } else if (++s.strikes === 3) {
        s.phase = "steal";
        s.side = 1 - s.side;
      }
      return "strike";
    case "reveal": {
      phase("face", "play", "steal", "won");
      const i = int(v, q.a.length - 1);
      check(!s.shown.includes(i));
      // Reveal can never call a miss. Older hosts can still select a lower
      // answer during sudden death, so reject it without changing the board.
      check(
        !s.sudden || p === "won" || i === 0,
        "Only #1 wins sudden death. Use Face-off miss for another guess.",
      );
      s.shown.push(i);
      if (p === "won") return "ding";
      s.lastPlay = "correct";
      s.pot += q.a[i][1] * s.mult;
      if (p === "steal" || s.shown.length === q.a.length || s.sudden) {
        award(
          s,
          s.side,
          p === "steal" ? "stolen" : s.sudden ? "sudden" : "cleared",
        );
        return "clear";
      }
      if (p === "face") face(s, i);
      return "ding";
    }
    case "rest":
      phase("won");
      s.shown = q.a.map((_, i) => i);
      return "rest";
    case "award":
      phase("ready", "armed", "face", "choice", "play", "steal");
      return award(s, team());
    case "finish":
      check(
        s.scores[0] !== s.scores[1],
        "Play a tiebreaker or correct the scores first.",
      );
      s.phase = "final";
      s.winner = +(s.scores[1] > s.scores[0]);
      s.side = s.winner;
      s.rules = -1;
      s.fast = null;
      return "final";
    case "fast": {
      const regular = s.deck.filter((q) => !q.survey);
      const bank = regular.length >= 5 ? regular.slice(-5) : starter.slice(-5);
      s.phase = "fast";
      s.rules = -1;
      s.side = null;
      s.visible = false;
      s.fast = {
        bank,
        player: 0,
        ask: 0,
        saved: false,
        steps: [0, 0],
        rows: [0, 1].map(() => Array.from({ length: 5 }, () => ["Pass", 0])),
        left: 20000,
        until: 0,
      };
      return "round";
    }
    default: {
      phase("fast");
      const k = f.player;
      switch (t) {
        case "nextAsk":
          check(
            f.steps[k] === 0 && f.until && now < f.until,
            "Time is up. Review the answers.",
          );
          f.ask = (f.ask ?? 0) + 1;
          if (f.ask < 5) break;
          // The fifth question ends the timed run.
          f.left = f.until = 0;
          break;
        case "finishQuestions":
          check(f.steps[k] === 0);
          f.ask = 5;
          f.left = f.until = 0;
          break;
        case "timer":
          check(f.steps[k] === 0);
          if (f.until) {
            f.left = Math.max(0, f.until - now);
            if (f.left) f.saved = false;
            f.until = 0;
          } else {
            check(f.left > 0, "Reset the clock first.");
            f.saved = false;
            f.until = now + f.left;
          }
          break;
        case "clockReset":
          f.ask = 0;
          f.saved = false;
          f.until = 0;
          f.left = k ? 25000 : 20000;
          break;
        case "duplicate":
          return "duplicate";
        case "save":
          check(Array.isArray(v) && v.length === 5);
          f.rows[k] = v.map(([a, n], i) => {
            const name = str(a || "Pass", 28);
            check(
              !k ||
                name.toLowerCase() === "pass" ||
                name.toLowerCase() !== f.rows[0][i][0].toLowerCase(),
              "Duplicate answer. Ask for another.",
            );
            return [name, int(n, 100)];
          });
          f.saved = true;
          break;
        case "flip":
          check(f.steps[k] < 10);
          if (f.until) {
            f.left = Math.max(0, f.until - now);
            f.until = 0;
          }
          f.steps[k]++;
          if (f.steps[1] === 10)
            return fastPublic(f).total >= 200 ? "final" : "end";
          return f.steps[k] % 2
            ? "turn"
            : f.rows[k][f.steps[k] / 2 - 1][1]
              ? "ding"
              : "zero";
        case "second":
          check(!k && f.steps[0] === 10);
          f.player = 1;
          f.ask = 0;
          f.saved = false;
          f.left = 25000;
          f.until = 0;
          return "round";
        default:
          throw Error("Unknown action");
      }
    }
  }
  return "";
}
