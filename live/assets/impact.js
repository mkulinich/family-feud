// Full-screen broadcast cues. Keep large artwork stationary and opaque.
// Small independent layers use the display's compositor clock, with no
// JavaScript frame loop, live blur, particle simulation or fixed FPS cap.
import { onDisplayResize } from "./motion.js";
import { setupPlayback, playEffect, stopPlayback } from "./effects-video.js";
export const championshipDuration = 4800;
// Let the last ribbons clear before the resting scoreboard is prepared.
export const championshipHold = 4200;
const art = (name) => new URL("./show/" + name + ".webp", import.meta.url).href;
const root = document.createElement("div");
root.id = "takeover";
root.hidden = true;
root.innerHTML = `
<div id="strikes" class="scene" hidden>
  <img class="plate" alt="" src="${art("impact")}">
  <div class="sweep left"></div><div class="sweep right"></div><div class="marks">${Array(
    3,
  )
    .fill('<img class="x" alt="" src="' + art("cross") + '">')
    .join("")}</div>
  <div class="call"></div>
</div>
<div id="victory" class="scene" hidden>
  <img class="plate" alt="" src="${art("arena")}">
  <div class="sweep left"></div><div class="sweep right"></div><img class="foil left" alt="" src="${art("foil")}"><img class="foil right" alt="" src="${art("foil")}">
  <img class="foil left near" alt="" src="${art("foil")}"><img class="foil right near" alt="" src="${art("foil")}">
  <img class="crown" alt="" src="${art("crown")}">
  <div class="call"></div><div class="champ"><span></span></div><div class="prize"></div>
</div>
<div class="wing left"><i></i><i></i></div><div class="wing right"><i></i><i></i></div>
<div class="flare"></div>`;
root.setAttribute("role", "status");
document.body.append(root);
const strikes = root.querySelector("#strikes"),
  victory = root.querySelector("#victory"),
  name = victory.querySelector(".champ span");
