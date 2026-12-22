import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { chromium, request } from "playwright-core";

const hour = 3600000;
let now = Date.UTC(2026, 0, 10, 9);
const script = `
let now = +process.env.TEST_CLOCK;
Date.now = () => now;
process.on("message", (value) => { now = value; process.send("ok"); });
await import("./server/main.mjs");
`;
const server = spawn(process.execPath, ["--input-type=module", "-e", script], {
  env: {
    HR_PHONE_LOGIN: "1", HR_SANDBOX: "1",
    PORT: "0",
    HOST: "127.0.0.1",
    DB_FILE: ":memory:",
    NODE_ENV: "test",
    TEST_CLOCK: String(now),
    ADMIN_KEY: randomUUID().replaceAll("-", "").repeat(2),
  },
  stdio: ["ignore", "pipe", "inherit", "ipc"],
});
let browser;
const clients = [];
const company = "Вымышленная студия";
const vacancy = {
  company,
  position: "first",
  title: "Менеджер проектов",
  city: "Москва",
  format: "Удалённо",
  exp: "1–3 года",
  min: 120,
  max: 155,
  days: 1,
  contract: "Трудовой договор",
  test: "Без тестового",
  task: "Координировать запуски проектов",
  skills: "Планирование",
  passport: {
    base: 120000,
    bonus: 35000,
    trial: 0,
    schedule: "5/2",
    overtime: "Нет",
    stages: 2,
    places: 1,
    reason: "Новый отдел",
  },
};
try {
  const [line] = await once(server.stdout, "data", {
    signal: AbortSignal.timeout(6000),
  });
  const base = "http://127.0.0.1:" + String(line).split(" ")[1] + "/";
  const guest = async () => (await fetch(base + "api/state")).json();
  async function advance(ms) {
    now += ms;
    const updated = once(server, "message", {
      signal: AbortSignal.timeout(3000),
    });
    server.send(now);
    await updated;
  }
  async function login(n) {
    const api = await request.newContext({
      baseURL: base,
      extraHTTPHeaders: { "X-HRmeet": "1" },
    });
    clients.push(api);
    const state = async () => (await api.get("api/state")).json();
    let uid;
    async function post(path, data, expected = 200) {
      const result = await api.post("api/" + path, { data: { ...data, uid } });
      const parsed = await result.json();
      assert.equal(result.status(), expected, path + " " + parsed.error);
      return parsed;
    }
    const employer = n === 0;
    const { id, code } = await post("code", {
      phone: "7000000000" + n,
      employer,
    });
    assert.ok(code);
    const name = employer ? "Работодатель Тестовый" : "Соискатель " + n;
    await post("verify", {
      id,
      pin: code,
      name,
      organization: employer ? company : undefined,
    });
    const data = await state();
    uid = data.uid;
    assert.ok(uid);
    if (!employer)
      await post("profile", {
        data: {
          ...data.db,
          cvs: [
            {
              key: "cv",
              title: vacancy.title,
              name,
              contact: "test" + n + "@example.invalid",
            },
          ],
        },
        rev: data.rev,
      });
    return { api, state, post };
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  async function open(path, user, width = 1280) {
    const page = await browser.newPage({
      storageState: user ? await user.api.storageState() : undefined,
      viewport: { width, height: 820 },
    });
    page.setDefaultTimeout(7500);
    await page.clock.setFixedTime(new Date(now));
    await page.goto(base + path);
    return page;
  }
  const employer = await login(0);
  const old = (await employer.post("jobs", { job: vacancy })).id;
  await advance(1000);
  await employer.post("status", { job: old, closed: true });
  const id = (
    await employer.post("jobs", { job: { ...vacancy, position: "second" } })
  ).id;
  const path = "#/vacancy/" + (1001 + id);
  const archived = "#/vacancy/" + (1001 + old);
  assert(
    (await (await fetch(base + "rabota/")).text()).includes(
      'href="/' + path + '"',
    ),
  );
  for (const width of [320, 375, 1440]) {
    const page = await open("#/vacancies", null, width);
    const query = page.locator(".search input");
    await query.fill(vacancy.title);
    await query.press("Enter");
    await page
      .locator('.grid a[href="' + path + '"]')
      .first()
      .waitFor();
    assert.equal(
      await page.locator('.grid a[href="' + archived + '"]').count(),
      0,
    );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.close();
  }
  console.log(
    "Republished active vacancy is visible in search at 320, 375 and 1440 px",
  );

  const applicants = [];
  for (let n = 1; n <= 6; n++) {
    const user = await login(n);
    const thread = randomUUID();
    await user.post("application", {
      thread,
      action: "apply",
      job: id,
      cv: "cv",
      confirmed: true,
      revision: 1,
    });
    applicants.push({ ...user, thread });
  }
  const decision = (candidate, action, fields = {}) =>
    employer.post("application", {
      thread: candidate.thread,
      action,
      ...fields,
    });
  const [first, , , fourth, fifth, silent] = applicants;
  await decision(first, "seen");
  await decision(silent, "seen");
  await employer.post("deadlines", { ids: [silent.thread] });
  assert.equal(
    (await silent.state()).threads[silent.thread].replyAt,
    undefined,
  );
  await advance(hour);
  for (const a of applicants.slice(0, 5))
    await decision(a, "message", {
      text: "Здравствуйте! Когда вам будет удобно обсудить вакансию?",
    });
  const vote = (user, stars = 4, polite = true) =>
    user.post("rating", { company, stars, polite });
  const score = async () => (await guest()).catalog.scores[company];
  async function readRating(published) {
    const p = await open(path, null, 375);
    const badge = p.locator(".repSummary").first();
    await badge.waitFor();
    const label = await badge.getAttribute("aria-label");
    assert.equal(
      label.includes("Мало оценок") || label.includes("мало оценок"),
      !published,
    );
    if (published) {
      assert.match(label, /4,2 из 5/);
      assert.match(label, /100%/);
    } else {
      await badge.click();
      await p
        .getByText(
          "Покажем рейтинг и вежливость после оценок пяти разных кандидатов.",
        )
        .waitFor();
      assert(!/\b0%|\b100%/.test(label));
    }
    await p.close();
  }
  await vote(first, 2, false);
  assert.equal(await score(), undefined);
  assert.deepEqual((await first.state()).db.ratings[company], {
    stars: 2,
    polite: false,
  });
  await readRating(false);
  for (const a of applicants.slice(1, 4)) await vote(a);
  assert.equal(await score(), undefined);
  await vote(first, 5, true);
  assert.equal(
    await score(),
    undefined,
    "Editing a vote must not add another author",
  );
  assert.deepEqual((await first.state()).db.ratings[company], {
    stars: 5,
    polite: true,
  });
  await readRating(false);
  await vote(fifth);
  assert.deepEqual(await score(), [21, 5, 5]);
  await readRating(true);
  await vote(fourth, 5, true);
  assert.deepEqual(await score(), [22, 5, 5]);
  console.log(
    "Company rating and courtesy: hidden at 1 and 4, shown at 5, edits do not add authors",
  );

  await advance(24 * hour);
  const pending = (await employer.state()).listings[id];
  assert.equal(pending.rate, 83);
  assert.equal(pending.onTimeRate, 83);
  assert.equal(pending.medianMinutes, 60);
  assert.equal(pending.funnel.pending, 6);
  assert.equal(pending.funnel.late, 1);
  assert.equal((await silent.state()).threads[silent.thread].status, undefined);
  const waiting = await open("#/applications", silent, 375);
  await waiting
    .getByText("Срок первого ответа прошёл. Ответа пока нет.", { exact: true })
    .first()
    .waitFor();
  await waiting.locator(".timeline summary").first().click();
  await waiting
    .locator(".timeline")
    .getByText("Решения пока нет", { exact: true })
    .waitFor();
  await waiting.close();

  const candidate = await open("#/applications", first, 375);
  await candidate.locator(".timeline summary").first().click();
  await candidate
    .locator(".timeline")
    .getByText(/Первый ответ .*В срок/)
    .waitFor();
  await candidate
    .locator(".timeline")
    .getByText("Решения пока нет", { exact: true })
    .waitFor();
  await decision(first, "invite", { note: "Приглашение на пробную встречу" });
  await candidate.reload();
  await candidate.locator(".timeline summary").first().click();
  await candidate
    .locator(".timeline")
    .getByText(/Первый ответ .*В срок/)
    .waitFor();
  await candidate
    .locator(".timeline")
    .getByText(/Решение · Приглашение/)
    .waitFor();
  assert.equal(await candidate.getByText(/Ответили с опозданием/).count(), 0);
  assert(
    await candidate.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await candidate.close();

  const office = await open("#/employer", employer);
  await office
    .locator(".hrTabs button")
    .filter({ hasText: "Аналитика" })
    .click();
  await office
    .locator(".insights")
    .getByText("С первым ответом · 5", { exact: true })
    .waitFor();
  await office
    .locator(".insights")
    .getByText("Первые ответы в срок · 5", { exact: true })
    .waitFor();
  await office
    .locator(".insights")
    .getByText("Срок первого ответа нарушен · 1", { exact: true })
    .waitFor();
  await office
    .locator(".insights")
    .getByText("С решением · 1", { exact: true })
    .waitFor();
  await office.close();

  const publicCard = await open(path, null, 375);
  const metrics = publicCard.locator(".replyMetrics").first();
  await metrics.getByText("Срок первого ответа", { exact: true }).waitFor();
  assert.match(await metrics.innerText(), /83%\s+Первые ответы в срок/);
  assert.match(await metrics.innerText(), /1 ч\s+Медиана первого ответа/);
  assert(
    await publicCard.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await publicCard.close();
  console.log(
    "First reply and decision remain distinct: same deadline and real timestamps across candidate, employer and public views",
  );
} finally {
  await browser?.close();
  for (const api of clients) await api.dispose();
  if (server.exitCode === null && server.signalCode === null) {
    const stopped = once(server, "exit");
    server.kill();
    await stopped;
  }
}
