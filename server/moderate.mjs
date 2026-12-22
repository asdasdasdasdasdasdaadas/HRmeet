import { schema } from "./staff.mjs";
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
const file = process.env.DB_FILE;
if (!file || !existsSync(file))
  throw Error("Укажите DB_FILE для выбранного стенда");
const db = new DatabaseSync(file);
const [action, id, text] = process.argv.slice(2);
db.exec("PRAGMA busy_timeout=3000");
db.exec(schema);
if (action === "list") {
  for (const [name, q] of Object.entries({
    companies:
      "SELECT p.*, c.name FROM proofs p JOIN companies c ON p.owner=c.owner WHERE p.status='На проверке'",
    cases: "SELECT * FROM cases WHERE resolution IS NULL",
    reports: "SELECT job,issue FROM reports",
    payments:
      "SELECT thread,state FROM payments WHERE state in ('reserve','refund','pay')",
  }))
    console.log(name, db.prepare(q).all());
} else if (
  ["approve", "deny", "resolve", "hideVote", "close"].includes(action) &&
  id &&
  text?.trim()
) {
  db.exec("BEGIN IMMEDIATE");
  let x;
  if (action === "resolve" || action === "hideVote") {
    if (action === "hideVote")
      db.prepare(
        "DELETE FROM votes WHERE thread=(SELECT thread FROM cases WHERE id=? AND resolution IS NULL)",
      ).run(id);
    x = db
      .prepare(
        "UPDATE cases SET resolution=? WHERE id=? AND resolution IS NULL",
      )
      .run(text, id);
  } else if (action === "close") {
    x = db
      .prepare(
        "UPDATE vacancies SET closed=1,data=json_set(data,'$.blocked',1) WHERE id=?",
      )
      .run(Number(id));
  } else
    x = db
      .prepare(
        "UPDATE proofs SET status=? WHERE owner=? AND status='На проверке'",
      )
      .run(action === "approve" ? "Подтверждена" : "Отклонена", id);
  if (!x.changes) throw Error("Нет подходящей записи");
  db.prepare("INSERT INTO events(actor,entity,action,at) VALUES(?,?,?,?)").run(
    "moderator",
    id,
    action + " " + text,
    Date.now(),
  );
  db.prepare(
    "INSERT INTO audit(at,login,action,target,note) VALUES(?,?,?,?,?)",
  ).run(Date.now(), "CLI", action, id, text);
  db.exec("COMMIT");
  console.log("Готово");
} else
  throw Error(
    "list | approve/deny OWNER NOTE | resolve/hideVote CASE NOTE | close JOB NOTE",
  );
db.close();
