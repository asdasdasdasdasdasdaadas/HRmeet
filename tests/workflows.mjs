import { registerEmail } from "./register-email.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const folder = await mkdtemp(join(tmpdir(), "hrmeet-workflows-"));
const screenshotDir =
  process.env.HR_QA_SCREENSHOTS && resolve(process.env.HR_QA_SCREENSHOTS);
if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
const company = "Маяк · тестовая студия";
const title = "Координатор проектов";
const cv1 = "Менеджер операций";
const cv2 = "Координатор найма";
const letter =
  "Здравствуйте! Координирую запуск проектов и работу распределённых команд.";
const reply =
  "Спасибо за отклик. Уточните, пожалуйста, с какими командами вы работали.";
const passed = [];
const errors = [];
let server,
  browser,
  base,
  clockOffset = 0;
async function start() {
  const startup = `
const clock = Date.now.bind(Date);
let offset = +process.env.TEST_CLOCK_OFFSET;
Date.now = () => clock() + offset;
process.on("message", (change) => { offset = change; process.send("ok"); });
await import("./server/main.mjs");
`;
  server = spawn(process.execPath, ["--input-type=module", "-e", startup], {
    env: {
      HR_SANDBOX: "1",
      NODE_ENV: "test",
      HOST: "127.0.0.1",
      PORT: "0",
      DB_FILE: join(folder, "test.sqlite"),
      TEST_CLOCK_OFFSET: String(clockOffset),
    },
    stdio: ["ignore", "pipe", "inherit", "ipc"],
  });
  const [line] = await once(server.stdout, "data", {
    signal: AbortSignal.timeout(6000),
  });
  base = "http://127.0.0.1:" + String(line).split(" ")[1] + "/";
}
async function advance(ms, ...pages) {
  clockOffset += ms;
  const updated = once(server, "message", {
    signal: AbortSignal.timeout(3000),
  });
  server.send(clockOffset);
  await updated;
  for (const p of pages)
    await p.clock.setFixedTime(new Date(Date.now() + clockOffset + 15000));
}
async function stop() {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const exited = once(server, "exit");
  if (server.connected) server.disconnect();
  server.kill();
  await exited;
}
function pass(id, message) {
  passed.push(id);
  console.log(id, message);
}
async function go(p, path) {
  await p.goto(base + path);
}
async function state(p) {
  return (await p.request.get(base + "api/state")).json();
}
async function post(p, path, body) {
  const r = await p.request.post(base + "api/" + path, {
    headers: { "X-HRmeet": "1" },
    data: { uid: (await state(p)).uid, ...body },
  });
  assert.equal(r.status(), 200, await r.text());
  return r.json();
}
async function fit(p) {
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  assert(
    await p.evaluate(() => {
      const layer = document.querySelector(".overlay > .dialog");
      return !layer || layer.scrollWidth <= layer.clientWidth + 1;
    }),
    "Dialog must fit horizontally",
  );
}
async function shot(p, file, fullPage = false) {
  if (!screenshotDir) return;
  await fit(p);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({
    path: join(screenshotDir, file),
    animations: "disabled",
    fullPage,
  });
}
async function page(width, height) {
  const p = await browser.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
    colorScheme: "light",
    acceptDownloads: true,
  });
  p.setDefaultTimeout(7500);
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
async function login(p, employer) {
  await go(p, employer ? "#/login/employer" : "#/login");
  await registerEmail(p, employer ? "Анна Тестова" : "Илья Тестов", employer ? company : null);
}
async function oneFailure(p, path, matches, committed = false) {
  let hit = 0;
  const handler = async (route) => {
    if (
      !hit &&
      route.request().method() === "POST" &&
      matches(route.request().postDataJSON())
    ) {
      hit++;
      if (committed) {
        const response = await route.fetch();
        assert.equal(response.status(), 200, await response.text());
      }
      return route.abort("failed");
    }
    await route.fallback();
  };
  await p.route("**/api/" + path, handler);
  return async () => {
    await p.unroute("**/api/" + path, handler);
    assert.equal(hit, 1, "Request interruption should be exercised");
  };
}
const tab = (e, text) =>
  e.locator(".hrTabs button").filter({ hasText: text }).click();
