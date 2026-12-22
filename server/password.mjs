import { edition } from "../legal.mjs";
import { randomUUID, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const options = { N: 65536, r: 8, p: 2, maxmem: 96 * 1024 * 1024 };
let pending = 0;

export async function passwordAuth(
  path,
  b,
  ip,
  { get, run, check, str, limit, hash },
) {
  const register = path === "register";
  if (register) {
    check(
      b.offer === edition,
      400,
      "Примите актуальную оферту. При необходимости обновите страницу.",
    );
    check(
      b.consent === edition,
      400,
      "Подтвердите согласие на обработку данных в актуальной редакции.",
    );
  }
  const email = accountEmail(b, { check, str }, !register);
  validatePassword(b.password, check);
  const identity = (b.employer ? "company:" : "") + "email:" + email;
  limit("ip:" + ip, 100, 600000);
  limit("email:" + hash(identity), 12, 600000);
  const profile = register
    ? { name: str(b.name, 48), phone: "", contact: email }
    : null;
  if (register && b.employer) profile.organization = str(b.organization, 90);
  const user = get(
    "SELECT id,password_hash FROM accounts WHERE identity=?",
    identity,
  );
  const [, salt, digest] = user?.password_hash?.split("$") || [];
  const seed = salt || randomBytes(16).toString("hex");
  const key = await passwordKey(b.password, seed, check);
  if (register) {
    const id = randomUUID();
    const result = run(
      "INSERT INTO accounts(id,identity,employer,data,password_hash,legal_receipt) VALUES(?,?,?,?,?,?) ON CONFLICT(identity) DO NOTHING",
      id,
      identity,
      +b.employer,
      JSON.stringify({ profile, cvs: [], saved: [], hidden: [], read: true }),
      "scrypt-v1$" + seed + "$" + key.toString("hex"),
      JSON.stringify({
        offer: b.offer,
        consent: b.consent,
        acceptedAt: Date.now(),
      }),
    );
    check(
      result.changes,
      409,
      "Аккаунт с этой почтой уже есть. Войдите с паролем.",
    );
    return id;
  }
  check(
    digest &&
      timingSafeEqual(key, Buffer.from(digest, "hex")) &&
      get(
        "SELECT id FROM accounts WHERE id=? AND password_hash=?",
        user.id,
        user.password_hash,
      ),
    401,
    "Неверная почта или пароль. Проверьте также тип аккаунта.",
  );
  return user.id;
}

export function accountEmail(b, { check, str }, existingLogin = false) {
  check(typeof b.employer === "boolean");
  const email = str(b.email, 254).toLowerCase();
  // Preserve access for legacy logins. Registration and mail delivery also require a single mailbox.
  if (existingLogin && /^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/.test(email)) return email;
  check(
    /^[^\s@:,;<>\x00-\x1f"()\\]+@[^\s@:,;<>\x00-\x1f"()\\]+\.[^\s@:,;<>\x00-\x1f"()\\]+$/.test(
      email,
    ),
    400,
    "Проверьте адрес электронной почты",
  );
  return email;
}
export function validatePassword(password, check) {
  check(
    typeof password === "string" &&
      password.length >= 8 &&
      password.length <= 128 &&
      password.trim(),
    400,
    "Введите пароль от 8 до 128 символов",
  );
}
export async function passwordKey(password, seed, check) {
  check(pending < 4, 503, "Сервер занят. Попробуйте ещё раз.");
  pending++;
  let key;
  try {
    key = await derive(password, seed, 32, options);
  } finally {
    pending--;
  }
  return key;
}
