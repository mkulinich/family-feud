import { clean, key, rank } from "./assets/survey.js";
export function makePoll(input, now = Date.now()) {
  const { questions, duration, showPrompt } = input;
  if (!Number.isInteger(duration) || duration < 1 || duration > 3600)
    throw Error("Choose a time from 1 to 3600 seconds.");
  if (!Array.isArray(questions) || !questions.length || questions.length > 10)
    throw Error("Send one to ten questions together.");
  const prompts = questions.map(({ q, options }) => {
    if (!Array.isArray(options) || options.length === 1 || options.length > 20)
      throw Error("Leave choices blank or enter 2–20 options.");
    const choices = options.map((x) => clean(x));
    if (
      choices.some((x) => !key(x)) ||
      new Set(choices.map(key)).size !== choices.length
    )
      throw Error("Use distinct, readable choices.");
    return { q: clean(q, 125), options: choices };
  });
  if (new Set(prompts.map((p) => p.q.toLowerCase())).size !== prompts.length)
    throw Error("Each prompt must be different.");
  return {
    id: crypto.randomUUID(),
    questions: prompts,
    until: now + duration * 1000,
    phase: "open",
    shareAnswers: input.shareAnswers !== false,
    hidden: [],
    showPrompt: !!showPrompt,
    display: true,
  };
}
export function ballot(p, v, now = Date.now()) {
  if (!p || p.phase !== "open" || now >= p.until || v.id !== p.id)
    throw Error("This survey has closed.");
  if (!Number.isInteger(v.index) || !p.questions[v.index])
    throw Error("Choose a question.");
  const a = clean(v.answer),
    options = p.questions[v.index].options;
  if (!key(a) || (options.length && !options.includes(a)))
    throw Error("Choose a valid answer.");
  return [v.index, key(a), a];
}
export function boards(p, rows, edits) {
  if (p?.phase !== "review") throw Error("Close the survey first.");
  const results = p.questions
    .map(({ q }, i) => ({
      q,
      a: rank(rows[i], edits),
      survey: true,
      // One ballot per person per question, including answers left off the board.
      respondents: rows[i].reduce((n, row) => n + row.count, 0),
    }))
    .filter((x) => x.a.length);
  if (!results.length) throw Error("Keep at least one answer to make a board.");
  return results;
}
export function publicPoll(p, code) {
  return {
    code,
    display: !!p?.display,
    phase: p?.phase || "waiting",
    id: p?.id,
    until: p?.until,
    prompt:
      p?.showPrompt && p.phase === "open" && p.questions.length === 1
        ? p.questions[0].q
        : "",
    size: p?.questions?.length || 0,
  };
}

// Only anonymous labels go to phones. Keep them in arrival order so a
// popular answer never moves underneath a voter’s finger.
export function suggestions(p, rows) {
  if (p?.phase !== "open" || !p.shareAnswers) return [];
  const hidden = new Set(p.hidden);
  return rows.map((list, i) =>
    p.questions[i].options.length
      ? []
      : list
          .filter((row) => !hidden.has(row.id))
          .sort((a, b) => a.id - b.id)
          .map(({ label }) => label),
  );
}
