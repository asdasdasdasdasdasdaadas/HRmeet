import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const folder = await mkdtemp(join(tmpdir(), "hrmeet-privacy-ui-"));
const server = spawn(process.execPath, ["server/main.mjs"], {
  env: { HR_PHONE_LOGIN: "1", HR_SANDBOX: "1", NODE_ENV: "test", HOST: "127.0.0.1", PORT: "0", DB_FILE: join(folder, "privacy.sqlite") },
  stdio: ["ignore", "pipe", "inherit"],
});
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
  let erase = false;
  await page.context().route("**/api/privacy", async (r) => {
    if (r.request().method() === "GET") {
      if (!mock) return r.continue();
      return r.fulfill({ json: { accountInactiveDays: 366, applicationDays: 181, backupDays: 31, enforced: true } });
    }
    const body = r.request().postDataJSON();
    assert.equal(body.action, "erase-account");
    assert.equal(body.confirm, true);
    sent++;
    if (!erase) return r.fulfill({ status: 503, json: { error: "Учебная ошибка" } });
    if (!mock) return r.continue();
    await page.request.post(base + "api/logout", { headers: { "X-HRmeet": "1" }, data: {} });
    return r.fulfill({ json: { erased: true } });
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
  await remove.click();
  const confirm = page.getByRole("alertdialog", { name: "Удалить аккаунт соискателя?" });
  assert.equal(await confirm.getByRole("button", { name: "Отмена" }).evaluate((el) => el === document.activeElement), true);
  if (screenshots) await page.screenshot({path:join(screenshots,"privacy-account-confirm-mobile.png")});
  await page.keyboard.press("Escape");
  assert.equal(sent, 0);
  await remove.click();
  await confirm.getByRole("button", { name: "Удалить аккаунт" }).click();
  await page.getByRole("alert").filter({hasText:"Сервер не подтвердил операцию."}).first().waitFor();
  assert.equal(sent, 1);
  assert.equal(await remove.isEnabled(), true);
  erase = true;
  await remove.click();
  await confirm.getByRole("button", { name: "Удалить аккаунт" }).click();
  await page.getByRole("status").filter({hasText:"Аккаунт удалён. Вы вышли из HRmeet."}).waitFor();
  assert.equal(sent, 2);
  assert.equal((await (await page.request.get(base + "api/state")).json()).account, undefined);
  assert.deepEqual(faults, []);
  console.log("Privacy UI: login link, mobile policy, configured retention, safe cancel, failure and confirmed signed-out state passed", mock ? "(mock server interface)" : "(actual server)");
} finally {
  await browser.close();
  if (server.exitCode === null && server.signalCode === null) {
    const exited = once(server, "exit"); server.kill(); await exited;
  }
  await rm(folder, { recursive: true, force: true });
}
