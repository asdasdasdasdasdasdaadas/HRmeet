import {
  randomBytes,
  createHmac,
  createCipheriv,
  createDecipheriv,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
export const schema = `
CREATE TABLE IF NOT EXISTS staff(login TEXT PRIMARY KEY,role TEXT,salt TEXT,pw BLOB,secret BLOB,step INTEGER DEFAULT 0,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,at INTEGER,login TEXT,action TEXT,target TEXT,note TEXT);
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'audit'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'audit'); END;`;
export function key(env) {
  if (/^[a-f0-9]{64}$/i.test(env.ADMIN_KEY || ""))
    return Buffer.from(env.ADMIN_KEY, "hex");
  if (env.HR_SANDBOX === "1" && !env.ADMIN_KEY && existsSync("var/admin.key"))
    return readFileSync("var/admin.key");
}
export const derive = (pw, salt) =>
  promisify(scrypt)(pw, salt, 32, {
    N: 65536,
    r: 8,
    p: 2,
    maxmem: 96 * 1024 * 1024,
  });
export function totp(secret, t) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(t));
  const h = createHmac("sha1", secret).update(b).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1000000).padStart(
    6,
    "0",
  );
}
export function enroll(login, role, password, k, secret = randomBytes(20)) {
  const salt = randomBytes(16).toString("hex"),
    iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", k, iv);
  c.setAAD(Buffer.from(login + "|" + role));
  const box = Buffer.concat([iv, c.update(secret), c.final(), c.getAuthTag()]);
  return derive(password, salt).then((pw) => [login, role, salt, pw, box]);
}
export function verify(s, k, code) {
  const box = s.secret,
    c = createDecipheriv("aes-256-gcm", k, box.slice(0, 12));
  c.setAAD(Buffer.from(s.login + "|" + s.role));
  c.setAuthTag(box.slice(-16));
  const raw = Buffer.concat([c.update(box.slice(12, -16)), c.final()]);
  const t = Math.floor(Date.now() / 30000);
  return [t, t - 1, t + 1].find(
    (i) =>
      i > s.step &&
      timingSafeEqual(Buffer.from(totp(raw, i)), Buffer.from(code)),
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.umask(0o077);
  const [cmd, login, role] = process.argv.slice(2),
    env = process.env,
    file = env.DB_FILE;
  if (
    !file ||
    !existsSync(file) ||
    !/^[a-z][a-z0-9._-]{2,39}$/.test(login || "") ||
    !["add", "disable"].includes(cmd)
  )
    throw Error(
      "DB_FILE=... node server/staff.mjs add LOGIN admin|moderator  или  disable LOGIN",
    );
  const db = new DatabaseSync(file);
  db.exec(schema);
  let data, secret, password;
  if (cmd === "add") {
    if (!process.stdout.isTTY || !["admin", "moderator"].includes(role))
      throw Error("Нужны личный терминал и роль admin или moderator");
    if (
      env.HR_SANDBOX === "1" &&
      !env.ADMIN_KEY &&
      !existsSync("var/admin.key")
    )
      writeFileSync("var/admin.key", randomBytes(32), {
        flag: "wx",
        mode: 0o600,
      });
    const k = key(env);
    if (k?.length !== 32) throw Error("Задайте ADMIN_KEY из 64 hex-символов");
    secret = randomBytes(20);
    password = randomBytes(24).toString("base64url");
    data = await enroll(login, role, password, k, secret);
  }
  db.exec("BEGIN IMMEDIATE");
  if (data)
    db.prepare(
      "INSERT INTO staff(login,role,salt,pw,secret) VALUES(?,?,?,?,?)",
    ).run(...data);
  else if (
    !db
      .prepare("UPDATE staff SET active=0 WHERE login=? AND active=1")
      .run(login).changes
  )
    throw Error("Нет активного сотрудника");
  db.prepare(
    "INSERT INTO audit(at,login,action,target,note) VALUES(?,?,?,?,?)",
  ).run(
    Date.now(),
    "CLI",
    cmd === "add" ? "Доступ выдан" : "Доступ отозван",
    login,
    data ? role : "",
  );
  db.exec("COMMIT");
  if (data) {
    const b = [...secret]
      .map((x) => x.toString(2).padStart(8, "0"))
      .join("")
      .match(/.{5}/g)
      .map((x) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[parseInt(x, 2)])
      .join("");
    console.log(
      "Сохраните пароль в менеджере паролей и отдельно добавьте ключ в приложение-аутентификатор.\nПароль",
      password,
      "\nКлюч TOTP (SHA1, 6 цифр, 30 секунд)",
      b,
    );
  } else console.log("Доступ отозван");
  db.close();
}
