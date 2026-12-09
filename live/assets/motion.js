// Finite accents share the compositor clock. A replacement cue cancels only
// its own element, and reduced motion settles everything immediately.
const accents = new Map();
export function settle() {
  for (const a of accents.values()) a.cancel();
  accents.clear();
}
function play(el, frames, options, done) {
  accents.get(el)?.cancel();
  const a = el.animate(frames, options);
  accents.set(el, a);
  a.finished
    .catch(() => {})
    .then(() => {
      if (accents.get(el) === a) accents.delete(el);
      done?.();
      a.cancel();
    });
}
export function accent(el, kind = "enter", delay = 0) {
  if (document.body.dataset.motion !== "full" || document.hidden) return;
  const score = kind === "score";
  play(
    el,
    score
      ? [
          {
            transform: "translate3d(0,.4vh,0) scale(.92)",
            opacity: delay ? 0 : 0.65,
          },
          { transform: "translate3d(0,0,0) scale(1.045)", offset: 0.58 },
          { transform: "translate3d(0,0,0) scale(1)" },
        ]
      : [
          { transform: "translate3d(0,1.35vh,0)", opacity: 0 },
          { transform: "translate3d(0,0,0)", opacity: 1 },
        ],
    {
      duration: score ? 430 : 365,
      delay,
      easing: "cubic-bezier(.2,.68,.25,1)",
      fill: "backwards",
    },
  );
}
// One rigid pivot for both faces and the visible brass edge. No viewport
// coordinates, independently timed halves, JS frame loop or mid-turn DOM swap.
export function turn(socket, back, animate) {
  const front = socket.firstElementChild;
  // An undo or correction can replace a card while it is still turning.
  // Only the current answer may settle into this socket.
  if (socket.classList.contains("rotor")) {
    for (const el of socket.children) accents.get(el)?.cancel();
    socket.classList.remove("rotor");
    animate = false;
  }
  if (
    !animate ||
    !front ||
    document.body.dataset.motion !== "full" ||
    document.hidden
  ) {
    socket.replaceChildren(back);
    return;
  }
  // Keep the already painted number in its original layer. Moving it
  // through a temporary parent invalidates that layer on the first frame.
  const edge = document.createElement("i");
  socket.classList.add("rotor");
  edge.className = "rim";
  front.setAttribute("aria-hidden", "true");
  socket.append(back, edge);
  // Project each surface directly. WebKit can flatten nested preserve-3d
  // layers and show the mirrored answer through the number. All surfaces
  // start on the same document timeline with identical angular motion.
  const faces = [
    [front, "translateZ(.32vh)"],
    [back, "rotateX(180deg) translateZ(.32vh)"],
    [edge, "translateY(-50%) rotateX(90deg)"],
  ];
  for (const [el, local] of faces) {
    const pose = (angle) =>
      "perspective(110vh) rotateX(" + angle + "deg) " + local;
    play(
      el,
      [
        // Cull the reverse face at exactly 90 degrees on the same animation
        // clock. Some WebKit renderers ignore backface-visibility on layers.
        {
          transform: pose(0),
          opacity: el === back ? 0 : 1,
          easing: "cubic-bezier(.42,0,.72,.55)",
        },
        { transform: pose(-90), offset: 0.416, opacity: el === back ? 0 : 1 },
        {
          transform: pose(-90),
          offset: 0.416,
          opacity: el === front ? 0 : 1,
          easing: "cubic-bezier(.28,.45,.58,1)",
        },
        {
          transform: pose(-183),
          opacity: el === front ? 0 : 1,
          offset: 0.84,
          easing: "cubic-bezier(.3,0,.32,1)",
        },
        { transform: pose(-180), opacity: el === front ? 0 : 1 },
      ],
      { duration: 710, fill: "both" },
      el === back
        ? () => {
            if (back.parentNode !== socket) return;
            front.remove();
            edge.remove();
            socket.classList.remove("rotor");
          }
        : undefined,
    );
  }
}

// Moving a window between displays can change the pixel density without
// changing its CSS dimensions. Rebuild all size-dependent art together.
const resizeHandlers = new Set();
let resizeTimer;
function resized() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    for (const handler of resizeHandlers) handler();
  }, 100);
}
function watchDensity() {
  matchMedia("(resolution: " + devicePixelRatio + "dppx)").addEventListener(
    "change",
    () => {
      resized();
      watchDensity();
    },
    { once: true },
  );
}
export function onDisplayResize(handler) {
  if (!resizeHandlers.size) {
    watchDensity();
    window.addEventListener("resize", resized);
  }
  resizeHandlers.add(handler);
}
