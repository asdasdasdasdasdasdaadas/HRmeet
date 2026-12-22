import { chromium } from "playwright-core";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { mkdtemp, rm, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { DatabaseSync } from "node:sqlite";
import { edition } from "../legal.mjs";
const dir = await mkdtemp(join(tmpdir(), "hrmeet-recovery-"));
const inbox = join(dir, "inbox"),
  file = join(dir, "test.db");
const child = spawn(process.execPath, ["server/main.mjs"], {
  env: { HR_SANDBOX: "1", HR_TEST_MAIL_DIR: inbox, DB_FILE: file, PORT: "0" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser, db;
try {
  const [ready] = await once(child.stdout, "data", {
    signal: AbortSignal.timeout(6000),
  });
  const base = "http://127.0.0.1:" + String(ready).split(" ")[1];
  db = new DatabaseSync(file);
  const post = async (path, body, status = 200) => {
    const res = await fetch(base + "/api/" + path, {
      method: "POST",
      headers: { "X-HRmeet": "1", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, status, path);
    return res;
  };
  const email = "tester@example.org",
    password = randomUUID();
  const sessions = [];
  for (const employer of [false, true]) {
    const r = await post("register", {
      employer,
      email,
      password,
      offer: edition,
      consent: edition,
      name: "Тест",
      organization: "Пример",
    });
    sessions.push(r.headers.get("set-cookie").split(";")[0]);
  }
  const state = async (index) =>
    (
      await (
        await fetch(base + "/api/state", {
          headers: { cookie: sessions[index] },
        })
      ).json()
    ).uid;
  const unknown = await (
    await post("forgot-password", {
      email: "missing@example.org",
      employer: false,
    })
  ).json();
  assert.deepEqual(unknown, { preview: true });
  const seen = new Set();
  async function letter() {
    for (let i = 0; i < 60; i++) {
      const name = (await readdir(inbox)).find((n) => !seen.has(n));
      if (name) {
        const text = await readFile(join(inbox, name), "utf8");
        if (text.includes("/reset/")) {
          seen.add(name);
          assert(text.startsWith(email + "\n"));
          return text.split("\n").find((s) => s.startsWith(base + "/reset/"));
        }
      }
      await sleep(30);
    }
    throw Error("No reset letter");
  }
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  for (const employer of [false, true]) {
    const p = await browser.newPage({
      viewport: { width: employer ? 1200 : 320, height: 760 },
      colorScheme: employer ? "light" : "dark",
    });
    p.setDefaultTimeout(4500);
    const btn = (name) => p.getByRole("button", { name, exact: true });
    const creds = { employer, email };
    const a = await post("forgot-password", creds);
    assert.deepEqual(await a.json(), unknown);
    const old = (await letter()).split("/").at(-1);
    await p.goto(base + "/#/login" + (employer ? "/employer" : ""));
    await p.locator("[name=email]").fill(email);
    await btn("Забыли пароль?").click();
    assert.equal(await p.locator("[name=email]").inputValue(), email);
    await btn("Получить ссылку").click();
    await p.getByText("Тестовая почта", { exact: true }).waitFor();
    const url = await letter(),
      token = url.split("/").at(-1),
      replacement = randomUUID();
    const attempt = { token, password: replacement, employer };
    await post("reset-password", { ...attempt, token: old }, 400);
    await post("reset-password", { ...attempt, employer: !employer }, 400);
    await p.goto(url);
    await p.locator("[name=password]").fill(replacement);
    assert.equal(new URL(p.url()).hash, "");
    await p.locator("[name=repeat]").fill("incorrect");
    await btn("Сохранить пароль").click();
    await p.getByText("Пароли не совпадают.").waitFor();
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.locator("[name=repeat]").fill(replacement);
    await btn("Сохранить пароль").click();
    await p.getByText("Пароль изменён", { exact: true }).waitFor();
    assert(!(await state(+employer)));
    if (!employer) assert(await state(1));
    await post("reset-password", attempt, 400);
    await post("login", { ...creds, password }, 401);
    await p.getByRole("link", { name: "Войти", exact: true }).click();
    await p.locator("[name=email]").fill(email);
    await p.locator("[name=password]").fill(replacement);
    await btn("Войти").click();
    await p.locator(".emailAuth").waitFor({ state: "detached" });
    assert.equal(
      (
        await (await p.request.get(base + "/api/state")).json()
      ).account.startsWith("company:"),
      employer,
    );
    await post("forgot-password", creds);
    const last = (await letter()).split("/").at(-1);
    db.exec("UPDATE password_resets SET expires=0");
    await post("reset-password", { ...attempt, token: last }, 400);
    await post("forgot-password", creds, 429);
    await p.close();
    console.log(employer ? "Employer recovery OK" : "Candidate recovery OK");
  }
} finally {
  await browser?.close();
  db?.close();
  child.kill();
  if (child.exitCode === null && child.signalCode === null)
    await once(child, "exit");
  await rm(dir, { recursive: true, force: true });
}
