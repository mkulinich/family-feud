// Bell and strike synthesis adapted from Conrad Chu. See LICENSE.txt.
function playRevealSynth() {
  const t = audioCtx.currentTime;
  const fundamental = 880; // A5 — bright ding range

  // Master envelope for the ding
  const out = audioCtx.createGain();
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(0.45, t + 0.005);
  out.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
  out.connect(masterGain);

  // Bell partials — fundamental + inharmonic upper partial (church-bell style)
  [
    { f: fundamental, type: "sine", gain: 0.7 },
    { f: fundamental * 2.76, type: "sine", gain: 0.25 },
    { f: fundamental * 5.4, type: "triangle", gain: 0.08 },
  ].forEach(({ f, type, gain }) => {
    const osc = audioCtx.createOscillator();
    osc.type = type;
    osc.frequency.value = f;
    const g = audioCtx.createGain();
    g.gain.value = gain;
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + 1.5);
  });

  // Tiny attack click for punch
  const clickOsc = audioCtx.createOscillator();
  clickOsc.type = "square";
  clickOsc.frequency.value = 1760;
  const clickGain = audioCtx.createGain();
  clickGain.gain.setValueAtTime(0.18, t);
  clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
  clickOsc.connect(clickGain).connect(masterGain);
  clickOsc.start(t);
  clickOsc.stop(t + 0.05);
}

// Emergency fallback if a miss arrives before the buzzer recording has decoded.
function playStrikeSynth() {
  const t = audioCtx.currentTime;
  const dur = 0.55;

  // Master envelope
  const out = audioCtx.createGain();
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(0.5, t + 0.012);
  out.gain.linearRampToValueAtTime(0.5, t + dur - 0.08);
  out.gain.exponentialRampToValueAtTime(0.001, t + dur);
  out.connect(masterGain);

  // Resonant bandpass for nasal honk
  const bp = audioCtx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 800;
  bp.Q.value = 3.5;
  bp.connect(out);

  // Two detuned oscillators (saw + square) at ~200Hz with slight downward pitch slide
  const osc1 = audioCtx.createOscillator();
  osc1.type = "sawtooth";
  osc1.frequency.setValueAtTime(210, t);
  osc1.frequency.linearRampToValueAtTime(190, t + dur);

  const osc2 = audioCtx.createOscillator();
  osc2.type = "square";
  osc2.frequency.setValueAtTime(211, t); // ~1Hz detune for thickness
  osc2.frequency.linearRampToValueAtTime(189, t + dur);

  const oscGain1 = audioCtx.createGain();
  oscGain1.gain.value = 0.55;
  const oscGain2 = audioCtx.createGain();
  oscGain2.gain.value = 0.4;

  osc1.connect(oscGain1).connect(bp);
  osc2.connect(oscGain2).connect(bp);
  osc1.start(t);
  osc1.stop(t + dur);
  osc2.start(t);
  osc2.stop(t + dur);

  // Noise transient at the attack for the "BLAT" punch
  const noiseDur = 0.06;
  const noiseBuf = audioCtx.createBuffer(
    1,
    audioCtx.sampleRate * noiseDur,
    audioCtx.sampleRate,
  );
  const noiseData = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++)
    noiseData[i] = (Math.random() * 2 - 1) * (1 - i / noiseData.length);
  const noiseSrc = audioCtx.createBufferSource();
  noiseSrc.buffer = noiseBuf;
  const noiseFilter = audioCtx.createBiquadFilter();
  noiseFilter.type = "bandpass";
  noiseFilter.frequency.value = 1200;
  noiseFilter.Q.value = 1;
  const noiseGain = audioCtx.createGain();
  noiseGain.gain.value = 0.4;
  noiseSrc.connect(noiseFilter).connect(noiseGain).connect(masterGain);
  noiseSrc.start(t);
}

import { notice, seconds } from "./link.js";
let audioCtx,
  masterGain,
  tracks = {},
  bed = "",
  last,
  clock = -1,
  duck = 0;
