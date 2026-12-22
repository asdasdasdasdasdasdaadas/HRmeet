import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, appendFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openEraseJournal, digestResumeKey } from "../server/erase-journal.mjs";
import { makeOfflineBackup, buildRestoreCandidate } from "../server/offline-restore.mjs";

const root = await mkdtemp(join(tmpdir(), "hrmeet-offline-proof-"));
const path = (...x) => join(root, ...x);
const user = randomUUID(), erased = randomUUID(), cvKey = "fixture-resume-id";
try {
  const journal = openEraseJournal(path("ledger"), { create: true });
  const db = new DatabaseSync(path("synthetic.sqlite"));
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE profiles(uid TEXT PRIMARY KEY,resume TEXT); CREATE TABLE threads(uid TEXT,resume TEXT)");
  for (const id of [user, erased]) {
    db.prepare("INSERT INTO profiles VALUES(?,?)").run(id, cvKey);
    db.prepare("INSERT INTO threads VALUES(?,?)").run(id, cvKey);
  }
  await makeOfflineBackup(path("synthetic.sqlite"), path("ledger"), path("old"));
  const future = Date.now() + 31 * 86400000;
  await assert.rejects(buildRestoreCandidate(path("old"), path("ledger"), path("expired"), () => {}, { now: future }), /outside configured policy/);
  const old = await readFile(path("old", "snapshot.sqlite"));
  journal.record(user, cvKey);
  journal.record(user, cvKey);
  journal.record(erased);
  const reopened = openEraseJournal(path("ledger"));
  assert.equal(reopened.list().length, 2);
  assert(!JSON.stringify(reopened.list()).includes(cvKey));
  assert(!(await readdir(path("ledger"))).some((n) => n.includes(cvKey)));
  const replay = (destination, { uid, cvDigest }) => {
    if (cvDigest) {
      if (cvDigest !== digestResumeKey(uid, cvKey)) return;
      destination.prepare("UPDATE profiles SET resume=NULL WHERE uid=?").run(uid);
      destination.prepare("UPDATE threads SET resume=NULL WHERE uid=?").run(uid);
    } else {
      destination.prepare("DELETE FROM profiles WHERE uid=?").run(uid);
      destination.prepare("DELETE FROM threads WHERE uid=?").run(uid);
    }
  };
  const make = (ledger, dest, apply = replay) => buildRestoreCandidate(path("old"), path(ledger), path(dest), apply);
  assert.equal((await make("ledger", "clean")).replayed, 2);
  const clean = new DatabaseSync(path("clean", "candidate.sqlite"), { readOnly: true });
  for (const table of ["profiles", "threads"]) {
    assert.equal(clean.prepare("SELECT count(*) n FROM " + table).get().n, 1);
    assert.equal(clean.prepare("SELECT resume FROM " + table + " WHERE uid=?").get(user).resume, null);
  }
  clean.close();
  assert.equal(db.prepare("SELECT count(*) n FROM profiles").get().n, 2);
  db.close();
  assert(old.equals(await readFile(path("old", "snapshot.sqlite"))));
  await assert.rejects(make("ledger", "clean"), { code: "EEXIST" });
  await assert.rejects(make("missing", "no-ledger"));
  openEraseJournal(path("other-ledger"), { create: true });
  await assert.rejects(make("other-ledger", "different"), /mismatched backup journal/);
  const added = randomUUID();
  await assert.rejects(make("ledger", "changed", (d, e) => { replay(d, e); journal.record(added); }), /changed during replay/);
  await assert.rejects(readFile(path("changed", "OFFLINE-CANDIDATE.json")), { code: "ENOENT" });
  await appendFile(path("old", "snapshot.sqlite"), "corrupt");
  await assert.rejects(make("ledger", "damaged"), /checksum mismatch/);
  await assert.rejects(readFile(path("damaged", "OFFLINE-CANDIDATE.json")), { code: "ENOENT" });
  console.log("Offline: WAL backup, account/CV replay, untouched source, missing/foreign journal, concurrent journal change, existing target and corruption OK");
} finally { await rm(root, { force: true, recursive: true }); }
