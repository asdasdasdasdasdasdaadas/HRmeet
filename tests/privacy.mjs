import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openEraseJournal } from "../server/erase-journal.mjs";
import { makeOfflineBackup, buildRestoreCandidate } from "../server/offline-restore.mjs";
import { DAY, eraseAccount, eraseResume } from "../server/privacy.mjs";

const root = await mkdtemp(join(tmpdir(), "hrmeet-private-check-"));
const file = join(root, "synth.sqlite"), journalPath = join(root, "journal");
let child, base;
async function start(db = file, journal = journalPath) {
  child = spawn(process.execPath, ["server/main.mjs"], {
    env: { HR_PHONE_LOGIN: "1", HR_SANDBOX: "1", NODE_ENV: "test", HOST: "127.0.0.1", PORT: "0",
      DB_FILE: db, HR_ERASURE_JOURNAL_DIR: journal,
      HR_ACCOUNT_INACTIVE_DAYS: "14", HR_APPLICATION_DAYS: "21", HR_BACKUP_DAYS: "5" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const [out] = await once(child.stdout, "data", { signal: AbortSignal.timeout(7000) });
  const m = /HRmeet (\d+) SANDBOX/.exec(String(out));
  assert(m, String(out));
  base = "http://127.0.0.1:" + m[1];
}
async function stop() {
  if (!child) return;
  if (child.exitCode === null && child.signalCode === null) {
    child.kill();
    await once(child, "exit");
  }
  child = null;
}
async function get(path = "state", user) {
  const r = await fetch(base + "/api/" + path, { headers: { Cookie: user?.cookie || "" } });
  assert.equal(r.status, 200);
  return r.json();
}
async function post(path, body, user, status = 200) {
  const r = await fetch(base + "/api/" + path, {
    method: "POST",
    headers: { Cookie: user?.cookie || "", "X-HRmeet": "1", "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, ...(user?.uid ? { uid: user.uid } : {}) }),
  });
  const data = await r.json();
  assert.equal(r.status, status, JSON.stringify(data));
  return { data, cookies: r.headers.getSetCookie().map((c) => c.split(";")[0]) };
}
async function signUp(n, employer = false) {
  const phone = "7999000" + String(7000 + n);
  const requested = await post("code", { phone, employer });
  const device = requested.cookies.join("; ");
  const name = employer ? "Учебная компания " + n : "Тестовый пользователь " + n;
  const result = await post("verify", {
    id: requested.data.id, pin: requested.data.code, name,
    ...(employer ? { organization: name } : {}),
  }, { cookie: device });
  const user = { cookie: [device, ...result.cookies].join("; "), name };
  user.uid = (await get("state", user)).uid;
  assert(user.uid);
  return user;
}
async function makeJob(user, suffix) {
  const j = await post("jobs", { job: {
    company: user.name, position: "workspace-" + suffix, title: "Тестовая вакансия " + suffix,
    city: "Москва", format: "Удалённо", exp: "1–3 года", min: 120, max: 155,
    days: 1, contract: "Трудовой договор", test: "Без тестового",
    task: "Координировать учебные проекты", skills: "Планирование",
    passport: { base: 120000, bonus: 35000, trial: 0, schedule: "5/2",
      overtime: "Нет", stages: 2, places: 1, reason: "Учебная роль" },
  } }, user);
  return { ...j.data.job, id: j.data.id };
}
async function saveCvs(user, cvs, status = 200) {
  const state = await get("state", user);
  return post("profile", { rev: state.rev, data: { ...state.db, cvs } }, user, status);
}
const cv = (marker) => ({ key: randomUUID(), title: "Координатор", name: marker,
  skills: "Учебный навык", contact: "candidate@example.invalid", exp: "1–3 года" });
async function apply(user, job, resume, letter = "") {
  const thread = randomUUID();
  await post("application", { action: "apply", job: job.id, cv: resume.key, thread, letter,
    confirmed: true, revision: job.revision }, user);
  return thread;
}
function withDb(fn) {
  const db = new DatabaseSync(file);
  try { return fn(db); } finally { db.close(); }
}

try {
  await start();
  const p = await get("privacy");
  assert.deepEqual([p.accountInactiveDays,p.applicationDays,p.backupDays,p.enforced,p.scope],[14,21,5,true,"sandbox"]);
  const hr = await signUp(1, true), otherHR = await signUp(2,true);
  const a = await signUp(3), b = await signUp(4), expiry = await signUp(5);
  const job = await makeJob(hr, "QA"), job2 = await makeJob(hr, "Контроль");
  const a1 = cv("СИНТЕТИЧЕСКАЯ КОПИЯ А"), a2 = cv("КОНТРОЛЬНАЯ КОПИЯ А"), b1 = cv("СИНТЕТИЧЕСКАЯ КОПИЯ Б");
  await saveCvs(a, [a1,a2]); await saveCvs(b,[b1]);
  const thread1 = await apply(a,job,a1,"Вымышленное письмо А");
  const thread2 = await apply(a,job2,a2);
  const threadB = await apply(b,job,b1,"Вымышленное письмо Б");
  assert.equal((await get("state", hr)).threads[thread1].cv.name,a1.name);
  assert.equal((await get("state", otherHR)).threads[thread1],undefined);
  assert(!JSON.stringify(await get()).includes(a1.name));
  const backup = join(root,"original-backup");
  await makeOfflineBackup(file,journalPath,backup);
  const oldSnapshot = await readFile(join(backup,"snapshot.sqlite"));

  await saveCvs(a,[a2]);
  const updated = (await get("state",hr)).threads;
  assert.equal(updated[thread1].cvErased,true);
  assert.equal(updated[thread1].cv.name,"Резюме удалено");
  assert.equal(updated[thread1].letter,"Вымышленное письмо А");
  assert.equal(updated[thread2].cv.name,a2.name);
  assert.equal((await get("state",a)).threads[thread1].cvErased,true);
  await saveCvs(a,[a1,a2],409);
  console.log("Privacy: configured terms, private visibility, one CV erased from two roles' snapshots without deleting the other application OK");

  // Advance only a synthetic DB field, not the wall clock or a user account.
  const realB = withDb(db => {
    const s = db.prepare("SELECT expires FROM sessions WHERE uid=?").get(b.uid).expires;
    db.prepare("UPDATE sessions SET expires=? WHERE uid=?").run(s-16*60000,b.uid);
    return s;
  });
  await post("privacy",{action:"erase-account",confirm:true},b,409);
  withDb(db => db.prepare("UPDATE sessions SET expires=? WHERE uid=?").run(realB,b.uid));
  await post("privacy",{action:"erase-account",confirm:false},b,400);
  const out = await post("privacy",{action:"erase-account",confirm:true},b);
  assert.equal(out.data.erased,true);
  assert(out.cookies.includes("hrsid="));
  assert.equal((await get("state",b)).uid,undefined);
  assert.equal((await get("state",hr)).threads[threadB],undefined);
  assert.equal(withDb(db=>db.prepare("SELECT 1 FROM accounts WHERE id=?").get(b.uid)),undefined);
  console.log("Privacy: account confirmation, fresh sign-in, session revocation and erasure of employer-visible copy OK");

  const restored = join(root,"restored-candidate");
  await buildRestoreCandidate(backup,journalPath,restored,(db,event) => event.cvDigest
    ? eraseResume(db,event.uid,event.cvDigest,{hashed:true})
    : eraseAccount(db,event.uid));
  assert(oldSnapshot.equals(await readFile(join(backup,"snapshot.sqlite"))));
  assert(openEraseJournal(journalPath).list().every(e=>!JSON.stringify(e).includes(a1.key)));
  const recoveredFile=join(restored,"candidate.sqlite");
  const recovered=new DatabaseSync(recoveredFile,{readOnly:true});
  try {
    assert.equal(recovered.prepare("SELECT 1 FROM accounts WHERE id=?").get(b.uid),undefined);
    assert.equal(recovered.prepare("SELECT 1 FROM applications WHERE id=?").get(threadB),undefined);
    const copy=JSON.parse(recovered.prepare("SELECT data FROM applications WHERE id=?").get(thread1).data);
    assert.equal(copy.cvErased,true);
    assert(!JSON.stringify(copy).includes(a1.name));
    assert.deepEqual(recovered.prepare("PRAGMA foreign_key_check").all(),[]);
  } finally { recovered.close(); }
  console.log("Privacy: restored old real-app snapshot on a new filesystem path; account and CV never reappear; source unchanged OK");

  withDb(db => {
    db.prepare("UPDATE applications SET data=json_set(data,'$.sent',?) WHERE id=?").run(Date.now()-22*DAY,thread2);
    db.prepare("UPDATE privacy_activity SET signed_in=? WHERE uid=?").run(Date.now()-15*DAY,expiry.uid);
  });
  await stop();
  await start();
  assert.equal((await get("state",hr)).threads[thread2],undefined);
  assert.equal((await get("state",expiry)).uid,undefined);
  assert.equal((await get("state",a)).threads[thread1].cvErased,true);
  console.log("Privacy: configured application TTL and candidate inactivity cleanup on boot; surviving unrelated records OK");
} finally {
  await stop();
  await rm(root,{recursive:true,force:true});
}
