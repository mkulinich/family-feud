const groups = {
  Music: {
    theme: "Play full song",
    round: "Round opener",
    play: "Under the host",
    clock: "Countdown",
    steal: "Chance to steal",
    victory: "Victory",
  },
  "At the board": {
    arm: "Buzzers ready",
    buzz: "First buzz",
    correct: "Correct answer",
    top: "Number one",
    strike: "Strike one",
    strike2: "Strike two",
    strike3: "Strike three",
  },
  "Fast Money and timers": {
    turn: "Flip",
    duplicate: "Try again",
    zero: "Zero points",
    tick: "Final seconds",
    end: "Time’s up",
  },
};
const video = document.querySelector("video"),
  library = document.querySelector("#library"),
  status = document.querySelector("[role=status]"),
  audio = new Audio();
const song = document.querySelector("#song"),
  seek = document.querySelector("#seek"),
  time = document.querySelector("#time"),
  lyric = document.querySelector("#lyric"),
  credit = lyric.textContent;
const chorus = [
  [0, "Light it up, up, up!"],
  [2.8, "Show me!"],
  [3.9, "Put it on the board, let the whole room see"],
  [7.4, "Light it up, up!"],
  [9, "Show me!"],
  [10.3, "If you know it, let me hear it on three"],
  [13.9, "One, two, three!"],
  [15.2, "Show me!"],
];
const lyrics = [
  ...chorus,
  [16.4, "My sister’s got that look in her eye"],
  [20.4, "My brother’s talking like he’s always right"],
  [24.3, "Mama’s in the front row shaking her head"],
  [28.1, "I’m gonna say what everybody said"],
  [32.3, "Hands on the buzzer, here we go"],
  [36, "You say you know it, well, let it show!"],
  ...chorus.map(([at, line]) => [at + 40, line]),
  [56, ""],
  [56.8, "Show me!"],
  [58, ""],
  [58.8, "Show me!"],
  [60, ""],
  [62, "One, two, three!"],
  [63.2, "Show me!"],
  [64, "Light it up, up, up!"],
  [66.8, "Show me!"],
  [68, "Put it on the board!"],
  [69.4, "Light it up!"],
  [71, ""],
];
let active;
function position(t) {
  seek.value = t;
  const elapsed =
    Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
  time.textContent = elapsed + " / 1:12";
  seek.setAttribute("aria-valuetext", elapsed);
  lyric.textContent = seek.disabled
    ? credit
    : lyrics.filter(([at]) => at <= t).pop()[1];
}
audio.addEventListener("loadedmetadata", () => {
  if (active?.parentNode === song) seek.disabled = false;
});
audio.addEventListener("timeupdate", () => {
  if (!seek.disabled) position(audio.currentTime);
});
seek.oninput = () => {
  audio.currentTime = seek.valueAsNumber;
  position(audio.currentTime);
};
function stop() {
  audio.pause();
  active?.setAttribute("aria-pressed", "false");
  if (active?.parentNode === song) {
    active.textContent = groups.Music.theme;
    seek.disabled = true;
    position(0);
  }
  active = null;
}
video.addEventListener("play", stop);
audio.addEventListener("ended", stop);
window.addEventListener("pagehide", () => {
  stop();
  video.pause();
});
for (const [title, clips] of Object.entries(groups)) {
  const heading = document.createElement("h3"),
    row = document.createElement("div");
  heading.textContent = title;
  row.className = "group";
  library.append(heading, row);
  for (const [key, name] of Object.entries(clips)) {
    const button = document.createElement("button");
    button.textContent = name;
    button.setAttribute("aria-pressed", "false");
    button.onclick = async () => {
      const previous = active;
      stop();
      status.textContent = "";
      if (previous === button) return;
      video.pause();
      active = button;
      button.setAttribute("aria-pressed", "true");
      if (key === "theme") button.textContent = "Stop song";
      audio.src = "../" + key + ".mp3";
      try {
        await audio.play();
      } catch (error) {
        if (active !== button || error.name === "AbortError") return;
        stop();
        status.textContent =
          "Couldn’t play this sound. Check your connection and try again.";
      }
    };
    if (key === "theme") song.prepend(button);
    else row.append(button);
  }
}
