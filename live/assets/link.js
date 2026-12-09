export const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
let ws,
  rev = -1,
  offset = 0,
  last = 0,
  active = false,
  attempt = 0,
  arm = 0;
export const now = () => Date.now() + offset,
  seconds = (f) =>
    Math.max(0, Math.ceil((f.until ? f.until - now() : f.left) / 1000));
export function send(type, v) {
  if (!active || ws?.readyState !== 1) {
    notice("Reconnecting. Try again when live.");
    return false;
  }
  if ($("console")) $("console").disabled = true;
  ws.send(JSON.stringify({ type, v, rev, arm }));
  return true;
}
let timeout;
export function notice(msg) {
  $("notice").textContent = msg;
  clearTimeout(timeout);
  timeout = setTimeout(() => ($("notice").textContent = ""), 4500);
}
export async function awake() {
  try {
    await navigator.wakeLock?.request("screen");
  } catch {}
}
export function connect(
  id,
  role,
  render,
  status,
  count = () => {},
  tally = () => {},
  onError = () => {},
  onSuggestion = () => {},
) {
  let timer;
  function open() {
    clearTimeout(timer);
    active = false;
    status("Connecting…");
    const w = (ws = new WebSocket(
      (location.protocol === "https:" ? "wss://" : "ws://") +
        location.host +
        "/familyfeud/room/" +
        id +
        "?role=" +
        role,
    ));
    last = Date.now();
    w.onmessage = (e) => {
      if (ws !== w) return;
      last = Date.now();
      const m = JSON.parse(e.data);
      if (m.now) offset = m.now - Date.now();
      if ((m.s || m.error) && $("console")) $("console").disabled = false;
      if (m.error) {
        notice(m.error);
        onError(m.error);
      }
      if (m.suggestion) onSuggestion(m.suggestion);
      if (m.tally) tally(m.tally);
      if (m.count !== undefined) count(m.count, m.screens);
      if (m.s) {
        // A connected phone must return to this game even if the host reuses its short code.
        if (role === "vote" && m.s.permanentCode) id = m.s.permanentCode;
        active = true;
        attempt = 0;
        rev = m.rev;
        arm = m.arm;
        status("Live");
        render(m);
      }
    };
    w.onclose = () => {
      if (ws !== w) return;
      active = false;
      status(
        attempt ? "Check the room or connection. Retrying…" : "Reconnecting…",
      );
      timer = setTimeout(open, Math.min(6000, 700 * 2 ** attempt++));
    };
  }
  function check() {
    if (Date.now() - last > 33000) {
      ws?.close();
      open();
    } else if (ws?.readyState === 1) ws.send("ping");
  }
  setInterval(check, 15000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      awake();
      check();
    }
  });
  open();
}