// A 1080p score screen otherwise asks the raster worker to decode and
// downsample the 4K artwork on the first visible frame. Prepare the HD
// version once. Larger outputs keep the original directly composited image.
const plates = [strikes, victory].map((scene) => {
  const plate = document.createElement("div");
  plate.className = "show-plate";
  plate.setAttribute("aria-hidden", "true");
  plate.append(scene.querySelector(".plate"));
  document.body.insertBefore(plate, root);
  return plate;
});
setupPlayback(plates);
function sizeSet(plate) {
  const img = plate.firstElementChild,
    old = plate.querySelector("canvas");
  if (
    innerWidth * devicePixelRatio > 1920 ||
    innerHeight * devicePixelRatio > 1080
  ) {
    img.hidden = false;
    old?.remove();
    return;
  }
  if (old || !img.naturalWidth) return;
  const canvas = document.createElement("canvas");
  canvas.width = 1920;
  canvas.height = 1080;
  const g = canvas.getContext("2d", { alpha: false });
  if (!g) return;
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, 1920, 1080);
  canvas.addEventListener("contextlost", () => {
    if (canvas.parentNode === plate) {
      canvas.remove();
      img.hidden = false;
    }
  });
  plate.append(canvas);
  img.hidden = true;
}
onDisplayResize(() => plates.forEach(sizeSet));
export const ready = Promise.all([
  ...plates.map((plate) =>
    plate.firstElementChild
      .decode()
      .then(() => sizeSet(plate))
      .catch(() => {}),
  ),
  ...Array.from(root.querySelectorAll("img"), (img) =>
    img.decode().catch(() => {}),
  ),
]);
// Decoding alone still leaves the first perspective draw and texture
// upload on the cue. Exercise those paths during setup at at most one
// alpha level. Temporary copies are decorative and never enter the game.
const warmups = new Set();
ready.then(() => {
  if (
    !root.hidden ||
    document.hidden ||
    document.body.dataset.motion !== "full"
  )
    return;
  const art = [
    ...plates,
    ...[".x", ".crown", ".foil"].map((selector) =>
      root.querySelector(selector),
    ),
  ];
  art.forEach((source, i) => {
    const copy = !plates.includes(source);
    const el = copy ? source.cloneNode(false) : source;
    if (copy) {
      el.className = "show-plate";
      el.style.width = "40vw";
      el.style.height = "auto";
      el.hidden = false;
      document.body.insertBefore(el, root);
    }
    // Warm opaque artwork at exactly its presentation size. A tilted
    // plate requests different image tiles on the first real strike.
    const a = el.animate(
      copy
        ? [
            { opacity: 0, transform: "perspective(110vh) rotateX(1deg)" },
            { opacity: 1 / 255 },
            { opacity: 0, transform: "perspective(110vh) rotateX(12deg)" },
          ]
        : [{ opacity: 0 }, { opacity: 1 / 255 }, { opacity: 0 }],
      { duration: 120, delay: i * 75 },
    );
    warmups.add(a);
    const cleanup = () => {
      warmups.delete(a);
      if (copy) el.remove();
    };
    a.finished.then(cleanup, cleanup);
  });
});
const flights = [];
let timer;
function end() {
  stopPlayback();
  clearTimeout(timer);
  for (const plate of plates) plate.style.opacity = "0";
  for (const a of flights) a.cancel();
  flights.length = 0;
  root.hidden = strikes.hidden = victory.hidden = true;
}
function fly(el, frames, duration, delay = 0, easing = "linear") {
  flights.push(el.animate(frames, { duration, delay, easing, fill: "both" }));
}
const ease = "cubic-bezier(.14,.75,.16,1)";
// Size the exact winner typography while pairing or renaming teams. Reading
// the live name's width after unhiding a 4K scene forced synchronous layout
// of every decoration on the first frame, including on the video path.
const sizes = new Map();
let participants = [];
function prepareNames(names) {
  const labels = [...new Set([...names, "You did it!"])];
  const probe = document.createElement("div");
  probe.className = "winner-measure";
  probe.setAttribute("aria-hidden", "true");
  for (const label of labels) {
    const span = document.createElement("span");
    span.textContent = label;
    probe.append(span);
  }
  document.body.append(probe);
  const available = probe.clientWidth;
  for (const span of probe.children) {
    const scale = available / span.scrollWidth;
    sizes.set(
      span.textContent,
      scale < 1
        ? parseFloat(getComputedStyle(span).fontSize) * scale * 0.98 + "px"
        : "",
    );
  }
  probe.remove();
}
function fit() {
  if (root.hidden || victory.hidden) return;
  const label = name.textContent;
  if (!sizes.has(label)) prepareNames([label]);
  name.style.fontSize = sizes.get(label);
}
function resizeNames() {
  sizes.clear();
  if (participants.length) prepareNames(participants);
  fit();
}
window.addEventListener("resize", resizeNames);
document.fonts?.addEventListener("loadingdone", resizeNames);
function show(
  win,
  label,
  detail,
  points,
  duration,
  after = end,
  elapsed = 0,
  layersOnly = false,
) {
  end();
  for (const a of warmups) a.cancel();
  root.hidden = false;
  root.dataset.kind = win ? "win" : "miss";
  const scene = win ? victory : strikes,
    call = scene.querySelector(".call");
  scene.hidden = false;
  const plate = plates[Number(win)];
  plate.style.opacity = "1";
  const mode = document.body.dataset.motion;
  const clip = win
    ? duration === championshipDuration
      ? "final"
      : "win"
    : duration === 1050
      ? "failed"
      : "strike" + detail;
  const video =
    mode === "full" &&
    !layersOnly &&
    playEffect(root, clip, elapsed, duration, (time) => {
      if (time >= duration) {
        clearTimeout(timer);
        after();
        return;
      }
      show(win, label, detail, points, duration, after, time, true);
    });
  call.textContent = label;
  if (win) {
    name.textContent = detail;
    scene.querySelector(".prize").textContent = points;
    fit();
  } else {
    strikes.dataset.count = detail;
    strikes.querySelectorAll(".x").forEach((x, i) => (x.hidden = i >= detail));
  }
  timer = setTimeout(after, Math.max(0, duration - elapsed));
  if (mode === "off") return;
  // Fading the whole moving group needs an extra full-screen render
  // surface. Fade the plate and labels separately. The moving marks,
  // sweeps, ribbons and flare already exit on their own timelines.
  // One opacity track per surface lets the compositor run both the
  // entrance and exit without competing animations on the same property.
  function fade(layer, start = 0, rise = 0, easing = ease) {
    const entry = rise
      ? [
          { opacity: 0, offset: 0 },
          { opacity: 0, offset: start / duration, easing },
          { opacity: 1, offset: (start + rise) / duration },
        ]
      : [{ opacity: 1 }];
    fly(
      layer,
      [
        ...entry,
        { opacity: 1, offset: 1 - 210 / duration, easing: "ease-in-out" },
        { opacity: 0 },
      ],
      duration,
    );
  }
  fade(plate);
  if (mode === "soft") return fade(root);
  // While the plate is opaque, skip compositing the studio lights behind it.
  // Restore them before the exit fade. Undo cancels this track with the rest.
  const lights = document.getElementById("lights");
  if (lights)
    fly(
      lights,
      [
        { opacity: 0 },
        { opacity: 0, offset: 1 - 460 / duration },
        { opacity: 1, offset: 1 - 400 / duration },
        { opacity: 1 },
      ],
      duration,
    );
  fade(call, 90, 340);
  fly(
    call,
    [{ transform: "translate3d(0,5vh,0)" }, { transform: "none" }],
    340,
    90,
    ease,
  );
  if (win) {
    fade(
      name.parentElement,
      55,
      (duration - 55) * 0.14,
      "cubic-bezier(.24,.6,.29,1)",
    );
    fade(scene.querySelector(".prize"), 280, 450);
    fly(
      name.parentElement,
      [
        {
          transform: "scale(.78) translateY(4vh)",
          easing: "cubic-bezier(.24,.6,.29,1)",
        },
        { transform: "scale(1.04)", offset: 0.14, easing: ease },
        { transform: "scale(1)", offset: 0.25 },
        { transform: "scale(1.04)" },
      ],
      duration - 55,
      55,
    );
    fly(
      scene.querySelector(".prize"),
      [{ transform: "translate3d(0,12vh,0)" }, { transform: "none" }],
      450,
      280,
      ease,
    );
  }
  if (!video) {
    for (const light of scene.querySelectorAll(".sweep")) {
      const side = light.classList.contains("left") ? 1 : -1;
      fly(
        light,
        [-18, 28, -8, 19].map((angle, i) => ({
          transform: "skewX(" + -side * angle + "deg)",
          opacity: [0, 0.85, 0.42, 0][i],
          easing: "ease-in-out",
        })),
        duration,
      );
    }
    for (const wing of root.querySelectorAll(".wing")) {
      const sign = wing.classList.contains("left") ? -1 : 1;
      fly(
        wing,
        [
          { transform: "translate3d(" + -sign * 40 + "vw,0,0)" },
          { transform: "translate3d(" + sign * 34 + "vw,0,0)" },
        ],
        610,
        0,
        "cubic-bezier(.27,.61,.28,1)",
      );
    }
    fly(
      root.querySelector(".flare"),
      [
        { transform: "translate3d(-46vw,0,0)", opacity: 0 },
        { opacity: 1, offset: 0.35 },
        { transform: "translate3d(46vw,0,0)", opacity: 0 },
      ],
      win ? 1250 : 800,
      win ? 390 : 125,
      "ease-in-out",
    );
    if (!win) {
      scene.querySelectorAll(".x:not([hidden])").forEach((x, i) => {
        // The new mark punches forward while previous marks part to make room.
        const newest = i === detail - 1;
        fly(
          x,
          [
            {
              transform: newest
                ? "perspective(110vh) translateZ(27vh) rotateY(-18deg) rotateZ(-6deg)"
                : "translate3d(12vw,0,0) scale(.8)",
              opacity: 0,
              easing: "cubic-bezier(.22,.62,.32,1)",
            },
            { transform: "scale(.95)", opacity: 1, offset: 0.16, easing: ease },
            { transform: "scale(1.025)", offset: 0.28 },
            {
              transform: "scale(.99)",
              opacity: 1,
              offset: 0.85,
              easing: "ease-in",
            },
            { transform: "scale(.78)", opacity: 0 },
          ],
          duration - (newest && detail > 1 ? 45 : 0),
          newest && detail > 1 ? 45 : 0,
        );
      });
    } else {
      fade(scene.querySelector(".crown"));
      fly(
        scene.querySelector(".crown"),
        [
          {
            transform: "translate3d(0,-29vh,0) rotate(-12deg)",
            easing: "cubic-bezier(.2,.7,.22,1)",
          },
          {
            transform: "translate3d(0,1vh,0) rotate(2deg)",
            offset: 0.19,
            easing: ease,
          },
          { transform: "translate3d(0,-1vh,0)", offset: 0.32 },
          { transform: "translate3d(0,0,0)" },
        ],
        duration,
        0,
        "linear",
      );
      // Start both depths together. A delayed second launch can force
      // fresh raster tiles during the crown entrance. Different acceleration
      // and travel times give the foreground ribbons their trailing motion.
      const flightTime =
        duration === championshipDuration ? championshipHold : duration;
      for (const foil of scene.querySelectorAll(".foil")) {
        const sign = foil.classList.contains("left") ? -1 : 1,
          near = foil.classList.contains("near");
        fly(
          foil,
          [
            {
              transform: "translate3d(" + sign * 21 + "vw,96vh,0) rotate(0deg)",
              easing: near
                ? "cubic-bezier(.32,.52,.38,1)"
                : "cubic-bezier(.17,.72,.38,1)",
            },
            {
              transform:
                "translate3d(" +
                -sign * (near ? 12 : 5) +
                "vw,-30vh,0) rotate(" +
                sign * 24 +
                "deg)",
              offset: near ? 0.41 : 0.34,
              easing: "cubic-bezier(.4,0,.88,.6)",
            },
            {
              transform:
                "translate3d(" +
                -sign * 20 +
                "vw,109vh,0) rotate(" +
                sign * 85 +
                "deg)",
            },
          ],
          near ? flightTime : flightTime * 0.89,
        );
      }
    }
  }
  if (elapsed) for (const a of flights) a.currentTime = elapsed;
}
export function stopMotion() {
  stopPlayback();
  for (const a of warmups) a.cancel();
  for (const a of flights) a.cancel();
  flights.length = 0;
}
export function impact(s, cue, team, previous) {
  const names = s.names || (s.name ? [s.name] : null);
  if (
    names &&
    (names.length !== participants.length ||
      names.some((n, i) => participants[i] !== n))
  ) {
    participants = [...names];
    sizes.clear();
    prepareNames(participants);
  }
  // Settings and private cursor updates must not cut a strike or win short.
  if (
    cue === "boardTitle" ||
    cue === "audienceCode" ||
    (!cue &&
      previous &&
      previous.phase === s.phase &&
      previous?.strikes === s.strikes &&
      previous.winner === s.winner &&
      previous.side === s.side &&
      previous.active === s.active &&
      previous.fast?.done === s.fast?.done &&
      previous.rules === s.rules)
  )
    return;
  end();
  if (document.hidden || s.phase === "survey") return;
  const tv = team === null,
    fast = s.phase === "fast",
    final = cue === "final";
  const won = tv || s.winner || fast;
  const celebrate = () => {
    if (!won) return end();
    const title = fast ? "Fast Money" : final ? "Champions" : "Round winner";
    const winner = fast ? "You did it!" : tv ? s.names[s.winner] : s.name;
    const points = fast
      ? tv
        ? s.fast.total + " POINTS"
        : "200+ POINTS"
      : tv && !final
        ? "+" + s.pot + " POINTS"
        : (tv ? s.scores[s.winner] : s.score) + " TOTAL";
    present(true, title, winner, points, final ? championshipDuration : 3100);
  };
  // Keep the board and audio immediate. Spread uploads across adjacent
  // refreshes on a shared GPU. Only Fast Money needs both side overlays.
  // Seek to the original beat and use the same cancellable timer for undo.
  function present(win, label, detail, points, duration, after = end) {
    if (tv || document.body.dataset.motion !== "full")
      return show(win, label, detail, points, duration, after);
    end();
    const start = performance.now();
    timer = setTimeout(
      () => {
        const elapsed = performance.now() - start;
        if (document.hidden) return;
        if (elapsed >= duration) return after();
        show(win, label, detail, points, duration, after, elapsed);
      },
      win && fast && team === 1 ? 36 : 18,
    );
  }
  if (cue === "strike" || cue === "failed") {
    const failed = cue === "failed";
    const count =
      failed || s.phase === "face" || s.phase === "choice" ? 1 : s.strikes || 1;
    // A face-off miss and the third strike change sides before broadcast.
    const affected = tv || (previous?.active ?? s.active);
    const label = failed
      ? "Steal denied"
      : s.phase === "face" || s.phase === "choice"
        ? "Miss"
        : ["", "Strike one", "Strike two", "Strike three"][count];
    if (affected)
      present(
        false,
        label,
        count,
        null,
        failed ? 1050 : 1630,
        failed ? celebrate : end,
      );
    else if (failed && won) timer = setTimeout(celebrate, 1050);
  } else if (["win", "clear", "final"].includes(cue) && won) {
    // Let the decisive tile turn and the audience read it before covering it.
    if (cue === "clear" || fast) timer = setTimeout(celebrate, 850);
    else celebrate();
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) end();
});
