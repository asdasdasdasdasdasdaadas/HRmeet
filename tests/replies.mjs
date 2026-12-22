import { replies } from "../server/replies.mjs";
import {
  decisionAt,
  firstReplyAt,
  firstReplyDeadline,
  firstReplyOutcome,
} from "../fairness.js";
import { isFast, bySpeed, timeLabel } from "../replySpeed.js";
import assert from "node:assert/strict";
const now = Date.now(),
  day = 86400000;
const row = (h, age = 4) => ({
  sent: now - age * day,
  dueAt: now - (age - 1) * day,
  ...(h === null ? {} : { replyAt: now - age * day + h * 3600000 }),
});
const cohort = [1, 2, 4, 24, null].map((h) => row(h));
const sample = (rows) => ({ owner: "firm", days: 1, ...replies(rows, now) });
assert.equal(isFast(sample([])), false);
assert.equal(isFast(sample(cohort.slice(0, 4))), false);
assert.equal(isFast(sample(cohort)), true);
assert.equal(sample(cohort).medianMinutes, null);
assert.equal(sample([...cohort, row(null, 0)]).onTimeRate, 80);
assert.equal(sample([...cohort, row(null, 31)]).rate, 80);
assert.equal(sample([...cohort, row(48)]).fastReply, false);
assert.equal(sample([...cohort, row(48)]).medianMinutes, 240);
assert.equal(sample([...cohort, row(48), row(10)]).medianMinutes, 420);
assert.equal(
  sample([...cohort, { ...row(40), firstDueAt: now - 3 * day, dueAt: now }])
    .onTimeRate,
  67,
);
assert.ok(bySpeed(sample([]), sample([...cohort, row(48)])) > 0);
assert.equal(timeLabel(90), "1 ч 30 мин");
const base = row(null);
const groupOnly = {
  ...base,
  seen: base.sent + 200,
  feedback: [
    {
      kind: "deadline",
      dueAt: base.dueAt,
      until: "2026-01-02",
      at: base.sent + 100,
    },
  ],
};
assert.equal(firstReplyAt(groupOnly), null);
assert.equal(firstReplyOutcome(groupOnly, now), "overdue");
assert.equal(firstReplyOutcome(groupOnly, base.dueAt), "pending");
assert.equal(decisionAt(groupOnly), null);
const replied = {
  ...groupOnly,
  messages: [
    { employer: false, at: base.sent + 500 },
    { employer: true, at: base.sent + 3600000 },
  ],
};
assert.equal(firstReplyAt(replied), base.sent + 3600000);
assert.equal(firstReplyOutcome(replied, now), "onTime");
assert.equal(decisionAt(replied), null);
const invited = { ...replied, status: "Приглашение", decided: base.dueAt + 1 };
assert.equal(firstReplyOutcome(invited, now), "onTime");
assert.equal(decisionAt(invited), base.dueAt + 1);
const reconsidered = {
  ...replied,
  firstDueAt: base.dueAt,
  dueAt: now + day,
  appeal: { replied: now },
  previous: { at: base.dueAt + 1 },
};
assert.equal(firstReplyDeadline(reconsidered), base.dueAt);
assert.equal(decisionAt(reconsidered), null);
assert.equal(firstReplyOutcome({ ...groupOnly, status: "Отозван" }, now), null);
assert.equal(firstReplyDeadline({ sent: base.sent }), null);
console.log("Reply cohorts, times, deadlines and ordering OK");
