import { edition } from "../legal.mjs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openEraseJournal } from "../server/erase-journal.mjs";
const dir = mkdtempSync(join(tmpdir(), "hrmeet-auth-"));
const journal = join(dir, "journal");
openEraseJournal(journal, { create: true });
const origin = "https://hrmeet.example";
const mock = `globalThis.fetch=async (url,opt)=>{
 if(url!=='https://sms.example/test'||opt.headers.Authorization!=='Bearer stub')throw Error('wrong SMS request')
 process.stdout.write(JSON.parse(opt.body).code+'\\n')
 return {ok:true}
}
await import('./server/main.mjs')`;
const child = spawn(process.execPath, ["--input-type=module", "-e", mock], {
  env: {
    ...process.env,
    NODE_ENV: "production",
    HR_PHONE_LOGIN: "1", HR_SANDBOX: "0",
    OTP_SECRET: randomBytes(32).toString("hex"),
    SITE_URL: origin,
    SMS_URL: "https://sms.example/test",
    SMS_TOKEN: "stub",
    DB_FILE: ":memory:",
    HR_ERASURE_JOURNAL_DIR: journal,
    PORT: "0",
    HOST: "127.0.0.1",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
const line = async () =>
  String(
    (
      await once(child.stdout, "data", { signal: AbortSignal.timeout(6000) })
    )[0],
  ).trim();
try {
  const base = "http://127.0.0.1:" + (await line()).split(" ")[1] + "/api/";
  const post = async (path, data, status = 200) => {
    const res = await fetch(base + path, {
      method: "POST",
      headers: { origin, "Content-Type": "application/json", "X-HRmeet": "1" },
      body: JSON.stringify(data),
    });
    assert.equal(res.status, status);
    return res;
  };
  const phone = "79990000001";
  const request = async () => {
    const code = line();
    const { id, code: leak } = await (
      await post("code", { phone, employer: false })
    ).json();
    assert.equal(leak, undefined);
    return { id, pin: await code };
  };
  const first = await request();
  for (let i = 0; i < 5; i++)
    await post("verify", { id: first.id, pin: "000000" }, 401);
  await post("verify", first, 401);
  const next = await request();
  assert.equal((await (await post("verify", next)).json()).register, true);
  const reg = await post("verify", { ...next, name: "Тест" });
  const session = reg.headers.get("set-cookie");
  assert.match(session, /HttpOnly; SameSite=Lax; Max-Age=604800; Secure/);
  await post("verify", next, 401);
  const login = await post("verify", await request());
  const state = async (cookie) =>
    await (
      await fetch(base + "state", { headers: { cookie: cookie.split(";")[0] } })
    ).json();
  assert.equal(
    (await state(session)).uid,
    (await state(login.headers.get("set-cookie"))).uid,
  );
  const creds = { email: "Example@example.org", password: randomBytes(18).toString("hex"), employer: false };
  const profile = { ...creds, name: "Тест", offer: edition, consent: edition };
  await post("register", { ...profile, consent: undefined }, 400);
  await post("register", { ...profile, offer: "old" }, 400);
  await post("register", { ...profile, password: "short" }, 400);
  await post("register", { ...profile, email: "example" }, 400);
  const register = await post("register", profile);
  const candidate = await state(register.headers.get("set-cookie"));
  assert.equal(candidate.db.profile.contact, "example@example.org");
  assert.equal(candidate.db.profile.phone, "");
  assert(!JSON.stringify(candidate).includes("scrypt-v1"));
  await post("register", profile, 409);
  await post("login", { ...creds, password: "incorrect" }, 401);
  await post("login", { ...creds, employer: true }, 401);
  const signedIn = await post("login", { ...creds, email: " example@example.org " });
  assert.equal((await state(signedIn.headers.get("set-cookie"))).uid, candidate.uid);
  const company = await post("register", { ...profile, employer: true, organization: "Тест" });
  const employer = await state(company.headers.get("set-cookie"));
  assert.notEqual(employer.uid, candidate.uid);
  assert.equal(employer.db.profile.organization, "Тест");
  console.log("Email registration, validation, sign-in and separate roles OK");
  console.log(
    "Mock SMS, attempt limits, one-time code, secure session and sign-in on another device OK",
  );
} finally {
  child.kill();
  if (child.exitCode === null && child.signalCode === null) await once(child, "exit");
  rmSync(dir, { recursive: true, force: true });
}
