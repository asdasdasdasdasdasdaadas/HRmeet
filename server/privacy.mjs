import { createHash } from "node:crypto";
import { digestResumeKey } from "./erase-journal.mjs";

export const DAY = 86400000;
export const policyVersion = "2026-12-draft";
const digest = (value) => createHash("sha256").update(value).digest("hex");

export function readPrivacyPolicy(env = process.env) {
  function days(key, fallback, min, max) {
    const raw = env[key];
    if (raw === undefined) return fallback;
    if (!/^\d+$/.test(raw) || +raw < min || +raw > max)
      throw Error(`${key}: expected a number of days in ${min}..${max}`);
    return Number(raw);
  }
  return {
    policyVersion,
    accountInactiveDays: days("HR_ACCOUNT_INACTIVE_DAYS", 365, 7, 1825),
    applicationDays: days("HR_APPLICATION_DAYS", 180, 1, 730),
    backupDays: days("HR_BACKUP_DAYS", 30, 1, 90),
    retentionAnchor: "application-sent",
    cvRemoval: "snapshot-erasure",
  };
}

export function initializePrivacy(db, now = Date.now(), journalId) {
  db.exec(`CREATE TABLE IF NOT EXISTS privacy_activity (
    uid TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    signed_in INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS privacy_by_signin ON privacy_activity(signed_in);
  CREATE TABLE IF NOT EXISTS privacy_meta (name TEXT PRIMARY KEY, at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS privacy_journal (slot INTEGER PRIMARY KEY CHECK(slot=1), id TEXT NOT NULL);`);
  if (journalId) {
    db.prepare("INSERT OR IGNORE INTO privacy_journal VALUES (1,?)").run(journalId);
    if (db.prepare("SELECT id FROM privacy_journal WHERE slot=1").get().id !== journalId)
      throw Error("Database erasure journal mismatch");
  }
  db.prepare("INSERT OR IGNORE INTO privacy_meta VALUES ('classified',?)").run(now);
  const classified = db.prepare("SELECT at FROM privacy_meta WHERE name='classified'").get().at;
  db.prepare(
    "INSERT OR IGNORE INTO privacy_activity SELECT id,? FROM accounts WHERE employer=0",
  ).run(classified);
}

export function markCandidateSignIn(db, uid, now = Date.now()) {
  db.prepare(
    "INSERT INTO privacy_activity VALUES (?,?) ON CONFLICT(uid) DO UPDATE SET signed_in=excluded.signed_in",
  ).run(uid, now);
}

function eraseApplication(db, thread) {
  db.prepare("DELETE FROM assignments WHERE thread=?").run(thread);
  db.prepare("DELETE FROM votes WHERE thread=?").run(thread);
  db.prepare("DELETE FROM cases WHERE thread=?").run(thread);
  // Preserve historical accounting evidence and do not call/alter any external financial system.
  // Removing the local candidate link is not a reversal, refund or settlement.
  db.prepare("UPDATE payments SET candidate=NULL WHERE thread=?").run(thread);
  db.prepare(
    "DELETE FROM events WHERE entity=? OR (action='deadlines' AND instr(','||entity||',', ','||?||',')>0)",
  ).run(thread, thread);
  db.prepare("DELETE FROM applications WHERE id=?").run(thread);
}

// Called in a transaction after the durable journal has recorded an account erasure.
export function eraseAccount(db, uid) {
  const account = db.prepare("SELECT identity,employer FROM accounts WHERE id=?").get(uid);
  if (!account || account.employer !== 0) return false;
  for (const application of db.prepare("SELECT id FROM applications WHERE candidate=?").all(uid))
    eraseApplication(db, application.id);
  db.prepare("UPDATE payments SET candidate=NULL WHERE candidate=?").run(uid);
  db.prepare("DELETE FROM ratings WHERE candidate=?").run(uid);
  db.prepare("DELETE FROM reports WHERE actor=?").run(uid);
  db.prepare("DELETE FROM events WHERE actor=? OR entity=?").run(uid, uid);
  db.prepare("DELETE FROM sessions WHERE uid=?").run(uid);
  db.prepare("DELETE FROM codes WHERE identity=?").run(account.identity);
  db.prepare("DELETE FROM limits WHERE k IN (?,?,?)").run(
    (account.identity.includes("email:") ? "email:" : "phone:") + digest(account.identity), "write:" + uid, "assistant:" + uid,
  );
  db.prepare("DELETE FROM privacy_activity WHERE uid=?").run(uid);
  db.prepare("DELETE FROM accounts WHERE id=?").run(uid);
  return true;
}

// Remove a selected snapshot while retaining the vacancy, letter, chat and status of that application.
export function eraseResume(db, uid, keyOrHash, { hashed = false, profile = true } = {}) {
  const target = hashed ? keyOrHash : digestResumeKey(uid, keyOrHash);
  const matches = (key) => typeof key === "string" && key.length > 0 &&
    key.length <= 120 && digestResumeKey(uid, key) === target;
  let changed = false;
  if (profile) {
    const user = db.prepare("SELECT data FROM accounts WHERE id=? AND employer=0").get(uid);
    if (user) {
      const data = JSON.parse(user.data);
      const old = Array.isArray(data.cvs) ? data.cvs : [];
      const next = old.filter((cv) => !matches(cv?.key));
      if (next.length !== old.length) {
        data.cvs = next;
        db.prepare("UPDATE accounts SET data=?,rev=rev+1 WHERE id=?")
          .run(JSON.stringify(data), uid);
        changed = true;
      }
    }
  }
  for (const r of db.prepare("SELECT id,data FROM applications WHERE candidate=?").all(uid)) {
    const data = JSON.parse(r.data);
    if (!matches(data.cv?.key)) continue;
    data.cv = { name: "Резюме удалено", title: "Резюме удалено" };
    data.cvErased = true;
    db.prepare("UPDATE applications SET data=? WHERE id=?")
      .run(JSON.stringify(data), r.id);
    changed = true;
  }
  return changed;
}

export function replayErasure(db, journal) {
  let changed = false;
  for (const event of journal.list()) {
    const result = event.cvDigest === null
      ? eraseAccount(db, event.uid)
      : eraseResume(db, event.uid, event.cvDigest, { hashed: true });
    changed = result || changed;
  }
  return changed;
}

// Also runs on startup, after replay and before the process starts accepting requests.
export function purgeExpiredPrivacy(db, policy, journal, now = Date.now()) {
  const classified = db.prepare("SELECT at FROM privacy_meta WHERE name='classified'").get()?.at || now;
  const oldest = now - policy.applicationDays * DAY;
  const applications = db.prepare(`SELECT id FROM applications
    WHERE CASE WHEN json_type(data,'$.sent') IN ('integer','real')
      THEN json_extract(data,'$.sent') ELSE ? END <= ?`).all(classified, oldest);
  for (const a of applications) eraseApplication(db, a.id);
  const accounts = db.prepare("SELECT p.uid FROM privacy_activity p JOIN accounts a ON a.id=p.uid WHERE a.employer=0 AND p.signed_in<=?")
    .all(now - policy.accountInactiveDays * DAY);
  for (const a of accounts) {
    journal.record(a.uid);
    eraseAccount(db, a.uid);
  }
  return applications.length + accounts.length;
}
