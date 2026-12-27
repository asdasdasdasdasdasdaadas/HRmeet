// Disposable loopback demo. Only the optional demo banner is shared.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { enroll, totp } from "../server/staff.mjs";
import { jobs } from "../data.js";

const entryPort = Number(process.env.DEMO_PORT || 3012);
const file = join(mkdtempSync(join(tmpdir(), "hrmeet-demo-")), "demo.sqlite");
const key = randomBytes(32);
const child = spawn(process.execPath, ["server/main.mjs"], {
  env: {
    HOST: "127.0.0.1",
    PORT: "0",
    NODE_ENV: "test",
    HR_SANDBOX: "1",
    HR_DEMO_ADS: process.env.HR_DEMO_ADS || "0",
    DB_FILE: file,
    ADMIN_KEY: key.toString("hex"),
  },
  stdio: ["ignore", "pipe", "inherit"],
});
process.on("exit", () => child.kill());
child.on("exit", () => process.exit());
const port = /HRmeet (\d+) SANDBOX/.exec(
  String((await once(child.stdout, "data"))[0]),
)[1];
const origin = "http://127.0.0.1:" + port;
const db = new DatabaseSync(file);
const login = "demo",
  password = randomBytes(32).toString("hex"),
  secret = randomBytes(20);
db.prepare(
  "INSERT INTO staff(login,role,salt,pw,secret) VALUES(?,?,?,?,?)",
).run(...(await enroll(login, "admin", password, key, secret)));
if (process.env.HR_EMPTY_DEMO !== "1") {
const names = [
  "Пиксельный сад",
  "Тёплая линия",
  "Студия «Среда»",
  "Бюро «Линия»",
];
names.forEach((name, i) => {
  const owner = "demo" + i;
  db.prepare("INSERT INTO accounts(id, employer) VALUES(?,1)").run(owner);
  db.prepare("INSERT INTO companies(owner,name) VALUES(?,?)").run(owner, name);
  db.prepare("INSERT INTO proofs VALUES(?,?,?,?)").run(
    owner,
    "000000000" + i,
    "https://example.com/company/" + i,
    "На проверке",
  );
});
jobs.forEach((job, i) => {
  const n = i % names.length;
  db.prepare("INSERT INTO vacancies(id,owner,data) VALUES(?,?,?)").run(
    i + 1,
    "demo" + n,
    JSON.stringify({ ...job, id: i + 1, company: names[n], revision: 1 }),
  );
});
db.exec(`INSERT INTO reports VALUES(1,'candidate1','В описании указана другая зарплата');
INSERT INTO reports VALUES(3,'candidate2','Работодатель просит оплатить обучение');
INSERT INTO applications(id,job,data) VALUES('sample',2,'{}');`);
db.prepare("INSERT INTO cases VALUES('case1','sample','Спор',?,?,NULL)").run(
  "Условия удалённой работы изменились после собеседования",
  Date.now(),
);
// Deterministic activity for the current and preceding 30-day periods.
const now = Date.now(),
  day = 86400000,
  shift = 10800000;
const today = Math.floor((now + shift) / day);
const addView = db.prepare("INSERT INTO views(job,day,n) VALUES(?,?,?)");
const addApp = db.prepare(
  "INSERT INTO applications(id,job,data) VALUES(?,?,?)",
);
db.exec("BEGIN");
const candidate = db.prepare("INSERT INTO accounts(id,employer) VALUES(?,0)");
for (let c = 0; c < 274; c++) candidate.run("candidate" + c);
for (let i = 0; i < 60; i++) {
  const start = (today - i) * day - shift;
  const volume =
    12 +
    Math.round(7 * Math.sin(i * 1.6) + 4 * Math.cos(i * 0.5)) +
    (i < 8 ? 6 : 0);
  for (let j = 1; j <= jobs.length; j++)
    addView.run(
      j,
      today - i,
      Math.ceil((volume * (2 + ((j * 13 + i) % 11))) / 7),
    );
  for (let k = 0; k < volume; k++) {
    const sent = start + Math.floor(((i ? day : now - start) * k) / volume);
    const reply = sent + (1 + ((i * 17 + k * 13) % 31)) * 3600000;
    const job =
      1 + Math.floor((((k * 29 + i * 7) % 100) / 100) ** 2 * jobs.length);
    addApp.run(
      "demo-" + i + "-" + k,
      job,
      JSON.stringify({ sent, replyAt: reply <= now ? reply : null }),
    );
  }
}
db.exec("COMMIT");
}
db.close();
// Create a normal session only for the throwaway staff fixture above.
const entry = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (
    req.headers.host !== `localhost:${entryPort}` ||
    req.url !== "/" ||
    req.method !== "GET" ||
    !["none", "same-origin"].includes(req.headers["sec-fetch-site"])
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  const r = await fetch(origin + "/admin/login", {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "X-HRmeet-Admin": "1",
    },
    body: JSON.stringify({
      login,
      password,
      code: totp(secret, Math.floor(Date.now() / 30000)),
    }),
  });
  if (!r.ok) {
    res.writeHead(409, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Повторите вход через 30 секунд.");
    return;
  }
  res.writeHead(302, {
    "Set-Cookie": r.headers
      .get("set-cookie")
      .replace("Path=/;", "Path=/admin/;"),
    Location: "http://localhost:" + port + "/admin/",
  });
  res.end();
});
entry.listen(entryPort, "127.0.0.1", () =>
  console.log(`Demo http://localhost:${entryPort}/ panel port`, port),
);
