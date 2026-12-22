// Synthetic history for seed-vacancies.mjs. Only touch the local sandbox.
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { snapshot } from "./fairness.js";
import { replies } from "./server/replies.mjs";
import assert from "node:assert/strict";
import { lstatSync } from "node:fs";

const file = "var/sandbox.sqlite";
assert(lstatSync(file).isFile() && lstatSync("var").isDirectory());
const db = new DatabaseSync(file);
const now = Date.now(),
  hour = 3600000;
const names = ["Анна", "Максим", "Ирина", "Артём", "Софья"];
const texts = [
  "Спасибо за отклик! Обсудим ваш опыт на коротком звонке?",
  "Получили резюме. Когда вам удобно поговорить?",
  "Спасибо за интерес к вакансии! Уточните, когда сможете начать работу.",
  "Изучили ваш отклик. Подходит ли вам указанный график?",
  "Спасибо за резюме! Есть ли вопросы об условиях работы?",
];
const q = (sql) => db.prepare(sql);
let added = 0;
db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; BEGIN IMMEDIATE");
try {
  const jobs = q(`SELECT v.* FROM vacancies v JOIN accounts a ON a.id=v.owner
   WHERE v.closed=0 AND v.position GLOB 'demo-[0-5]-[0-5]'
   AND a.identity='company:email:demo-team-' || substr(v.position,6,1) || '@example.invalid'`).all();
  assert(jobs.length, "Сначала запустите seed-vacancies.mjs");
  const totals = {};
  for (const row of jobs) {
    const job = JSON.parse(row.data);
    const [, group, index] = row.position.split("-").map(Number);
    const mode = (index + group) % 4;
    const hours = [
      [1, 2, 4, 8, 12],
      [2, 6, 12, 24, 36],
      [5, 12, 21, 32, 48],
      [1, 5, 9, 14],
    ][mode];
    const prior = q("SELECT data FROM applications WHERE job=?").all(row.id);
    if (!prior.length && job.revision === 1) {
      // Keep publication before the first application, without changing confirmation.
      const start = Math.min(job.published, now - (110 + (row.id % 20)) * hour);
      q(
        "UPDATE vacancies SET data=json_set(data,'$.published',?) WHERE id=?",
      ).run(start, row.id);
      q("UPDATE history SET at=? WHERE job=? AND kind='Опубликована'").run(
        start,
        row.id,
      );
    }
    for (const [i, h] of hours.entries()) {
      const identity = "demo-reply:" + group + ":" + i;
      const candidate =
        q("SELECT id FROM accounts WHERE identity=?").get(identity)?.id ??
        randomUUID();
      const profile = {
        name: names[i] + " · Демо",
        contact: "candidate-" + group + "-" + i + "@example.invalid",
        phone: "",
      };
      q(
        "INSERT INTO accounts(id,identity,employer,data) VALUES(?,?,0,?) ON CONFLICT(identity) DO NOTHING",
      ).run(
        candidate,
        identity,
        JSON.stringify({ profile, cvs: [], saved: [], hidden: [], read: true }),
      );
      const sent = now - (100 - i * 12) * hour - (row.id % 20) * 60000;
      const replyAt = sent + h * hour;
      const thread = randomUUID();
      const app = {
        id: row.id,
        thread,
        sent,
        seen: sent + hour / 2,
        replyAt,
        dueAt: sent + job.days * 24 * hour,
        cv: {
          ...profile,
          key: randomUUID(),
          title: job.title,
          city: job.city,
          exp: job.exp,
          format: job.format,
          skills: job.skills,
        },
        terms: {
          ...snapshot(job),
          passport: job.passport,
          contract: job.contract,
          revision: job.revision,
        },
        letter: "Тестовый отклик для проверки сроков ответа.",
        blind: false,
        searchMode: "Активно ищу работу",
        messages: [{ text: texts[i], at: replyAt, employer: true }],
      };
      added += q(
        "INSERT INTO applications(id,job,candidate,data) VALUES(?,?,?,?) ON CONFLICT(job,candidate) DO NOTHING",
      ).run(thread, row.id, candidate, JSON.stringify(app)).changes;
    }
    const rows = q("SELECT data FROM applications WHERE job=?")
      .all(row.id)
      .map((r) => JSON.parse(r.data));
    const stats = replies(rows, now);
    if (!prior.length) assert.equal(stats.fastReply, mode < 2);
    const region = job.city + (job.passport.reserve ? " (резерв)" : "");
    const counts = (totals[region] ??= { total: 0, fast: 0 });
    counts.total++;
    if (stats.fastReply) {
      counts.fast++;
      if (job.city === "Москва") console.log(job.title, job.format, job.exp);
    }
  }
  db.exec("COMMIT");
  console.log({ added, totals });
} catch (e) {
  db.exec("ROLLBACK");
  throw e;
} finally {
  db.close();
}
