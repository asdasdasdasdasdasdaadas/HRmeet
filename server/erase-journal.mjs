import {
  closeSync, existsSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync,
  readFileSync, readdirSync, unlinkSync, writeFileSync, constants,
} from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { dirname, isAbsolute, join, resolve } from "node:path";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const entry = /^erased-([a-f0-9-]{36})(?:-([a-f0-9]{64}))?$/;
const identity = ".journal-id";
const modes = constants.O_RDONLY | constants.O_NOFOLLOW;
function check(ok, message) {
  if (!ok) throw Error(message);
}
function syncDir(dir) {
  const fd = openSync(dir, modes | constants.O_DIRECTORY);
  try { fsyncSync(fd); } finally { closeSync(fd); }
}
function store(dir, name, data) {
  const tmp = join(dir, ".pending-" + randomUUID());
  const fd = openSync(tmp, "wx", 0o600);
  try {
    try { writeFileSync(fd, data); fsyncSync(fd); }
    finally { closeSync(fd); }
    try { linkSync(tmp, join(dir, name)); }
    catch (e) { if (e.code !== "EEXIST") throw e; }
    syncDir(dir);
  } finally { unlinkSync(tmp); }
}
function readPrivate(dir, name) {
  const stat = lstatSync(join(dir, name));
  check(stat.isFile() && !(stat.mode & 0o077), "Erasure journal file must be private");
  const fd = openSync(join(dir, name), modes);
  try { return readFileSync(fd, "utf8"); }
  finally { closeSync(fd); }
}

export function digestResumeKey(uid, cvKey) {
  check(uuid.test(uid) && typeof cvKey === "string" && cvKey.length > 0 && cvKey.length <= 120, "Invalid resume identity");
  return createHash("sha256").update(JSON.stringify([uid, cvKey])).digest("hex");
}

export function openEraseJournal(absoluteDir, { create = false } = {}) {
  check(isAbsolute(absoluteDir || ""), "Erasure journal requires an absolute directory");
  const dir = resolve(absoluteDir);
  if (create && !existsSync(dir)) {
    mkdirSync(dir, { mode: 0o700 });
    syncDir(dirname(dir));
    store(dir, identity, randomUUID() + "\n");
  }
  const stat = lstatSync(dir);
  check(stat.isDirectory() && !(stat.mode & 0o077), "Erasure journal directory must be private");
  const id = readPrivate(dir, identity).trim();
  check(uuid.test(id), "Invalid erasure journal identity");
  function list() {
    check(readPrivate(dir, identity).trim() === id, "Erasure journal identity changed");
    const result = [];
    for (const name of readdirSync(dir).sort()) {
      if (name === identity || /^\.pending-[a-f0-9-]{36}$/.test(name)) continue;
      const parsed = entry.exec(name);
      check(parsed && uuid.test(parsed[1]) && readPrivate(dir, name) === name + "\n", "Invalid erasure journal entry");
      result.push({ uid: parsed[1], cvDigest: parsed[2] || null });
    }
    return result;
  }
  list();
  return {
    id,
    directory: dir,
    checkIdentity() {
      check(readPrivate(dir, identity).trim() === id, "Erasure journal identity changed");
    },
    list,
    record(uid, cvKey = null) {
      check(typeof uid === "string" && uuid.test(uid), "Account ID must be a UUID");
      check(readPrivate(dir, identity).trim() === id, "Erasure journal identity changed");
      const name = "erased-" + uid + (cvKey === null ? "" : "-" + digestResumeKey(uid, cvKey));
      store(dir, name, name + "\n");
      check(readPrivate(dir, name) === name + "\n", "Invalid erasure journal entry");
    },
  };
}