const cvNext = (p) => p.locator(".wizFoot .lime").click();
const cvStep = (p, label) =>
  p
    .locator(".wizLinks")
    .getByRole("button", { name: label, exact: true })
    .click();
const jobField = (p, name) => p.locator(".office form [name=" + name + "]");
async function jobMenu(e, label) {
  await e
    .locator(".jobListing")
    .getByRole("button", { name: /Действия|Меню/ })
    .click();
  await e
    .locator(".jobPopover")
    .getByRole("button", { name: label, exact: true })
    .click();
}
async function editVacancy(e, minimum) {
  await tab(e, "Вакансии");
  await e.locator(".jobListing").first().waitFor();
  await jobMenu(e, "Изменить");
  await e
    .getByRole("heading", { name: "Изменить вакансию", exact: true })
    .waitFor();
  await jobField(e, "min").fill(String(minimum));
  await jobField(e, "active").check();
  await e.locator("[value=preview]").click();
  await e.locator(".hrPreview").waitFor();
  await e.locator("[value=publish]").click();
  await e.locator(".notice").getByText("Изменения вакансии сохранены", { exact: true }).waitFor();
}
async function prepareCv(p, name, invalid = false) {
  await p.locator(".wizPanel [name=title]").fill(name);
  await p.locator(".wizPanel [name=city]").fill("Москва");
  await cvNext(p);
  if (invalid) {
    await p.fill("[name=contact]", "не-почта");
    await cvNext(p);
    await p
      .getByRole("alert")
      .filter({ hasText: "Проверьте адрес электронной почты" })
      .waitFor();
  }
  await p.fill("[name=contact]", "candidate@example.invalid");
  await cvStep(p, "Навыки");
  await p
    .locator(".cvPills button")
    .filter({ hasText: /Excel|CRM|Управление/ })
    .first()
    .click();
  await cvStep(p, "О себе");
  await p.fill(
    "[name=about]",
    "Координирую проекты и помогаю командам соблюдать сроки.",
  );
  await cvStep(p, "Проверка");
  await p.getByText("Только по отклику", { exact: true }).waitFor();
}

