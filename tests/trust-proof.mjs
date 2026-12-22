import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { enroll, totp } from "../server/staff.mjs";
import { openEraseJournal } from "../server/erase-journal.mjs";

const dir = mkdtempSync(join(tmpdir(), "hr-proof-"));
const file = join(dir, "test.sqlite");
const journal = join(dir, "journal");
openEraseJournal(journal, { create: true });
const key = randomBytes(32);
const site = "https://hrmeet.example";
const fakeSms = `globalThis.fetch = async (target, options) => {
  if (target !== 'https://sms.example/test') throw new Error('External call disabled');
  process.stdout.write(JSON.parse(options.body).code + '\\n');
  return {ok:true};
}; await import('./server/main.mjs');`;
const server = spawn(process.execPath, ["--input-type=module", "-e", fakeSms], {
  env: { ...process.env, HOST: "127.0.0.1", PORT: "0", NODE_ENV: "production",
    HR_PHONE_LOGIN: "1", HR_SANDBOX: "0", SITE_URL: site, ADMIN_URL: "", DB_FILE: file, ADMIN_KEY: key.toString("hex"),
    HR_ERASURE_JOURNAL_DIR: journal, SMS_URL: "https://sms.example/test", SMS_TOKEN: "mock", PAYMENT_URL: "", PAYMENT_TOKEN: "",
    OTP_SECRET: randomBytes(32).toString("hex") },
  stdio: ["ignore", "pipe", "inherit"],
});
const line = async () => String((await once(server.stdout, "data", { signal: AbortSignal.timeout(6000) }))[0]).trim();
let db;
try {
  const local = "http://127.0.0.1:" + (await line()).split(" ")[1];
  async function post(url, body, session = "", status = 200) {
    const res = await fetch(local + url, {
      method: "POST",
      headers: { Origin: site, Cookie: session, "Content-Type": "application/json",
        "X-HRmeet": "1", "X-HRmeet-Admin": "1" },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, status, url);
    return res;
  }
  const pin = line();
  const { id } = await (await post("/api/code", { phone: "79990000001", employer: true })).json();
  const organization = "Вымышленная студия";
  const cookie = (await post("/api/verify", { id, pin: await pin, name: "Проверка", organization }))
    .headers.get("set-cookie").split(";")[0];
  const { uid } = await (await fetch(local + "/api/state", { headers: { Cookie: cookie } })).json();
  const job = {
    company: organization, position: "trust", title: "Менеджер проектов", city: "Москва",
    format: "Удалённо", exp: "1–3 года", min: 120, max: 155, days: 1, contract: "Трудовой договор",
    test: "Без тестового", task: "Координировать проекты", skills: "Планирование",
    passport: { base: 120000, bonus: 35000, trial: 0, schedule: "5/2",
      overtime: "Нет", stages: 2, places: 1, reason: "Новый отдел" },
  };
  await post("/api/jobs", { uid, job }, cookie, 409);
  await post("/api/team", {uid,action:"verify",inn:"0000000000",ref:"Тест"},cookie,400);
  await post("/api/team", { uid, action: "verify", inn: "9999999998", ref: "Вымышленная компания; учебная заявка" }, cookie);
  await post("/api/jobs", { uid, job }, cookie, 409);
  db = new DatabaseSync(file);
  const secret = randomBytes(20);
  const login = "trust.staff";
  const password = randomBytes(24).toString("hex");
  db.prepare("INSERT INTO staff(login,role,salt,pw,secret) VALUES(?,?,?,?,?)")
    .run(...(await enroll(login, "moderator", password, key, secret)));
  const staffLogin = await post("/admin/login", { login, password, code: totp(secret, Math.floor(Date.now()/30000)) });
  const staffCookie = staffLogin.headers.get("set-cookie").split(";")[0];
  const { csrf } = await staffLogin.json();
  const queue = async () => (await post("/admin/list", { csrf, tab: "proofs" }, staffCookie)).json();
  const first = (await queue()).rows[0];
  await post("/admin/decide",{csrf,tab:"proofs",id:uid,rev:first.rev,action:"deny",note:"Внутреннее пояснение",feedback:"Уточните документ"},staffCookie);
  const after = await (await fetch(local + "/api/state", {headers:{Cookie:cookie}})).json();
  assert.equal(after.catalog.work.proofFeedback,"Уточните документ");
  assert(!JSON.stringify(after).includes("Внутреннее пояснение"));
  await post("/api/team",{uid,action:"verify",inn:"9999999998",ref:"Исправленная заявка"},cookie);
  const {rows}=await queue();
  assert.equal(rows[0].id, uid);
  await post("/admin/decide", { csrf, tab: "proofs", id: uid, rev: rows[0].rev,
    action: "approve", note: "Учебная заявка проверена" }, staffCookie);
  await post("/api/jobs", { uid, job }, cookie);
  assert.ok((await (await fetch(local + "/api/state")).json()).listings.some(x => x.title === job.title));
  console.log("Company proof: cannot publish before review; named moderator approval makes vacancy publishable");
} finally {
  db?.close();
  server.kill();
  if (server.exitCode === null && server.signalCode === null) await once(server, "exit");
  rmSync(dir, { recursive: true, force: true });
}
