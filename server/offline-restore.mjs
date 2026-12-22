import { createHash } from "node:crypto";
import { chmod, copyFile, mkdir, open, readFile, lstat } from "node:fs/promises";
import { constants, createReadStream } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { openEraseJournal } from "./erase-journal.mjs";

function requireOk(ok, message) {
  if (!ok) throw Error(message);
}
function abs(p) {
  requireOk(typeof p === "string" && isAbsolute(p), "Paths must be absolute");
  return resolve(p);
}
function separate(a, b) {
  const within = (x, y) => {
    const rel = relative(x, y);
    return rel === "" || (!isAbsolute(rel) && rel !== ".." && !rel.startsWith("../"));
  };
  requireOk(!within(a, b) && !within(b, a), "Journal, backup and database locations must be separate");
}
async function hash(path) {
  const h = createHash("sha256");
  for await (const chunk of createReadStream(path)) h.update(chunk);
  return h.digest("hex");
}
async function json(path, value) {
  const f = await open(path, "wx", 0o600);
  try { await f.writeFile(JSON.stringify(value) + "\n"); await f.sync(); }
  finally { await f.close(); }
}
async function syncFile(file, flags = "r+") {
  const f = await open(file, flags);
  try { await f.sync(); } finally { await f.close(); }
}
async function isFile(path) {
  requireOk((await lstat(path)).isFile(), "Missing or nonregular SQLite/manifest file");
}
function checkDb(db) {
  requireOk(db.prepare("PRAGMA integrity_check").all().every((r) => r.integrity_check === "ok"), "SQLite integrity check failed");
  requireOk(db.prepare("PRAGMA foreign_key_check").all().length === 0, "SQLite references check failed");
}

export async function makeOfflineBackup(sourceArg, journalArg, destArg) {
  const source = abs(sourceArg), out = abs(destArg);
  const journal = openEraseJournal(abs(journalArg));
  separate(journal.directory, out);
  separate(journal.directory, source);
  separate(source, out);
  await isFile(source);
  await mkdir(out, { mode: 0o700 }); // no existing destination, ever
  await syncFile(dirname(out), "r");
  const path = join(out, "snapshot.sqlite");
  const handle = new DatabaseSync(source, { readOnly: true });
  try { await backup(handle, path); } finally { handle.close(); }
  await chmod(path, 0o600);
  const check = new DatabaseSync(path, { readOnly: true });
  try { checkDb(check); } finally { check.close(); }
  await syncFile(path);
  const manifest = { format: 1, journal: journal.id, createdAt: Date.now(), sha256: await hash(path) };
  await json(join(out, "manifest.json"), manifest);
  await syncFile(out, "r");
  return manifest;
}

export async function buildRestoreCandidate(backupArg, journalArg, destArg, replay,
  { maxAgeDays = 30, now = Date.now() } = {}) {
  const backupDir = abs(backupArg), out = abs(destArg);
  const journal = openEraseJournal(abs(journalArg));
  separate(journal.directory, out);
  separate(journal.directory, backupDir);
  separate(backupDir, out);
  const meta = join(backupDir, "manifest.json"), original = join(backupDir, "snapshot.sqlite");
  await isFile(meta);
  await isFile(original);
  const manifest = JSON.parse(await readFile(meta, "utf8"));
  requireOk(manifest.format === 1 && manifest.journal === journal.id &&
    /^[a-f0-9]{64}$/.test(manifest.sha256), "Unknown or mismatched backup journal/manifest");
  requireOk(Number.isInteger(maxAgeDays) && maxAgeDays >= 1 && maxAgeDays <= 90 &&
    Number.isSafeInteger(manifest.createdAt) && manifest.createdAt <= now + 60000 &&
    now - manifest.createdAt <= maxAgeDays * 86400000, "Backup age outside configured policy");
  const initialJournal = journal.list();
  await mkdir(out, { mode: 0o700 }); // exclusive; partial candidates never get marker
  await syncFile(dirname(out), "r");
  const candidate = join(out, "candidate.sqlite");
  await copyFile(original, candidate, constants.COPYFILE_EXCL);
  await chmod(candidate, 0o600);
  requireOk(await hash(candidate) === manifest.sha256, "Backup checksum mismatch");
  const db = new DatabaseSync(candidate);
  try {
    db.exec("PRAGMA journal_mode=DELETE; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; BEGIN IMMEDIATE");
    try {
      for (const entry of initialJournal) replay(db, entry);
      checkDb(db);
      db.exec("COMMIT");
    } catch (e) { db.exec("ROLLBACK"); throw e; }
    db.exec("VACUUM"); // fresh offline file should not retain erased rows in free pages
  } finally { db.close(); }
  requireOk(JSON.stringify(initialJournal) === JSON.stringify(journal.list()), "Erasure journal changed during replay; repeat to a fresh destination");
  await syncFile(candidate);
  await json(join(out, "OFFLINE-CANDIDATE.json"), {
    format: 1, journal: journal.id, sha256: await hash(candidate), replayed: initialJournal.length,
  });
  await syncFile(out, "r");
  return { replayed: initialJournal.length };
}