try {
  await start();
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const e = await page(1440, 1000);
  const c = await page(390, 950);
  const g = await page(390, 900);
  await login(e, true);
  await go(e, "#/employer/new/design");
  await jobField(e, "title").fill(title);
  await jobField(e, "location").fill("Москва");
  await jobField(e, "format").selectOption("Удалённо");
  await jobField(e, "test").selectOption("Без тестового");
  await jobField(e, "details").fill(
    "Координировать запуск внутренних проектов и собирать статус задач.",
  );
  await jobField(e, "skills").fill("Планирование, работа с командой");
  await jobField(e, "days").fill("2");
  await jobField(e, "schedule").fill("Пн–пт, 10:00–19:00");
  await jobField(e, "overtime").selectOption("Не предусмотрены");
  await jobField(e, "min").fill("125000");
  await jobField(e, "max").fill("160000");
  const failedDraft = await oneFailure(e, "profile", (b) =>
    b.data?.positions?.some((v) => v.title === title),
  );
  await e
    .getByRole("button", { name: "Сохранить черновик", exact: true })
    .click();
  await e
    .locator(".vacancyError")
    .filter({ hasText: "Введённые поля остались в форме" })
    .waitFor();
  assert.equal(
    await jobField(e, "schedule").inputValue(),
    "Пн–пт, 10:00–19:00",
  );
  assert.equal((await state(e)).db.positions?.length ?? 0, 0);
  await failedDraft();
  await e
    .getByRole("button", { name: "Сохранить черновик", exact: true })
    .click();
  await e.locator(".notice").getByText("Черновик сохранён", { exact: true }).waitFor();
  assert.equal((await state(e)).db.positions.length, 1);
  await e.reload();
  await tab(e, "Вакансии");
  await e.getByRole("button", { name: "Продолжить", exact: true }).click();
  assert.equal(await jobField(e, "title").inputValue(), title);
  assert.equal(
    await jobField(e, "schedule").inputValue(),
    "Пн–пт, 10:00–19:00",
  );
  assert.equal(await jobField(e, "overtime").inputValue(), "Не предусмотрены");
  pass(
    "V1",
    "Черновик: сбой, повтор, подтверждение сервера и восстановление после перезагрузки",
  );

  await jobField(e, "max").fill("80000");
  await jobField(e, "active").check();
  await e.locator("[value=preview]").click();
  await e
    .locator(".vacancyError")
    .filter({ hasText: "Верхняя граница зарплаты" })
    .waitFor();
  assert.equal(await e.locator(".hrPreview").count(), 0);
  assert.equal((await state(e)).listings.length, 0);
  await jobField(e, "max").fill("160000");
  await e.locator("[value=preview]").click();
  const preview = e.locator(".hrPreview");
  await preview.getByText("Предпросмотр для кандидата").waitFor();
  assert.match(await preview.innerText(), /125\s000.*160\s000 ₽ на руки/s);
  await preview.getByText("Срок первого ответа: 2 дн.").waitFor();
  await shot(e, "01-vacancy-preview-desktop.png");
  pass(
    "V2",
    "Неверная вилка не даёт перейти к предпросмотру, валидная показывает реальные условия",
  );
  const lostPublish = await oneFailure(
    e,
    "jobs",
    (b) => b.job?.title === title,
    true,
  );
  await e.locator("[value=publish]").click();
  await e
    .locator(".jobListing")
    .getByRole("heading", { name: title })
    .waitFor();
  await lostPublish();
  let snapshot = await state(e);
  assert.equal(snapshot.db.positions.length, 0);
  const vacancy = snapshot.listings[0];
  const jobPath = "#/vacancy/" + (1001 + vacancy.id);
  await go(g, "#/vacancies");
  await g
    .locator(".grid article")
    .filter({ hasText: title })
    .locator('a[href="' + jobPath + '"]')
    .first()
    .waitFor();
  await go(g, jobPath);
  await g.getByText("Паспорт вакансии", { exact: true }).waitFor();
  await shot(g, "02-vacancy-live-mobile.png");
  pass(
    "V3",
    "Публикация очищает подтверждённый черновик и открывает вакансию в поиске и карточке",
  );

  await login(c, false);
  await go(c, "#/resume/new");
  await prepareCv(c, cv1, true);
  await c.reload();
  await c.getByRole("heading", { name: "Проверка", exact: true }).waitFor();
  assert.match(await c.locator(".wizPanel").innerText(), /Менеджер операций/);
  assert.equal((await state(e)).db.cvs.length, 0);
  assert(!JSON.stringify(await state(e)).includes("candidate@example.invalid"));
  await c.setViewportSize({ width: 390, height: 1000 });
  await shot(c, "03-resume-review-mobile.png");
  await c.setViewportSize({ width: 390, height: 950 });
  pass(
    "R1",
    "Валидация контактов и восстановление незавершённого резюме на том же шаге; другой профиль его не видит",
  );
  const failedResume = await oneFailure(c, "profile", (b) =>
    b.data?.cvs?.some((v) => v.title === cv1),
  );
  await cvNext(c);
  await c
    .locator(".workflowError")
    .filter({ hasText: "Черновик остался в этой вкладке" })
    .waitFor();
  assert.equal((await state(c)).db.cvs.length, 0);
  assert.equal(
    await c.getByText("Резюме сохранено", { exact: true }).count(),
    0,
  );
  await failedResume();
  await cvNext(c);
  await c.locator(".cvcard").getByRole("heading", { name: cv1 }).waitFor();
  assert.equal((await state(c)).db.cvs.length, 1);
  pass(
    "R2",
    "Резюме не объявляется сохранённым после сбоя; повтор записывает его один раз",
  );

  await c
    .locator(".cvcard")
    .filter({ hasText: cv1 })
    .getByRole("button", { name: "Редактировать" })
    .click();
  await c.locator("[name=title]").fill("Менеджер операционных проектов");
  await cvStep(c, "Проверка");
  const lostEdit = await oneFailure(
    c,
    "profile",
    (b) =>
      b.data?.cvs?.some((v) => v.title === "Менеджер операционных проектов"),
    true,
  );
  await cvNext(c);
  await c
    .locator(".cvcard h3")
    .filter({ hasText: "Менеджер операционных проектов" })
    .waitFor();
  await lostEdit();
  assert.equal((await state(c)).db.cvs.length, 1);
  const [pdf] = await Promise.all([
    c.waitForEvent("download"),
    c.locator(".cvcard").getByRole("button", { name: "Скачать PDF" }).click(),
  ]);
  const pdfPath = join(folder, "resume.pdf");
  await pdf.saveAs(pdfPath);
  const pdfBytes = await readFile(pdfPath);
  assert(
    pdfBytes.length > 1024 && pdfBytes.subarray(0, 5).toString() === "%PDF-",
  );
  const text = execFileSync("pdftotext", ["-layout", pdfPath, "-"], {
    encoding: "utf8",
  });
  assert(
    text.includes("Менеджер операционных проектов") &&
      text.includes("Илья Тестов"),
  );
  pass(
    "R3",
    "Редактирование обновляет исходную запись, PDF реально скачивается и содержит русский текст",
  );

  await c
    .locator(".library")
    .getByRole("button", { name: "Создать резюме", exact: true })
    .click();
  await prepareCv(c, cv2);
  await cvNext(c);
  await c.locator(".cvcard h3").filter({ hasText: cv2 }).waitFor();
  await c.setViewportSize({ width: 1440, height: 980 });
  await shot(c, "04-resumes-desktop.png");
  await c.setViewportSize({ width: 390, height: 950 });
  assert.equal((await state(c)).db.cvs.length, 2);
  await c
    .locator(".cvcard")
    .filter({ hasText: cv2 })
    .getByRole("button", { name: "Открыть резюме" })
    .click();
  await c.getByText(/Резюме не публикуется/).waitFor();
  assert.equal(
    await c.getByRole("button", { name: "Показать в поиске" }).count(),
    0,
  );
  await c.getByRole("button", { name: "Закрыть", exact: true }).click();
  pass(
    "R4",
    "Два независимых резюме; интерфейс не обещает незапущенный поиск резюме у работодателя",
  );

  await go(c, jobPath);
  await c.locator(".decision .lime").click();
  await c
    .locator(".applyForm")
    .getByRole("combobox", { name: "Резюме", exact: true })
    .click();
  await c.getByRole("option", { name: cv2, exact: true }).click();
  await c.locator(".applyForm textarea").fill(letter);
  await c.getByRole("button", { name: "Закрыть", exact: true }).click();
  await c.locator(".decision .lime").click();
  assert.equal(await c.locator(".applyForm textarea").inputValue(), letter);
  assert.match(
    await c.locator(".applyForm .currentCv").innerText(),
    new RegExp(cv2),
  );
  assert(!(await c.locator(".applyForm [name=confirmed]").isChecked()));
  pass(
    "A1",
    "Резюме и письмо сохраняются при закрытии формы, согласие нужно подтвердить снова",
  );

  await c.context().setOffline(true);
  await c
    .getByText("Нет связи. Отправка станет доступна после подключения.", {
      exact: true,
    })
    .waitFor();
  assert(await c.locator(".applyForm .lime").isDisabled());
  await c.context().setOffline(false);
  await c
    .getByText("Нет связи. Отправка станет доступна после подключения.", {
      exact: true,
    })
    .waitFor({ state: "detached" });
  const failedApply = await oneFailure(
    c,
    "application",
    (b) => b.action === "apply",
  );
  await c.check(".applyForm [name=confirmed]");
  await c.locator(".applyForm .lime").click();
  await c
    .locator(".applyForm [role=alert]")
    .filter({ hasText: "Письмо осталось в черновике" })
    .waitFor();
  assert.equal(await c.locator(".applyForm textarea").inputValue(), letter);
  assert.equal(Object.keys((await state(c)).threads).length, 0);
  await shot(c, "05-application-retry-mobile.png");
  await failedApply();
  pass(
    "A2",
    "Офлайн виден, отправка блокируется; после ошибки письмо и выбор сохранены, доступен повтор",
  );

  // Update the real vacancy while the candidate is looking at the old version.
  const pausePolling = async (route) => {
    if (route.request().headers()["if-none-match"])
      return route.fulfill({ status: 304, body: "" });
    await route.fallback();
  };
  await c.route("**/api/state", pausePolling);
  await editVacancy(e, 140000);
  await c.locator(".applyForm .lime").click();
  await c
    .locator(".applyForm [role=alert]")
    .filter({ hasText: "Условия вакансии изменились" })
    .waitFor();
  assert(!(await c.locator(".applyForm [name=confirmed]").isChecked()));
  assert.match(
    await c.locator(".applyForm .jobConditions").innerText(),
    /140\s000/,
  );
  assert.equal(await c.locator(".applyForm textarea").inputValue(), letter);
  await c.unroute("**/api/state", pausePolling);
  pass("V4", "Изменение опубликованной вакансии становится видно кандидату");
  pass(
    "A3",
    "После правки условий старый отклик не уходит; форма показывает новую сумму и требует подтверждения",
  );

  const lostConfirmation = await oneFailure(
    c,
    "application",
    (b) => b.action === "apply",
    true,
  );
  await c.check(".applyForm [name=confirmed]");
  await c.locator(".applyForm .lime").click();
  await c.locator(".notice").getByText("Отклик отправлен", { exact: true }).waitFor();
  await lostConfirmation();
  snapshot = await state(c);
  const [thread] = Object.keys(snapshot.threads);
  assert.equal(Object.keys(snapshot.threads).length, 1);
  assert.equal(snapshot.threads[thread].cv.title, cv2);
  assert.equal(snapshot.threads[thread].terms.min, 140);
  assert.equal(snapshot.threads[thread].letter, letter);
  await c
    .locator(".decision .submitted")
    .getByText("Отправлен", { exact: true })
    .waitFor();
  pass(
    "A4",
    "Подтверждённый сервером отклик найден после потери HTTP-ответа; сохранена ровно одна запись и верная копия CV",
  );

  await advance(7 * 60000, e, c);
  await go(e, "#/employer");
  await e.reload();
  await e.locator(".personCell").filter({ hasText: "Илья Тестов" }).click();
  await e.locator(".dialog").getByText(cv2, { exact: true }).first().waitFor();
  await c.waitForFunction(async (id) => {
    const data = await (await fetch("/api/state")).json();
    return !!data.threads[id]?.seen;
  }, thread);
  await go(c, "#/applications");
  await c.getByText("Резюме просмотрено", { exact: true }).first().waitFor();
  await advance(47 * 60000, e, c);
  const message = { thread, action: "message", text: reply, operationId: "11111111-2222-4333-8444-555555555555" };
  await post(e, "application", message);
  const original = (await state(c)).threads[thread].messages[0];
  await advance(1000, e, c);
  await post(e, "application", message);
  assert.deepEqual((await state(c)).threads[thread].messages, [original]);
  assert.equal(original.operation, undefined);
  console.log("Message replay: one stored message, original timestamp, no internal key in read model");
  await c.reload();
  await c.locator(".timeline summary").click();
  await c
    .locator(".timeline")
    .getByText(/Первый ответ .*В срок/)
    .waitFor();
  await c
    .locator(".timeline")
    .getByText("Решения пока нет", { exact: true })
    .waitFor();
  await advance(5 * 3600000, e, c);
  await e
    .locator(".dialog")
    .getByText("Решение", { exact: true })
    .first()
    .click();
  await e
    .locator("[name=note]")
    .fill("Приглашаем на короткую встречу, чтобы обсудить опыт и задачи.");
  await e
    .locator(".decisionForm")
    .getByRole("button", { name: "Пригласить", exact: true })
    .click();
  await e.locator(".notice").getByText("Решение отправлено", { exact: true }).waitFor();
  await c.reload();
  await c.locator(".timeline summary").click();
  await c
    .locator(".timeline")
    .getByText(/Решение · Приглашение/)
    .waitFor();
  await c.setViewportSize({ width: 1440, height: 960 });
  assert.equal(await c.getByText("Мой поиск · 30 дней",{exact:true}).count(),0);
  await shot(c, "06-application-decision-desktop.png", true);
  pass(
    "A5",
    "Работодатель подтвердил просмотр; кандидат видит первый ответ и последующее решение раздельно",
  );

  await e.getByRole("button", { name: "Закрыть", exact: true }).click();
  await editVacancy(e, 150000);
  assert.equal((await state(c)).threads[thread].terms.min, 140);
  const failedClose = await oneFailure(e, "status", (b) => b.closed === true);
  await jobMenu(e, "Закрыть набор");
  await e
    .getByRole("alertdialog")
    .getByRole("button", { name: "Закрыть набор", exact: true })
    .click();
  await e
    .getByRole("alert")
    .filter({ hasText: "Нет связи с сервером" })
    .waitFor();
  assert(!(await state(e)).catalog.closed.includes(vacancy.id));
  await failedClose();
  await jobMenu(e, "Закрыть набор");
  await e
    .getByRole("alertdialog")
    .getByRole("button", { name: "Закрыть набор", exact: true })
    .click();
  await e.getByText("Набор закрыт", { exact: true }).first().waitFor();
  assert((await state(e)).catalog.closed.includes(vacancy.id));
  await go(g, "#/vacancies");
  await g.getByText("Открытых вакансий пока нет", { exact: true }).waitFor();
  await go(g, jobPath);
  assert(
    await g
      .locator(".decision")
      .getByRole("button", { name: "Набор закрыт" })
      .isDisabled(),
  );
  pass(
    "V5",
    "При сбое закрытие не объявляется успешным; после подтверждения вакансия исчезает из поиска; снимок условий отклика сохранён",
  );

  await Promise.all([
    e.goto("about:blank"),
    c.goto("about:blank"),
    g.goto("about:blank"),
  ]);
  await stop();
  await start();
  await Promise.all([go(e, "#/employer"), go(c, "#/applications")]);
  assert.equal((await state(c)).db.cvs.length, 2);
  assert.equal((await state(c)).threads[thread].status, "Приглашение");
  assert((await state(e)).catalog.closed.includes(vacancy.id));
  assert.deepEqual(errors, []);
  pass(
    "S1",
    "Два профиля, серверный перезапуск, сохранённый отклик и состояние вакансии, ошибок JS нет",
  );
  assert.equal(passed.length, 15);
  console.log(
    "Итого: " +
      passed.length +
      "/15 проверок чек-листа вакансий, резюме и откликов",
  );
} finally {
  await browser?.close();
  await stop();
  await rm(folder, { recursive: true, force: true });
}
