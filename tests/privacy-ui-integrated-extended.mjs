import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const folder = await mkdtemp(join(tmpdir(), "hrmeet-privacy-ui-"));
const startup = `
const clock = Date.now.bind(Date);
let offset = 0;
Date.now = () => clock() + offset;
process.on("message", value => { offset = value; process.send("clock applied"); });
await import("./server/main.mjs");
`;
const server = spawn(process.execPath, ["--input-type=module", "-e", startup], {
  env: { HR_PHONE_LOGIN: "1", HR_SANDBOX: "1", NODE_ENV: "test", HOST: "127.0.0.1", PORT: "0", DB_FILE: join(folder, "privacy.sqlite") },
  stdio: ["ignore", "pipe", "inherit", "ipc"],
});
async function setClock(offset) {
  const acknowledgement = once(server, "message", { signal: AbortSignal.timeout(3000) });
  server.send(offset);
  assert.equal((await acknowledgement)[0], "clock applied");
}
const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(6000) });
const base = "http://127.0.0.1:" + String(line).split(" ")[1] + "/";
const mock = process.env.HR_PRIVACY_UI_MOCK_SERVER === "1";
const screenshots = process.env.HR_QA_SCREENSHOTS && resolve(process.env.HR_QA_SCREENSHOTS);
if (screenshots) await mkdir(screenshots, { recursive: true });
const faults = [];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 }, reducedMotion: "reduce" });
  page.on("pageerror", (e) => faults.push(e.message));
  let sent = 0;
  const results = [];
  await page.context().route("**/api/privacy", async (r) => {
    if (r.request().method() === "GET") return r.continue();
    const body = r.request().postDataJSON();
    assert.equal(body.action, "erase-account");
    assert.equal(body.confirm, true);
    sent++;
    const response = await r.fetch();
    results.push(response.status());
    return r.fulfill({ response });
  });

  await page.goto(base + "#/login");
  const [policy] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByRole("link", { name: /Правила обработки данных/ }).click(),
  ]);
  await policy.getByRole("heading", { name: "Правила обработки данных" }).waitFor();
  await policy.getByText(new RegExp(mock ? "^366 дн." : "^365 дн.")).waitFor();
  assert.equal(await policy.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  if (screenshots) await policy.screenshot({path:join(screenshots,"privacy-policy-mobile.png"), fullPage:true});
  await policy.close();

  await page.getByRole("button", { name: "Войти по телефону", exact: true }).click();
  await page.getByRole("textbox", { name: "Номер телефона", exact: true }).fill("0000000007");
  await page.getByRole("button", { name: "Получить код" }).click();
  await page.locator("[name=pin]").waitFor();
  await page.fill("[name=pin]", (await page.locator(".auth small").innerText()).match(/Демокод (\d+)/)[1]);
  await page.getByRole("button", { name: "Продолжить" }).click();
  await page.fill("[name=fullname]", "Соискатель Проверочный");
  await page.getByRole("button", { name: "Создать профиль" }).click();
  await page.waitForFunction(async () => !!(await (await fetch("/api/state")).json()).account);
  await page.goto(base + "#/resumes");
  const remove = page.getByRole("button", { name: "Удалить аккаунт", exact: true });
  const { uid, account } = await (await page.request.get(base + "api/state")).json();
  const owned = [
    "resume-draft:" + account + ":default",
    "hrmeet-application-draft:" + uid + ":908",
    "hrmeet-recovery:1888888888888:resume-draft:" + account + ":old",
    "hrmeet-recovery:1888888888888:hrmeet-application-draft:" + uid + ":909",
  ];
  const foreign = [
    "resume-draft:70000000099:default",
    "hrmeet-application-draft:unrelated-account:908",
    "hrmeet-recovery:1888888888888:resume-draft:70000000099:old",
  ];
  await page.evaluate(keys => keys.forEach(k => sessionStorage.setItem(k, "synthetic-only")), [...owned, ...foreign]);
  await remove.click();
  const confirm = page.getByRole("alertdialog", { name: "Удалить аккаунт соискателя?" });
  assert.equal(await confirm.getByRole("button", { name: "Отмена" }).evaluate((el) => el === document.activeElement), true);
  if (screenshots) await page.screenshot({path:join(screenshots,"privacy-account-confirm-mobile.png")});
  await page.keyboard.press("Escape");
  assert.equal(sent, 0);
  await setClock(16 * 60000);
  await remove.click();
  await confirm.getByRole("button", { name: "Удалить аккаунт" }).click();
  await page.getByRole("alert").filter({hasText:"Для удаления аккаунта выйдите, войдите снова и повторите действие в течение 15 минут."}).waitFor();
  assert.equal(sent, 1);
  assert.deepEqual(results, [409]);
  assert.equal(await remove.isEnabled(), true);
  assert.equal((await (await page.request.get(base + "api/state")).json()).account, account);
  assert.equal(await page.evaluate(keys => keys.every(k => sessionStorage.getItem(k)), owned), true);
  if (screenshots) await page.screenshot({path:join(screenshots,"privacy-account-relogin-mobile.png")});
  await page.goto(base + "#/login");
  await page.getByRole("button", { name: "Войти по телефону", exact: true }).click();
  await page.getByRole("textbox", { name: "Номер телефона", exact: true }).fill("0000000007");
  await page.getByRole("button", { name: "Получить код" }).click();
  await page.locator("[name=pin]").waitFor();
  await page.fill("[name=pin]", (await page.locator(".auth small").innerText()).match(/Демокод (\d+)/)[1]);
  await page.getByRole("button", { name: "Продолжить" }).click();
  await page.waitForURL(/#\/vacancies|#\/resumes|\/$/);
  await page.goto(base + "#/resumes");
  assert.equal((await (await page.request.get(base + "api/state")).json()).account, account);
  assert.equal(await page.evaluate(keys => keys.every(k => sessionStorage.getItem(k)), owned), true);
  await remove.click();
  await confirm.getByRole("button", { name: "Удалить аккаунт" }).click();
  await page.getByRole("status").filter({hasText:"Аккаунт удалён. Вы вышли из HRmeet."}).waitFor();
  assert.equal(sent, 2);
  assert.deepEqual(results, [409, 200]);
  assert.equal((await (await page.request.get(base + "api/state")).json()).account, undefined);
  assert.equal(await page.evaluate(keys => keys.every(k => sessionStorage.getItem(k) === null), owned), true);
  assert.equal(await page.evaluate(keys => keys.every(k => sessionStorage.getItem(k) === "synthetic-only"), foreign), true);
  if (screenshots) await page.screenshot({path:join(screenshots,"privacy-account-erased-mobile.png")});
  assert.deepEqual(faults, []);
  console.log("Integrated privacy UI: configured rules, cancel, actual 409 fresh-auth error, successful 200 erasure and only this account’s drafts removed.");
} finally {
  await browser.close();
  if (server.exitCode === null && server.signalCode === null) {
    const exited = once(server, "exit"); server.kill(); await exited;
  }
  await rm(folder, { recursive: true, force: true });
}
