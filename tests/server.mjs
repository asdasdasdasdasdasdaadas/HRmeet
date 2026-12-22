import { registerEmail } from "./register-email.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
const folder = await mkdtemp(join(tmpdir(), "hrmeet-test-"));
const start = async () => {
  const child = spawn(process.execPath, ["server/main.mjs"], {
    env: {
      ...process.env,
      NODE_ENV: "test",
      HR_SANDBOX: "1",
      HOST: "127.0.0.1",
      PORT: "0",
      DB_FILE: join(folder, "test.sqlite"),
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const [line] = await once(child.stdout, "data", {
    signal: AbortSignal.timeout(6000),
  });
  return [child, "http://127.0.0.1:" + String(line).split(" ")[1] + "/"];
};
let [server, base] = await start();
async function stop() {
  const done = once(server, "exit");
  server.kill();
  await done;
}

const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
let current;
const state = (p) =>
  p.evaluate(async () => await (await fetch("/api/state")).json());
async function login(emp) {
  const p = (current = await b.newPage());
  p.setDefaultTimeout(10000);
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 500));
  });
  p.on("response", async (r) => {
    if (r.status() >= 400) console.log(r.url(), await r.text());
  });
  await p.goto(base + "#/login" + (emp ? "/employer" : ""));
  await registerEmail(p, emp ? "Анна Иванова" : "Иван Петров", emp ? "Студия " + Date.now() : null);
  console.log("login", emp, await p.title());
  return p;
}
try {
  const e = await login(true);
  await e.goto(base + "#/employer/new/design");
  await e.waitForSelector(".office [name=title]");
  await e.reload();

  await e.fill("[name=title]", "Дизайнер");
  await e.fill("[name=location]", "Москва");
  await e.fill("[name=skills]", "Figma");
  await e.fill("[name=schedule]", "Пн–пт 10–19");
  await e.selectOption("[name=overtime]", { index: 1 });
  await e.check("[name=active]");
  await e.click("[value=preview]");
  await e.click("[value=publish]");
  await e.waitForSelector(".jobListing");
  const j = (await state(e)).listings.at(-1);
  console.log("job", j.title, j.id);
  await e.locator(".hrTabs button").nth(3).click();
  await e.locator(".deskTeam > summary").click();
  await e.getByText("Команда подбора", { exact: true }).waitFor();
  await e.setViewportSize({ width: 375, height: 820 });
  await e.waitForTimeout(300);
  assert(
    await e.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await e.setViewportSize({ width: 1280, height: 850 });
  const landing = await (await e.request.get(base + "rabota/")).text();
  assert(landing.includes(j.company) && !landing.includes('data-id="1"'));
  const p = await login(false);
  await p.goto(base + "#/resume/new");
  await p.reload();
  await p.fill("[name=title]", "Дизайнер");
  const next = () => p.click(".wizFoot .lime");
  await next();
  await p.fill("[name=contact]", "test@example.org");
  await next();
  await next();
  await p.click(".cvPills button");
  for (let i = 0; i < 4; i++) await next();
  await p.waitForSelector(".profileGrid");
  await p.waitForTimeout(300);
  await p.goto(base + "#/vacancy/" + (1001 + j.id));
  await p.reload();
  await p.getByText("Паспорт вакансии", { exact: true }).waitFor();
  await p.setViewportSize({ width: 375, height: 820 });
  await p.waitForTimeout(300);
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.setViewportSize({ width: 1280, height: 850 });
  await p.click(".decision .lime");
  await p.check(".applyForm [name=confirmed]");
  await p.click(".applyForm .lime");
  await p.waitForSelector(".applyForm", { state: "detached" });
  console.log("applied");
  current = e;
  await e.goto(base + "#/employer");
  await e.reload();
  await e.click(".personCell");
  await e.waitForTimeout(500);
  const a = Object.values((await state(p)).threads)[0];
  assert(a.seen);
  const post = async (page, path, body = {}, status = 200) => {
    const uid = (await state(page)).uid;
    const res = await page.request.post(base + "api/" + path, {
      headers: { "X-HRmeet": "1" },
      data: { ...body, uid },
    });
    assert.equal(res.status(), status, await res.text());
    return res.json();
  };
  const other = await login(true);
  assert.deepEqual((await state(other)).threads, {});
  await post(other, "application", { action: "seen", thread: a.thread }, 403);
  await post(other, "status", { job: j.id, closed: true }, 403);
  await post(
    p,
    "application",
    { action: "invite", thread: a.thread, note: "Привет" },
    403,
  );
  await post(
    p,
    "application",
    {
      action: "apply",
      job: j.id,
      cv: a.cv.key,
      thread: a.thread,
      confirmed: true,
      revision: j.revision,
    },
    409,
  );
  await post(e, "deadlines", { ids: [a.thread, a.thread] }, 409);
  assert.equal((await state(p)).threads[a.thread].feedback, undefined);
  await post(e, "deadlines", { ids: [a.thread] });
  await post(e, "deadlines", { ids: [a.thread] }, 409);
  await post(
    e,
    "application",
    {
      action: "reject",
      thread: a.thread,
      explanation: "Извините, вы не подходите.",
    },
    422,
  );
  console.log("Role isolation, duplicate and batch checks OK");
  await e.getByText("Решение", { exact: true }).first().click();
  await e.locator(".decisionForm").getByText("Отказ", { exact: true }).click();
  await e.selectOption("[name=reason]", { index: 1 });
  const reason =
    "В портфолио есть мобильные приложения, но для этой роли нужен опыт разработки дизайн-систем.";
  await e.fill("textarea[name=note]", reason);
  await e.getByText("Проверить ответ", { exact: true }).click();
  await e.getByText("Отправить отказ с пояснением", { exact: true }).click();
  await p.goto(base + "#/applications");
  await p
    .getByText(reason, { exact: false })
    .first()
    .waitFor({ state: "visible" });
  assert.equal((await state(p)).threads[a.thread].explanation, reason);
  await post(p, "rating", { company: j.company, stars: 4, polite: true });
  assert.equal((await state(e)).catalog.scores[j.company], undefined);
  assert.deepEqual((await state(p)).db.ratings[j.company], {
    stars: 4,
    polite: true,
  });
  await post(p, "application", { action: "clarify", thread: a.thread });
  await post(e, "application", {
    action: "feedback",
    thread: a.thread,
    text: "Попробуйте приложить проект.",
  });
  await post(p, "application", {
    action: "message",
    thread: a.thread,
    text: "Спасибо!",
    employer: true,
  });
  assert.equal((await state(e)).threads[a.thread].messages[0].employer, false);
  await post(p, "application", {
    action: "vote",
    stars: 4,
    thread: a.thread,
    helpful: true,
    polite: true,
  });
  await post(p, "application", {
    action: "appeal",
    thread: a.thread,
    text: "В портфолио есть дизайн-система.",
  });
  await post(e, "application", {
    action: "reconsider",
    thread: a.thread,
    reopen: true,
    text: "Проверим ещё раз",
  });
  assert(!(await state(p)).threads[a.thread].status);
  const { key } = await post(e, "team", { action: "invite", role: "Эксперт" });
  await post(other, "team", { action: "join", code: key });
  await post(other, "team", { action: "join", code: key }, 409);
  const member = (await state(other)).uid;
  const listing = {
    ...j,
    position: "second",
    title: "Новая должность",
    test: "Без тестового",
    passport: { ...j.passport, blind: true, manager: true },
  };
  await post(e, "jobs", { job: { ...listing, test: "Оплачиваемое тестовое", assignment: [60, 1500] } }, 400);
  const { id } = await post(e, "jobs", { job: listing });
  const thread = crypto.randomUUID();
  const send = (page, action, fields = {}, status) =>
    post(page, "application", { thread, action, ...fields }, status);
  await send(
    p,
    "apply",
    { job: id, thread, revision: 0, confirmed: true, cv: a.cv.key },
    409,
  );
  await send(p, "apply", {
    job: id,
    thread,
    revision: 1,
    confirmed: true,
    cv: a.cv.key,
    letter: "test@example.com",
  });
  const anon = (await state(e)).threads[thread];
  assert(
    !anon.cv.contact &&
      !anon.cv.phone &&
      !anon.letter &&
      !anon.cv.name.includes("Иван"),
  );
  await send(p, "requestManager");
  await send(e, "share", { member });
  const memberState = await state(other);
  assert.equal(memberState.catalog.work.shared.length, 1);
  assert(!memberState.catalog.work.shared[0].cv.phone);
  await send(other, "review", { text: "Внутреннее заключение" });
  await send(other, "invite", { note: "Нет доступа" }, 403);
  await post(e, "team", { action: "remove", member });
  await send(other, "review", { text: "Нет доступа" }, 403);
  assert.equal((await state(other)).catalog.work.shared.length, 0);
  const legacyDb = new DatabaseSync(join(folder, "test.sqlite"));
  try {
    legacyDb.prepare("UPDATE vacancies SET data=json_set(data,'$.test',?,'$.assignment',json(?)) WHERE id=?")
      .run("Оплачиваемое тестовое", "[60,1500]", id);
    legacyDb.prepare("UPDATE applications SET data=json_set(data,'$.terms.assignment',json(?),'$.testWork',json(?)) WHERE id=?")
      .run("[60,1500]", '{"stage":"Ожидает резерва","text":"legacy-123"}', thread);
    legacyDb.prepare("INSERT INTO payments VALUES(?,?,?,?,?,?)")
      .run(thread, (await state(e)).uid, (await state(p)).uid, 1500, "reserve", null);
    for (const role of [p, e]) {
      const current = await state(role);
      assert.equal(current.listings.find(j => j.id === id).test, "Условия отбора уточняются");
      assert(!current.listings.find(j => j.id === id).assignment);
      assert(!current.threads[thread].terms.assignment);
      assert(!current.threads[thread].testWork && !current.threads[thread].payment);
    }
    await send(e, "seen");
    for (const [role, action] of [[e, "assign"], [e, "pay"], [e, "cancelTask"], [p, "deliver"], [p, "portfolio"]])
      await send(role, action, { text: "Устаревшее действие" }, 410);
    assert.equal(legacyDb.prepare("SELECT state FROM payments WHERE thread=?").get(thread).state, "reserve");
    assert.equal(legacyDb.prepare("SELECT count(*) n FROM payments").get().n, 1);
  } finally { legacyDb.close(); }
  await send(p, "reveal");
  assert((await state(e)).threads[thread].cv.contact);
  await send(e, "invite", { note: "Встреча в офисе" });
  await send(p, "reschedule", { text: "Предпочитаю пятницу" });
  await send(e, "meeting", {
    text: "Москва",
    date: new Date(Date.now() + 86400000).toISOString(),
  });
  await send(p, "accept");
  await send(e, "offer", { text: "Оффер" });
  assert.equal((await state(p)).threads[thread].offer.text, "Оффер");
  await post(
    e,
    "team",
    { action: "verify", inn: "1234567890", ref: "Пример" },
    400,
  );
  await post(e, "team", { action: "verify", inn: "7707083893", ref: "Пример" });
  await post(e, "status", { job: j.id, closed: true });
  await post(e, "status", { job: j.id, closed: false });
  const reopened = (await state(e)).listings[j.id];
  assert.equal(reopened.published, j.published);
  assert.equal(reopened.history.length, 3);
  console.log("Passport, roles, anonymity, review, retired paid assessments and unchanged legacy rows, offer, history OK");
  const { rev, db } = await state(e);
  await post(e, "profile", {
    data: { ...db, staffNotes: { private: "private-note" } },
    rev,
  });
  await post(e, "profile", { data: db, rev }, 409);
  assert(!JSON.stringify(await state(p)).includes("private-note"));
  await Promise.all([e.close(), other.close(), p.goto("about:blank")]);
  await stop();
  [server, base] = await start();
  await p.goto(base);
  const after = await p.request.get(base + "api/state");
  const persisted = await after.json();
  assert.equal(persisted.threads[a.thread].messages[0].text, "Спасибо!");
  assert.equal(persisted.catalog.scores[j.company], undefined);
  assert.deepEqual(persisted.db.ratings[j.company], { stars: 4, polite: true });
  await post(p, "logout");
  assert.equal((await state(p)).uid, undefined);
  console.log("Decision, feedback, rating, message, restart and logout OK");
} finally {
  await b.close();
  await stop();
  await rm(folder, { recursive: true, force: true });
}
