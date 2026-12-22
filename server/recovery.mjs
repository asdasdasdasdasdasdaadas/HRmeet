import nodemailer from "nodemailer";
import { mkdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { accountEmail, validatePassword, passwordKey } from "./password.mjs";

function delivery(env, sandbox) {
  if (sandbox && env.HR_TEST_MAIL_DIR) {
    const dir = env.HR_TEST_MAIL_DIR;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    return async ({ to, subject, text }, id) =>
      writeFile(
        join(dir, id + ".txt"),
        [to.address, subject, "", text].join("\n"),
        { mode: 0o600, flag: "wx" },
      );
  }
  const {
    SMTP_HOST: host,
    SMTP_USER: user,
    SMTP_PASS: pass,
    SMTP_FROM: from,
  } = env;
  if (!(host && user && pass && from && env.SITE_URL)) return null;
  const port = Number(env.SMTP_PORT || 465);
  const mail = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user, pass },
    tls: { minVersion: "TLSv1.2" },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return (message) =>
    mail.sendMail({ ...message, from: { name: "HRmeet", address: from } });
}

export function createRecovery({
  env,
  sandbox,
  db,
  check,
  str,
  hash,
  token,
  limit,
  transaction,
  get,
  run,
}) {
  const send = delivery(env, sandbox);
  db.exec(`CREATE TABLE IF NOT EXISTS password_resets(
    uid TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    digest TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL)`);
  const lifetime = 15 * 60000;
  const invalid = "Ссылка недействительна или устарела. Запросите новую.";
  return async function recover(path, b, req) {
    const ip = req.socket.remoteAddress;
    check(typeof b.employer === "boolean");
    if (path === "forgot-password") {
      limit("forgot-ip:" + ip, 30, lifetime);
      const email = accountEmail(b, { check, str });
      const identity = (b.employer ? "company:" : "") + "email:" + email;
      limit("forgot:" + hash(identity), 3, lifetime);
      check(send, 503, "Отправка писем пока не настроена.");
      const origin =
        sandbox && env.HR_TEST_MAIL_DIR
          ? "http://127.0.0.1:" + req.socket.localPort
          : new URL(env.SITE_URL).origin;
      // Return the same response before account lookup and SMTP delivery.
      setImmediate(async () => {
        try {
          const user = get(
            "SELECT id FROM accounts WHERE identity=? AND password_hash IS NOT NULL",
            identity,
          );
          if (!user) return;
          const raw = token(),
            digest = hash(raw);
          run(
            "INSERT INTO password_resets(uid,digest,expires) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET digest=excluded.digest, expires=excluded.expires",
            user.id,
            digest,
            Date.now() + lifetime,
          );
          const role = b.employer ? "работодателя" : "соискателя";
          const url =
            origin +
            "/reset/#" +
            (b.employer ? "employer" : "candidate") +
            "/" +
            raw;
          try {
            await send(
              {
                to: { address: email },
                subject: "HRmeet — восстановление пароля " + role,
                text: [
                  "Вы запросили новый пароль для кабинета " +
                    role +
                    " в HRmeet.",
                  "Перейдите по ссылке в течение 15 минут. Она действует один раз.",
                  url,
                  "Не пересылайте это письмо. Если вы не запрашивали смену пароля, проигнорируйте его.",
                ].join("\n\n"),
              },
              token(),
            );
          } catch (error) {
            run("DELETE FROM password_resets WHERE digest=?", digest);
            throw error;
          }
        } catch {
          console.error('{"event":"password_mail_failed"}');
        }
      });
      return { preview: !!(sandbox && env.HR_TEST_MAIL_DIR) };
    }
    limit("reset-ip:" + ip, 40, lifetime);
    check(
      typeof b.token === "string" && /^[a-f0-9]{64}$/.test(b.token),
      400,
      invalid,
    );
    const digest = hash(b.token);
    const current = () =>
      get(
        "SELECT r.uid FROM password_resets r JOIN accounts a ON a.id=r.uid WHERE r.digest=? AND r.expires>? AND a.employer=?",
        digest,
        Date.now(),
        +b.employer,
      );
    check(current(), 400, invalid);
    validatePassword(b.password, check);
    const salt = token().slice(0, 32);
    const key = await passwordKey(b.password, salt, check);
    transaction(() => {
      const user = current();
      check(user, 400, invalid);
      run(
        "UPDATE accounts SET password_hash=? WHERE id=?",
        "scrypt-v1$" + salt + "$" + key.toString("hex"),
        user.uid,
      );
      run("DELETE FROM password_resets WHERE uid=?", user.uid);
      run("DELETE FROM sessions WHERE uid=?", user.uid);
    });
    return {};
  };
}
