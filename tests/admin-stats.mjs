import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { overview } from "../server/admin-stats.mjs";
const db = new DatabaseSync(":memory:");
const get = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
const now = Date.parse("2026-07-14T21:15:00Z");
const day = 86400000;
const today = Math.floor((now + 10800000) / day);
db.exec(`CREATE TABLE accounts(employer);CREATE TABLE companies(id);CREATE TABLE views(day,n);CREATE TABLE applications(job,data);CREATE TABLE vacancies(id,data,closed);
INSERT INTO vacancies VALUES(1,'{"title":"Тест","company":"Пример"}',0),(2,'{"blocked":true}',1);
INSERT INTO accounts VALUES(0),(1);
INSERT INTO views VALUES(${today},9),(${today},4),(${today - 7},7);`);
for (const a of [
  { sent: now - 1000, cv: { name: "private" } },
  { sent: now - day, replyAt: now },
  {
    sent: now - 65 * day,
    messages: [{ at: now, employer: true, text: "private" }],
  },
  { sent: now - 7 * day, replyAt: now + 1000 },
  { sent: now + day },
])
  db.prepare("INSERT INTO applications VALUES(1,?)").run(JSON.stringify(a));
const result = overview(get, all, 7, now);
assert.equal(result.series.length, 14);
assert.deepEqual(result.series.at(-1), {
  date: Date.UTC(2026, 6, 15),
  views: 13,
  applications: 1,
  replies: 2,
  fast: 1,
});
assert.equal(result.series[6].views, 7);
assert.equal(result.top[0].count, 2);
assert.equal(result.totals.active, 1);
assert.equal(result.totals.candidates, 1);
assert(!JSON.stringify(result).includes("private"));
db.close();
console.log("PASS Moscow dates, cohorts, 24 hours, aggregate privacy, totals");
