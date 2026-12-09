const groups = {
  Music: {
    theme: "Full theme · 1:04",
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
let active;
function stop() {
  audio.pause();
  active?.setAttribute("aria-pressed", "false");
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
    row.append(button);
  }
}
