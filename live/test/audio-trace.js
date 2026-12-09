// Identify what the browser actually plays, even when two cues have the
// same duration. Installed before page load with Playwright addInitScript.
export function traceAudio() {
  const names = new WeakMap();
  window.audio = [];
  window.decoded = [];
  const read = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = async function (...args) {
    const bytes = await read.apply(this, args);
    if (this.url.endsWith(".mp3"))
      names.set(bytes, this.url.split("/").pop().slice(0, -4));
    return bytes;
  };
  const decode = AudioContext.prototype.decodeAudioData;
  AudioContext.prototype.decodeAudioData = async function (bytes, ...args) {
    const key = names.get(bytes) ?? "custom";
    const buffer = await decode.call(this, bytes, ...args);
    names.set(buffer, key);
    window.decoded.push(key);
    return buffer;
  };
  const start = AudioBufferSourceNode.prototype.start,
    stop = AudioBufferSourceNode.prototype.stop;
  const events = new WeakMap();
  AudioBufferSourceNode.prototype.start = function (at, ...args) {
    const event = {
      key: names.get(this.buffer),
      delay: at - this.context.currentTime,
      loop: this.loop,
    };
    events.set(this, event);
    window.audio.push(event);
    return start.call(this, at, ...args);
  };
  AudioBufferSourceNode.prototype.stop = function (...args) {
    if (events.has(this)) events.get(this).stopped = true;
    return stop.apply(this, args);
  };
}
