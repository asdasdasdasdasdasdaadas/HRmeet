import { chromium } from "playwright-core";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const folder = await mkdtemp(join(tmpdir(), "hrmeet-email-"));
const server = spawn(process.execPath, ["server/main.mjs"], {
  env: { HR_SANDBOX: "1", HOST: "127.0.0.1", PORT: "0", DB_FILE: join(folder, "test.sqlite") },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  const [ready] = await once(server.stdout, "data", { signal: AbortSignal.timeout(6000) });
  const base = "http://127.0.0.1:" + String(ready).split(" ")[1] + "/";
  for (const path of ["code", "verify"]) {
    const response = await fetch(base + "api/" + path, {
      method: "POST",
      headers: { "X-HRmeet": "1", "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "70000000021", employer: false }),
    });
    assert.equal(response.status, 404);
  }
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium" });
  const mobile = await browser.newPage({viewport:{width:320,height:720},colorScheme:"dark"});
  mobile.setDefaultTimeout(5500);
  await mobile.goto(base + "rabotodatelyam/");
  await mobile.locator(".heroActions a").first().click();
  await mobile.locator("[name=organization]").fill("Студия");
  await mobile.locator("[name=name]").fill("Мария");
  await mobile.locator("[name=email]").fill(randomUUID()+"@example.org");
  await mobile.locator("[name=password]").fill(randomUUID());
  await mobile.locator("[name=offer]").check();
  await mobile.locator("[name=consent]").check();
  assert(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobile.getByRole("button",{name:"Зарегистрироваться"}).click();
  await mobile.locator(".office [name=title]").waitFor();
  await mobile.close();
  console.log("Mobile employer registration into vacancy editor OK");
  for (const employer of [false, true]) {
    const password = randomUUID();
    let uid;
    for (const register of [true, false]) {
      const p = await browser.newPage({ viewport: { width: employer ? 1240 : 375, height: 812 } });
      p.setDefaultTimeout(5500);
      p.on("pageerror", e => console.error(e.message));
      await p.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
      await p.goto(base + "#/login" + (employer ? "/employer" : ""));
      const button = name => p.getByRole("button", { name, exact: true });
      const field = name => p.locator(".emailAuth input[name=" + name + "]");
      if (register) {
        await button("Создать аккаунт").click();
        assert.equal(await field("repeat").count(), 0);
      }
      await field("email").waitFor();
      assert.equal(await p.getByText("Войти по телефону").count(), 0);
      assert.equal(await p.locator('input[type="tel"]').count(), 0);
      const email = "test." + "a".repeat(55) + "@example.org";
      await field("email").fill(email);
      if (register) {
        await button(employer ? "Вход" : "Войти").click();
        assert.equal(await field("email").inputValue(), email);
        await button("Создать аккаунт").click();
        assert.equal(await field("email").inputValue(), email);
        await field("name").fill("Анна Пример");
        if (employer) await field("organization").fill("Тест");
        for (const key of ["offer", "consent"]) {
          assert.equal(await field(key).isChecked(), false);
          await field(key).check();
        }
      }
      await field("password").fill(register ? "short" : "wrong-pass");
      await button("Показать пароль").click();
      assert.equal(await field("password").getAttribute("type"), "text");
      await button("Скрыть пароль").click();
      assert.equal(await field("password").getAttribute("type"), "password");
      const submit = button(register ? "Зарегистрироваться" : "Войти");
      await submit.click();
      await p.getByRole("alert").filter({hasText: register ? "от 8" : employer ? "Проверьте почту" : "Неверная почта"}).waitFor();
      if (register) assert(await field("password").evaluate(el => el === document.activeElement && el.getAttribute("aria-invalid") === "true"));
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await field("password").fill(password);
      await submit.click();
      await p.locator(".emailAuth").waitFor({ state: "detached" });
      const state = await (await p.request.get(base + "api/state")).json();
      assert(state.uid);
      assert.equal(state.account.startsWith("company:"), employer);
      if (!employer) {
        const query = p.getByRole("combobox",{name:"Поиск вакансий"});
        await query.fill("кассир");
        await query.press("Enter");
        await p.waitForURL(/#\/vacancies$/);
        await p.goto(base);
        await query.fill("ка");
        await p.locator("#job-completions").waitFor();
        await query.press("ArrowDown");
        await query.press("Escape");
        await p.locator("#job-completions").waitFor({state:"detached"});
        assert.equal(await query.inputValue(), "ка");
        assert.equal(await query.getAttribute("aria-activedescendant"), null);
        await p.goto(base + "#/resumes");
        const profile = p.locator(".person");
        await profile.waitFor();
        assert.equal((await profile.innerText()).split(email).length, 2);
        assert(!(await profile.innerText()).includes("+email:"));
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await button("Личные данные").click();
        await p.getByText("Почта для входа " + email, {exact:true}).waitFor();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      if (employer && register) {
        await button("Выйти").click();
        await p.waitForURL(/#\/login\/employer$/);
        await field("email").waitFor();
        assert.equal(await field("organization").count(), 0);
        await p.goto(base + "rabotodatelyam/");
        await p.locator(".registerLink").click();
        await field("organization").waitFor();
        await p.goto(base + "#/employer/new/coffee");
        await p.getByText(/Откроем шаблон/).waitFor();
        await field("organization").fill("Тест");
        await field("name").fill("Анна Пример");
        await field("email").fill(email);
        await field("password").fill(randomUUID());
        await field("offer").check();
        await field("consent").check();
        await button("Зарегистрироваться").click();
        await p.getByRole("alert").filter({hasText:"уже есть кабинет"}).waitFor();
        assert.equal(await field("email").inputValue(), email);
        assert.equal(await field("password").inputValue(), "");
        await field("password").fill(password);
        await button("Войти").click();
        assert.equal(await p.locator('input[name="title"]').inputValue(), "Бариста");
        await p.goto(base + "rabotodatelyam/");
        await p.getByRole("link", {name:"Кабинет", exact:true}).click();
        await p.locator(".hrTabs").first().waitFor({state:"attached"});
      }
      if (register) uid = state.uid;
      else assert.equal(uid, state.uid);
      await p.close();
    }
    console.log(employer ? "Employer desktop OK" : "Candidate mobile OK");
  }
} finally {
  await browser?.close();
  server.kill();
  if (server.exitCode === null && server.signalCode === null) await once(server, "exit");
  await rm(folder, { recursive: true, force: true });
}
