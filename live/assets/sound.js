import { notice, seconds } from "./link.js";

// All sound comes from the TV. Decode once, then schedule on the audio clock
// so a reveal or buzz never has to fetch a file in the middle of a round.
const files = [
  "correct",
  "top",
  "strike",
  "buzz",
  "arm",
  "round",
  "strike2",
  "strike3",
  "victory",
  "steal",
  "turn",
  "duplicate",
  "tick",
  "end",
  "zero",
  "play",
  "theme",
  "clock",
];
const tracks = new Map();
let ctx,
  master,
  last,
  bed,
  musicHit,
  effect,
  clock = -1,
  quietUntil = 0;
export async function enable(file) {
  if (ctx) return ctx.resume();
  ctx = new AudioContext();
  master = ctx.createGain();
  const safety = ctx.createDynamicsCompressor();
  safety.threshold.value = -4;
  safety.knee.value = 2;
  safety.ratio.value = 12;
  safety.attack.value = 0.002;
  safety.release.value = 0.12;
  master.connect(safety).connect(ctx.destination);
  await ctx.resume();
  await Promise.all(
    files.map(async (key) => {
      try {
        const source =
          key === "theme" && file ? file : await fetch(key + ".mp3");
        if (source.ok === false) throw Error("Audio unavailable");
        tracks.set(key, await ctx.decodeAudioData(await source.arrayBuffer()));
        if (last) music(last);
      } catch {
        notice("Could not load " + key + " audio. Reload to try again.");
      }
    }),
  );
}
function sample(key, level = 1, delay = 0, loop = false) {
  const buffer = tracks.get(key);
  if (!buffer) return null;
  const src = ctx.createBufferSource(),
    gain = ctx.createGain();
  src.buffer = buffer;
  src.loop = loop;
  gain.gain.value = level;
  src.connect(gain).connect(master);
  const start = ctx.currentTime + delay;
  src.start(start);
  return { key, src, gain, end: start + buffer.duration };
}
function fade(track, speed = 0.018) {
  if (!track) return;
  const t = ctx.currentTime;
  track.gain.gain.cancelScheduledValues(t);
  track.gain.gain.setTargetAtTime(0, t, speed);
  track.src.stop(t + speed * 6);
}
function dip(duration) {
  quietUntil = ctx.currentTime + duration;
  bed?.gain.gain.setTargetAtTime(0.028, ctx.currentTime, 0.021);
}
// Only used during a slow first load or a missing file.
function fallback(key) {
  const wrong =
    key.startsWith("strike") ||
    key === "zero" ||
    key === "end" ||
    key === "duplicate";
  const src = ctx.createOscillator(),
    gain = ctx.createGain(),
    t = ctx.currentTime;
  src.type = wrong ? "sawtooth" : "sine";
  src.frequency.setValueAtTime(wrong ? 155 : 784, t);
  src.frequency.exponentialRampToValueAtTime(wrong ? 106 : 1175, t + 0.12);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.16, t + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
  src.connect(gain).connect(master);
  src.start(t);
  src.stop(t + 0.46);
  return { src, gain, key, end: t + 0.46 };
}
function playEffect(key) {
  fade(effect);
  const ready = tracks.has(key)
    ? key
    : key.startsWith("strike")
      ? "strike"
      : key === "top"
        ? "correct"
        : key;
  effect = sample(ready) ?? fallback(key);
  dip(Math.min(1.15, effect.end - ctx.currentTime));
}
function accent(key, delay = 0) {
  fade(musicHit);
  musicHit = last?.music === "off" ? null : sample(key, 0.88, delay);
  if (musicHit) dip(delay + tracks.get(key).duration);
}
export function cue(c, { top = false, strikes = 1 } = {}) {
  if (!ctx) return;
  const reveal = top ? "top" : "correct";
  switch (c) {
    case "clear":
      playEffect(reveal);
      accent("victory", top ? 0.5 : 0.32);
      break;
    case "failed":
      playEffect("strike");
      accent("victory", 1.05);
      break;
    case "final":
      // The champions screen starts the full song on its opening hook.
      fade(effect);
      break;
    case "win":
      fade(effect);
      accent("victory");
      break;
    case "ding":
      if (last?.phase !== "won") {
        fade(musicHit);
        musicHit = null;
      } else if (
        musicHit?.key === "victory" &&
        musicHit.end > ctx.currentTime
      ) {
        // Leave space for each remaining answer, including rapid reveals.
        const t = ctx.currentTime,
          gain = musicHit.gain.gain;
        gain.cancelScheduledValues(t);
        gain.setTargetAtTime(0.2, t, 0.02);
        gain.setTargetAtTime(0.88, t + 0.65, 0.14);
      }
      playEffect(reveal);
      break;
    case "strike":
      fade(musicHit);
      musicHit = null;
      playEffect(["strike", "strike2", "strike3"][strikes - 1] ?? "strike");
      // Match the steal banner. A quick answer or Undo cancels the pickup.
      if (last?.phase === "steal") accent("steal", 1.64);
      break;
    case "round":
      fade(effect);
      accent("round");
      break;
    case "arm":
    case "hit":
      fade(musicHit);
      musicHit = null;
      playEffect(c === "hit" ? "buzz" : "arm");
      break;
    case "turn":
    case "zero":
    case "duplicate":
    case "end":
    case "pollEnd":
      playEffect(c === "pollEnd" ? "end" : c);
      break;
  }
}
function background(s, sec) {
  if (s.music === "off") return "";
  if (s.music === "theme") return "theme";
  if (s.survey?.display) return s.survey.phase === "open" && sec ? "clock" : "";
  if (s.fast?.until && sec) return "clock";
  if (
    s.phase === "intro" ||
    s.phase === "final" ||
    (s.fast?.done && s.fast.total >= 200)
  )
    return "theme";
  if (["face", "choice", "play", "steal"].includes(s.phase)) return "play";
  return "";
}
export function music(s, upcoming) {
  const prev = last;
  last = s;
  if (!ctx) return;
  const t = ctx.currentTime;
  const leaveResult =
    prev &&
    ["won", "final", "steal"].includes(prev.phase) &&
    prev.phase !== s.phase;
  if (
    leaveResult ||
    upcoming === "final" ||
    (s.music === "off" && prev?.music !== "off")
  ) {
    fade(musicHit);
    musicHit = null;
    quietUntil = 0;
    if (leaveResult) fade(effect);
  }
  master.gain.setTargetAtTime(s.muted ? 0 : s.volume / 100, t, 0.025);
  const f = s.survey?.display
    ? s.survey.phase === "open"
      ? s.survey
      : null
    : s.fast;
  const sec = f ? seconds(f) : 0;
  if (f?.until && sec !== clock) {
    if (sec <= 5 && sec > 0) sample("tick", 0.72);
    if (!sec && !s.survey?.display) playEffect("end");
  }
  clock = f?.until ? sec : -1;
  let next = background(s, sec);
  // In always-on theme mode, leave room for the round win.
  if (next === "theme" && musicHit?.key === "victory" && musicHit.end > t)
    next = "";
  const starting = next !== (bed?.key ?? "") || upcoming === "final";
  if (starting) {
    fade(bed, 0.1);
    bed = next ? sample(next, 0, 0, true) : null;
  }
  if (bed) {
    const quiet = t < quietUntil || musicHit?.end > t;
    const level = { theme: 0.78, clock: 0.36, play: 0.19 }[next];
    bed.gain.gain.setTargetAtTime(
      quiet ? 0.028 : level,
      t,
      quiet ? 0.021 : starting ? 0.009 : 0.17,
    );
  }
}
