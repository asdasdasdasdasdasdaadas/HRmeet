import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { preview } from "vite";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const server = await preview({
  preview: { port: 4185, host: "127.0.0.1", open: false },
});
const base = server.resolvedUrls.local[0];
try {
  let fail = 0,
    count = 0;
  await Promise.all(
    [320, 768, 1024, 1440].map(async (width) => {
      const open = () =>
        b.newPage({
          viewport: { width, height: 800 },
          colorScheme: [320, 1024].includes(width) ? "dark" : "light",
        });
      let p, tag;
      const bug = (...args) => {
        console.log(tag, ...args);
        fail++;
      };

      for (const [user, routes] of [
        [
          "",
          [
            "",
            "rabota/",
            "rabotodatelyam/",
            "#/login",
            "#/login/employer",
            "#/companies",
            "#/company/unknown",
            "#/vacancy/99999",
            "#/help",
            "#/resume/new",
          ],
        ],
        [
          "79000000000",
          [
            "",
            "#/vacancy/1002",
            "#/applications",
            "#/vacancies",
            "#/favorites",
            "#/resumes",
            "#/resume/new",
            "#/company/avito",
          ],
        ],
        ["company:79000000000", ["#/employer", "#/employer/new/design"]],
      ]) {
        p = await open();
        p.on("pageerror", (e) => bug(e.message));
        p.on("console", (m) => {
          if (m.type() === "error") bug(m.text());
        });
        p.on("response", (r) => {
          if (r.status() >= 400) bug(r.status(), r.url());
        });
        await p.addInitScript((k) => {
          if (location.protocol === "http:") localStorage.current = k;
        }, user);
        for (const r of routes) {
          tag = width + " " + user + " " + r;
          await p.goto(base + r);
          if (user.startsWith("company"))
            await p.waitForSelector(".hrTabs", {
              state: "attached",
              timeout: 5000,
            });
          await p.evaluate(() => document.fonts.ready);
          await p.waitForTimeout(130);
          const info = await p.evaluate(() => [
            document.body.innerText.trim().length,
            document.documentElement.scrollWidth,
            document.title,
            [...document.querySelectorAll("button,a")]
              .filter(
                (e) =>
                  e.offsetWidth &&
                  !e.textContent.trim() &&
                  !e.ariaLabel &&
                  !e.title &&
                  !e.querySelector("[alt]"),
              )
              .map((x) => x.outerHTML.slice(0, 190))
              .slice(0, 3),
          ]);
          if (info[0] < 10 || info[1] > width + 1 || !info[2] || info[3].length)
            bug(info);
          count++;
          await p.goto("about:blank");
        }
        await p.close();
      }
    }),
  );
  console.log({ fail, count });
  assert.equal(fail, 0);
  const p = await b.newPage();
  p.setDefaultTimeout(5000);
  await p.goto(base);
  await p.locator(".guestNav button").filter({ hasText: "Вакансии" }).click();
  await p.waitForURL("**/#/vacancies");
  await p.locator(".guestNav button").filter({ hasText: "Избранное" }).click();
  await p.waitForURL("**/#/favorites");
  await p.goBack();
  await p.waitForSelector(".grid article");
  await p.goForward();
  await p.reload();
  await p.waitForSelector('h1:has-text("Избранное")');
  await p.evaluate(() => {
    localStorage["hrmeet-catalog"] = "{";
    localStorage["hrmeet-visitor-v1"] = "!";
    localStorage.current = "79999999999";
  });
  await p.reload();
  await p.waitForSelector(".guestNav");
  assert.equal(
    await p.evaluate(
      () =>
        Object.keys(localStorage).filter((k) =>
          k.startsWith("hrmeet-recovery:"),
        ).length,
    ),
    2,
  );
  assert.equal(await p.evaluate(() => localStorage.current), undefined);
  console.log("History, refresh and recovery OK");
} finally {
  await b.close();
  await server.close();
}
