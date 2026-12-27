import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

// Checks server-served CSS in the candidate and employer paths using a fresh
// local sandbox. No messages, real contact details, or outbound requests.
const scratch = await mkdtemp(join(tmpdir(), "hrmeet-field-focus-"));
const server = spawn(process.execPath, ["server/main.mjs"], {
  env: { HR_PHONE_LOGIN: "1", HR_SANDBOX: "1", NODE_ENV: "test", HOST: "127.0.0.1", PORT: "0", DB_FILE: join(scratch, "sandbox.sqlite") },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
let count = 0;
async function tab(page, target) {
  await target.waitFor();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await target.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  assert(await target.evaluate(el => document.activeElement === el));
}
async function style(page, target, compound, theme) {
  await tab(page, target);
  const state = await target.evaluate((el, wrapper) => {
    const paint = node => {
      const css = getComputedStyle(node);
      return [css.outlineStyle, css.outlineWidth, css.outlineColor, css.boxShadow];
    };
    return [paint(el), wrapper ? paint(el.closest(wrapper)) : null, document.documentElement.scrollWidth <= innerWidth + 1];
  }, compound);
  const ring = theme === "dark" ? "rgb(164, 166, 168)" : "rgb(119, 121, 124)";
  const [field, frame, fits] = state;
  assert(fits);
  if (compound) {
    assert.equal(field[0], "none");
    assert.equal(field[3], "none");
  }
  assert.deepEqual((frame || field).slice(0, 3), ["solid", "2px", ring]);
  if (compound !== "form") assert.equal((frame || field)[3], "none");
  count++;
}
try {
  const [output] = await once(server.stdout, "data", { signal: AbortSignal.timeout(9000) });
  const port = /HRmeet (\d+) SANDBOX/.exec(String(output))?.[1];
  assert(port);
  const base = `http://127.0.0.1:${port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium" });
  for (const [theme, mobile, employer, number] of [["dark", false, false, "21"], ["light", true, false, "22"], ["dark", false, true, "23"]]) {
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1707, height: 983 },
      colorScheme: theme, isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce",
    });
    try {
      await context.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
      await context.addInitScript(mode => localStorage.setItem("hrmeet-theme",mode),theme);
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      const post = async (endpoint, data) => {
        const response = await page.request.post(base + "api/" + endpoint, { headers: { "X-HRmeet": "1" }, data });
        assert.equal(response.status(), 200);
        return response.json();
      };
      const code = await post("code", { phone: "700000000" + number, employer });
      assert((await post("verify", { id: code.id, pin: code.code, name: "Проверка Интерфейса", organization: employer ? "Демо компания" : undefined })).ok);
      if (employer) {
        await page.goto(base + "#/employer");
        await page.locator(".deskStart").waitFor();
        await page.locator(".deskCheck button").click();
        await style(page, page.locator(".proofPanel input[name=inn]"), null, theme);
        await page.getByRole("navigation", { name: "Кабинет работодателя" }).getByRole("button", { name: "Вакансии", exact: true }).click();
        await style(page, page.locator(".jobTools input"), "label", theme);
        await page.locator(".hrHeading").getByRole("button", { name: "Создать вакансию", exact: true }).click();
        for (const selector of ["input[name=title]", "input[name=location]", "select[name=format]", "textarea[name=details]"]) {
          await style(page, page.locator(".vacancyFields " + selector), null, theme);
        }
        continue;
      }

      await page.goto(base);
      await page.getByRole("heading", { name: "Найти работу", exact: true }).waitFor();
      const query = page.locator(".hero input");
      await style(page, query, "form", theme);
      await query.fill("ка");
      assert(await query.evaluate(input => {
        const shell = input.closest(".heroQuery").getBoundingClientRect();
        const filter = input.form.querySelector(".homeFilter").getBoundingClientRect();
        const text = input.getBoundingClientRect();
        return shell.right + 4 <= filter.left && text.right + 6 <= shell.right &&
          text.left >= shell.left + 6 && shell.height >= 40;
      }));
      await query.fill("");
      await page.keyboard.press("Escape");
      const anchor = mobile ? page.getByRole("button", { name: /^Регион поиска/ }).first() : page.locator(".homeRegion");
      await tab(page, anchor);
      assert.equal(await anchor.evaluate(el => getComputedStyle(el).outlineStyle), "solid");
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Город или регион" });
      const region = dialog.getByRole("textbox", { name: "Поиск региона" });
      // This autofocus must be the same as sequential keyboard focus.
      await style(page, region, ".regionQuery", theme);
      await region.fill("Москва");
      await page.keyboard.press("Tab");
      const clear = dialog.getByRole("button", { name: "Очистить запрос" });
      assert(await clear.evaluate(el => document.activeElement === el && getComputedStyle(el).outlineStyle === "solid" && getComputedStyle(el.parentElement).outlineStyle === "none"));
      await page.keyboard.press("Enter");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      await page.waitForFunction(selector => document.activeElement === document.querySelector(selector), mobile ? "header .location" : ".homeRegion");

      await page.goto(base + "#/vacancies");
      const search = page.locator("form.search input");
      await search.waitFor();
      const frame = () => search.evaluate(input => {
        const form = getComputedStyle(input.form);
        const label = getComputedStyle(input.parentElement);
        return [form.border, form.boxShadow, label.borderBottom, label.width, label.height];
      });
      const idle = await frame();
      await tab(page, search);
      for (const value of ["к", "кассир", ""]) {
        await search.fill(value);
        assert.deepEqual(await frame(), idle);
        assert(await search.evaluate(input => input === document.activeElement &&
          getComputedStyle(input).outlineStyle === "none" &&
          getComputedStyle(input.parentElement).outlineStyle === "none" &&
          getComputedStyle(input.form).outlineStyle === "solid"));
        assert.equal(await search.evaluate(input => getComputedStyle(input.form).outlineColor),
          theme === "dark" ? "rgb(164, 166, 168)" : "rgb(119, 121, 124)");
      }
      await search.press("Tab");
      assert(await search.evaluate(input => getComputedStyle(input.form).outlineStyle === "none"));
      count++;
      assert.deepEqual(await frame(), idle);
      const pay = page.getByRole("textbox", { name: "Минимальная зарплата" });
      if (!await pay.isVisible()) await page.locator("button.mobile").filter({ hasText: "Фильтры" }).first().click();
      await style(page, pay, ".salaryInput", theme);

      if (mobile) continue;
      await page.goto(base + "#/resumes");
      await page.locator(".library .sectionTitle").getByRole("button", { name: "Создать резюме", exact: true }).click();
      await style(page, page.locator(".cvField input:visible").first(), null, theme);
      await page.goto(base + "#/applications");
      await style(page, page.getByRole("searchbox", { name: "Поиск по откликам" }), ".localSearch", theme);
      await page.goto(base + "#/help");
      await style(page, page.getByPlaceholder("Найти ответ"), ".localSearch", theme);
      await page.getByRole("button", { name: "Меню профиля", exact: true }).click();
      await page.locator(".drop").getByRole("button", { name: "Личные данные", exact: true }).click();
      await style(page, page.getByRole("dialog", { name: "Профиль", exact: true }).getByRole("textbox", { name: "Имя и фамилия" }), null, theme);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Открыть чаты", exact: true }).click();
      await style(page, page.getByRole("searchbox", { name: "Поиск диалогов" }), ".threadSearch", theme);
    } finally { await context.close(); }
  }
  console.log(`OK: ${count} checks of the focused field style`);
} finally {
  await browser?.close();
  server.kill();
  if (server.exitCode === null && server.signalCode === null) await once(server, "exit");
  await rm(scratch, { recursive: true, force: true });
}

