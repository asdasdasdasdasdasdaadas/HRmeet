import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
const app = await preview({
  preview: { host: "127.0.0.1", port: 4186, open: false },
});
const live = "http://127.0.0.1:3000/";
const findings = new Set(),
  errors = [];
let visits = 0,
  hovers = 0;
try {
  for (const [width, theme] of [
    [1554, "light"],
    [390, "dark"],
    [320, "light"],
    [1280, "dark"],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height: 882 },
      colorScheme: theme,
      reducedMotion: "reduce",
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(4000);
    await p.route("**/*", (route) =>
      route.request().url().startsWith(live) ||
      route.request().url().startsWith(app.resolvedUrls.local[0])
        ? route.continue()
        : route.abort(),
    );
    for (const [role, paths] of [
      [
        "guest",
        [
          "",
          "#/vacancies",
          "#/companies",
          "#/favorites",
          "#/help",
          "#/login",
          "#/login/employer",
          "#/resume/new",
          "#/privacy",
          "rabota/",
          "rabotodatelyam/",
          "admin/",
        ],
      ],
      [
        "79000000000",
        [
          "#/resumes",
          "#/applications",
          "#/favorites",
          "#/vacancy/1002",
          "#/company/avito",
        ],
      ],
      ["company:79000000000", ["#/employer", "#/employer/new/design"]],
    ]) {
      const base = role === "guest" ? live : app.resolvedUrls.local[0];
      if (role !== "guest") {
        await p.goto(base);
        await p.evaluate((role) => (localStorage.current = role), role);
        await p.reload();
      }
      for (const path of paths) {
        await p.goto(base + path);
        await p
          .locator(
            "h1:visible, .hrTabs:visible, .loginPage:visible, .inbox:visible, .support:visible, main:visible",
          )
          .first()
          .waitFor({ state: "attached" });
        if (role.startsWith("company"))
          await p.locator(".hrTabs").waitFor({ state: "attached" });
        await p.evaluate(() => document.fonts.ready);
        visits++;
        if (path === "" && width >= 1000) {
          const query = p.locator(".heroQuery input");
          await query.click();
          await query.press("ArrowDown");
          const options = p.locator(".suggestions [role=option]");
          const highlighted = () =>
            options.evaluateAll((items) =>
              items.flatMap((item, i) =>
                getComputedStyle(item).backgroundColor === "rgba(0, 0, 0, 0)"
                  ? []
                  : [i],
              ),
            );
          await options.nth(1).hover();
          await p.waitForFunction(
            () =>
              !document.querySelector('.suggestions [aria-selected="true"]'),
          );
          await p.addStyleTag({
            content: ".suggestions button { transition: none !important }",
          });
          assert.deepEqual(await highlighted(), [1]);
          await query.press("ArrowDown");
          assert.deepEqual(await highlighted(), [0]);
          await query.press("Escape");
        }
        const selector = {
          "#/help": ".support > details > summary",
          "#/resume/new": ".wizReset",
          "rabota/": "#faq summary",
          "rabotodatelyam/": ".prompts summary",
          "#/applications": ".timeline summary",
        }[path];
        if (selector) {
          const item = p.locator(selector).first();
          await item.waitFor();
          const size = () =>
            item.evaluate((el) => [el.offsetWidth, el.offsetHeight]);
          const before = await size();
          await item.hover();
          await item.evaluate((el) =>
            Promise.all(el.getAnimations().map((a) => a.finished)),
          );
          assert.deepEqual(await size(), before);
          assert(
            await item.evaluate(
              (el) =>
                parseFloat(getComputedStyle(el).borderTopLeftRadius) > 0 &&
                getComputedStyle(el).backgroundColor !== "rgba(0, 0, 0, 0)",
            ),
            selector,
          );
          if (selector.includes("summary")) {
            await item.click();
            if (path === "#/help")
              assert(
                await item.evaluate((el) => {
                  const s = getComputedStyle(el);
                  return (
                    parseFloat(s.borderTopLeftRadius) > 0 &&
                    el.parentElement.open ===
                      (s.borderBottomLeftRadius === "0px")
                  );
                }),
              );
            await item.click();
          }
          hovers++;
        }
        const issues = await p.evaluate(() => {
          const results = new Set();
          const name = (e) =>
            e.localName + "." + [...e.classList].slice(0, 2).join(".");
          const style = (e) => getComputedStyle(e),
            rect = (e) => e.getBoundingClientRect();
          const flat = (e) => parseFloat(style(e).borderTopLeftRadius) === 0;
          if (document.documentElement.scrollWidth > innerWidth + 1)
            results.add("horizontal overflow");
          for (const e of document.querySelectorAll(
            "button,a,summary,input,textarea,select,[role=option],label",
          )) {
            if (!e.offsetWidth || !e.offsetHeight) continue;
            const c = style(e),
              b = rect(e);
            const label = name(e.parentElement) + " > " + name(e);
            if (
              flat(e) &&
              c.backgroundColor !== "rgba(0, 0, 0, 0)" &&
              b.width > 24
            )
              results.add("flat fill " + label);
            if (flat(e) && e.matches("summary"))
              results.add("summary " + label);
            for (
              let n = e.parentElement;
              n && n !== document.body;
              n = n.parentElement
            ) {
              const r = rect(n),
                s = style(n),
                rad = parseFloat(s.borderTopLeftRadius);
              if (
                rad > 6 &&
                s.overflowX === "visible" &&
                Math.min(
                  Math.abs(b.left - r.left),
                  Math.abs(r.right - b.right),
                ) < 4 &&
                Math.min(
                  Math.abs(b.top - r.top),
                  Math.abs(r.bottom - b.bottom),
                ) < 4 &&
                flat(e)
              )
                results.add("edge " + name(n) + " / " + label);
            }
          }
          return [...results];
        });
        for (const s of issues)
          if (!findings.has(s)) {
            console.log(width, path, s);
            findings.add(s);
          }
      }
    }
    await p.close();
  }
  console.log("Reviewed", visits, "screens,", hovers, "hover checks");
  assert.deepEqual(errors, []);
  assert.deepEqual([...findings], []);
} finally {
  await browser.close();
  app.httpServer.close();
}
