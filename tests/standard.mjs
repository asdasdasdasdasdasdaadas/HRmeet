import assert from "node:assert/strict";
import { validInn, queueStats, redact } from "../server/standard.mjs";
const now = Date.now(),
  job = { published: now },
  batch = (n) =>
    Array.from({ length: n }, () => ({
      sent: now - 1000,
      seen: now,
      dueAt: now + 10000,
    }));
assert.equal(queueStats(batch(59), job, now).penalty, 0);
assert.equal(queueStats(batch(60), job, now).penalty, 1);
assert(queueStats(batch(100), job, now).pause);
assert(!queueStats([...batch(99), { status: "Отказ" }], job, now).pause);
assert(queueStats(batch(10), job, now + 20000).pause);
const replied = queueStats(
  batch(10).map((a) => ({ ...a, replyAt: now })),
  job,
  now + 20000,
);
assert.equal(replied.pending, 10);
assert.equal(replied.late, 0);
assert.equal(replied.pause, "");
assert(queueStats([], job, now + 7 * 86400000).pause);
assert(validInn("7707083893"));
assert(!validInn("0000000000"));
const masked = redact({
  thread: "e428ea-21",
  blind: true,
  cv: {
    name: "Тест Иванов",
    history: "Тест Иванов, +7 999 111 22 33, опыт с 2021",
    education: "2020",
    contact: "test@example.com",
  },
});
assert(!JSON.stringify(masked).match(/Иванов|999|2021|example|2020/));
console.log("Queue, freshness and redaction OK");
