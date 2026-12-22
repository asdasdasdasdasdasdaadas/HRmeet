import { firstReplyAt, firstReplyOutcome } from "../fairness.js";
const day = 86400000;
// Only count pending applications against a time target after that target has elapsed.
export function replies(rows, now = Date.now()) {
  const cohort = rows.filter(
    (a) =>
      a.sent >= now - 30 * day &&
      a.sent <= now &&
      !(a.status === "Отозван" && firstReplyAt(a) === null),
  );
  const durations = [],
    due = [],
    daily = [];
  for (const a of cohort) {
    const t = firstReplyAt(a);
    const answered = Number.isFinite(t) && t >= a.sent && t <= now;
    if (answered) durations.push(t - a.sent);
    const timing = firstReplyOutcome(a, now);
    if (["onTime", "late", "overdue"].includes(timing))
      due.push(timing === "onTime");
    if (now - a.sent >= day) daily.push(answered && t - a.sent <= day);
  }
  durations.sort((a, b) => a - b);
  const n = durations.length,
    median = n >= 5 ? (durations[(n - 1) >> 1] + durations[n >> 1]) / 2 : null;
  const percentage = (n, d) => (d >= 5 ? Math.round((100 * n) / d) : null);
  return {
    rate: percentage(n, cohort.length),
    medianMinutes: median === null ? null : Math.ceil(median / 60000),
    onTimeRate: percentage(due.filter(Boolean).length, due.length),
    fastReply:
      daily.length >= 5 && daily.filter(Boolean).length / daily.length >= 0.8,
  };
}