export async function enable(file) {
  if (audioCtx) {
    await audioCtx.resume();
    return;
  }
  audioCtx = new AudioContext();
  masterGain = audioCtx.createGain();
  const safety = audioCtx.createDynamicsCompressor();
  safety.threshold.value = -4;
  safety.knee.value = 2;
  safety.ratio.value = 12;
  safety.attack.value = 0.002;
  safety.release.value = 0.12;
  masterGain.connect(safety).connect(audioCtx.destination);
  await audioCtx.resume();
  await Promise.all(
    ["strike", "buzz", "round", "victory", "theme", "clock"].map(async (k) => {
      try {
        let bytes =
          k === "theme" && file
            ? await file.arrayBuffer()
            : await (await fetch(k + ".mp3")).arrayBuffer();
        tracks[k] = await audioCtx.decodeAudioData(bytes);
        if (last) music(last);
      } catch {
        notice("Could not load " + k + " audio. Reload to try again.");
      }
    }),
  );
}
let playing;
function sample(k, loop = false, delay = 0, level = 1) {
  if (!tracks[k]) return;
  const src = audioCtx.createBufferSource(),
    g = audioCtx.createGain();
  src.buffer = tracks[k];
  src.loop = loop;
  src.connect(g).connect(masterGain);
  g.gain.value = level;
  src.start(audioCtx.currentTime + delay);
  return { src, g };
}
function tones(notes, d = 0.12, w = "sine") {
  notes.forEach((hz, i) => {
    const o = audioCtx.createOscillator(),
      g = audioCtx.createGain(),
      t = audioCtx.currentTime + i * d * 0.66;
    o.type = w;
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.24, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + d * 1.7);
    o.connect(g).connect(masterGain);
    o.start(t);
    o.stop(t + d * 2);
  });
}
let sting, lastStrike;
function fade(track) {
  if (!track) return;
  const t = audioCtx.currentTime;
  track.g.gain.setTargetAtTime(0, t, 0.022);
  track.src.stop(t + 0.12);
}
function dip(seconds) {
  duck = audioCtx.currentTime + seconds;
  playing?.g.gain.setTargetAtTime(0.055, audioCtx.currentTime, 0.024);
}
function wrong() {
  fade(sting);
  fade(lastStrike);
  lastStrike = sample("strike");
  if (!lastStrike) playStrikeSynth();
  dip(1.1);
}
export function cue(c) {
  if (!audioCtx) return;
  if (["win", "clear", "final", "failed"].includes(c)) {
    fade(sting);
    fade(lastStrike);
    if (c === "clear") playRevealSynth();
    if (c === "failed") wrong();
    const delay = c === "failed" ? 1.05 : c === "clear" ? 0.32 : 0;
    if (last?.music !== "off") {
      sting = sample("victory", false, delay, 0.86);
      dip(delay + (tracks.victory?.duration ?? 6));
    }
  } else if (c === "ding") {
    if (last?.phase !== "won") {
      fade(sting);
      fade(lastStrike);
    }
    dip(0.67);
    playRevealSynth();
  } else if (c === "strike") wrong();
  else if (c === "duplicate") tones([330, 247, 330, 247], 0.12, "triangle");
  else if (c === "hit" || c === "round") {
    fade(sting);
    fade(lastStrike);
    const key = c === "hit" ? "buzz" : "round";
    sting =
      c === "round" && last?.music === "off"
        ? null
        : sample(key, false, 0, 0.83);
    if (!sting && c === "hit") tones([659, 988, 1318], 0.14, "triangle");
    dip(key === "buzz" ? 1.1 : 2.1);
  } else if (c === "arm") {
    fade(sting);
    tones([494, 740], 0.08);
  } else if (c === "turn") tones([440, 554], 0.06);
  else if (c === "pollEnd" || c === "end" || c === "zero")
    tones([330, 247, 196], 0.19, "triangle");
}
export function music(s) {
  if (
    audioCtx &&
    last &&
    ((last.phase === "won" && s.phase !== "won" && s.phase !== "final") ||
      (s.music === "off" && last.music !== "off"))
  ) {
    fade(sting);
    duck = 0;
  }
  last = s;
  if (!audioCtx) return;
  const t = audioCtx.currentTime,
    f = s.survey?.display
      ? s.survey.phase === "open"
        ? s.survey
        : null
      : s.fast,
    sec = f ? seconds(f) : 0;
  masterGain.gain.setTargetAtTime(s.muted ? 0 : s.volume / 100, t, 0.025);
  if (f?.until && sec !== clock) {
    if (sec <= 5 && sec > 0) tones([880], 0.085);
    if (!sec && !s.survey?.display) tones([196, 147], 0.42, "triangle");
  }
  clock = f?.until ? sec : -1;
  const next =
    s.music === "off"
      ? ""
      : s.music === "theme"
        ? "theme"
        : s.survey?.display
          ? s.survey.phase === "open" && sec
            ? "clock"
            : ""
          : f?.until && sec
            ? "clock"
            : s.phase === "intro" ||
                s.phase === "final" ||
                (f?.done && f.total >= 200)
              ? "theme"
              : "";
  const starting = next !== bed;
  if (starting) {
    if (playing) {
      playing.g.gain.setTargetAtTime(0, t, 0.16);
      playing.src.stop(t + 1);
    }
    playing = next ? sample(next, true) : null;
    bed = playing ? next : "";
    if (playing) playing.g.gain.value = 0;
  }
  if (playing)
    playing.g.gain.setTargetAtTime(
      t < duck ? 0.055 : bed === "clock" ? 0.36 : 0.78,
      t,
      t < duck ? 0.024 : starting ? 0.015 : 0.17,
    );
}
