// Run after seed-replies.mjs. Only existing demo applicants with a reply may vote.
import { DatabaseSync } from "node:sqlite";
import { lstatSync } from "node:fs";
import assert from "node:assert/strict";

const file = "var/sandbox.sqlite";
assert(lstatSync("var").isDirectory() && lstatSync(file).isFile());
const db = new DatabaseSync(file);
const fixtures = [
  ["Пиксельный сад", [5, 5, 4, 5, 5], 5],
  ["Северная чашка", [4, 3, 4, 4, 3], 4],
  ["Форма и точка", [5, 4, 5, 4, 4], 3],
  ["Тёплая линия", [2, 3, 4, 3, 3], 2],
  ["Шесть маршрутов", [2, 2, 1, 3, 4], 1],
  ["Ясные цифры", [4, 4, 5, 3, 4], 5],
];
db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; BEGIN IMMEDIATE");
try {
  const eligible = db.prepare(`
    SELECT DISTINCT c.owner, a.candidate
    FROM companies c JOIN accounts e ON e.id=c.owner
    JOIN vacancies v ON v.owner=c.owner JOIN applications a ON a.job=v.id
    JOIN accounts u ON u.id=a.candidate
    WHERE c.name=? AND e.identity=? AND e.employer=1 AND u.identity=? AND u.employer=0
      AND EXISTS (SELECT 1 FROM json_each(a.data,'$.messages') m
                  WHERE json_extract(m.value,'$.employer')=1)`);
  const add = db.prepare(`INSERT INTO ratings(owner,candidate,stars,polite)
    VALUES(?,?,?,?) ON CONFLICT(owner,candidate) DO NOTHING`);
  let added = 0;
  fixtures.forEach(([name, stars, polite], group) => {
    stars.forEach((score,i) => {
      const pair = eligible.get(name, 'company:email:demo-team-'+group+'@example.invalid', 'demo-reply:'+group+':'+i);
      assert(pair, 'Нет тестового отклика с ответом для ' + name);
      added += add.run(pair.owner, pair.candidate, score, Number(i < polite)).changes;
    });
  });
  db.exec("COMMIT");
  console.log("Добавлено оценок:", added);
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
} finally {
  db.close();
}
