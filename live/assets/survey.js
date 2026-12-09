// Shared by the host preview and the authoritative room scorer.
export function clean(value, max = 28) {
  if (typeof value !== "string") throw Error("Enter text.");
  const s = value
    .normalize("NFKC")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s || s.length > max) throw Error("Use 1–" + max + " characters.");
  return s;
}
export function key(text) {
  return clean(text)
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[.!?,;:]+$/g, "")
    .trim();
}
export function rank(rows, edits = {}) {
  const groups = new Map();
  for (const r of rows) {
    const label = Object.hasOwn(edits, r.id) ? edits[r.id] : r.label;
    if (label === "") continue;
    const k = key(label);
    if (!k) throw Error("Use a readable answer or exclude it.");
    const g = groups.get(k) || { text: clean(label), points: 0, first: r.id };
    if (Object.hasOwn(edits, r.id)) g.text = clean(label);
    g.points += r.count;
    g.first = Math.min(g.first, r.id);
    groups.set(k, g);
  }
  return [...groups.values()]
    .sort((a, b) => b.points - a.points || a.first - b.first)
    .slice(0, 8)
    .map((g) => [g.text, g.points]);
}
export function timeLeft(end, now) {
  const s = Math.max(0, Math.ceil((end - now) / 1000));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
export function audienceCode(value) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9]{3,12}$/.test(value.trim()))
    return "";
  return value.trim().toUpperCase();
}
export function voteURL(code, custom = false) {
  return (
    location.origin + "/familyfeud/vote/" + (custom ? "" : "?code=") + code
  );
}
