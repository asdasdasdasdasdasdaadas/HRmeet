import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const app = await preview({
  preview: { host: "127.0.0.1", port: 4192, open: false },
});
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const p = await browser.newPage({ acceptDownloads: true });
  p.setDefaultTimeout(5000);
  const url = app.resolvedUrls.local[0];
  await p.addInitScript(() => {
    localStorage.current = "79000000000";
  });
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 160));
  });
  // Fail the first engine request, then retry from the same tab.
  await p.route("**/jspdf*.js", (r) => r.fulfill({ status: 404 }), {
    times: 1,
  });
  await p.route("**/hr-print.png", (r) =>
    r.fulfill({ status: 200, body: "bad image" }),
  );
  await p.goto(url + "#/resumes");
  const save = p
    .locator(".cvcard")
    .first()
    .getByRole("button", { name: "Скачать PDF" });
  await save.click();
  await p.getByRole("alert").filter({hasText:/Не удалось создать PDF/}).waitFor();
  const [file] = await Promise.all([p.waitForEvent("download"), save.click()]);
  const text = execFileSync("pdftotext", [await file.path(), "-"], {
    encoding: "utf8",
  });
  assert.match(text, /Продуктовый дизайнер/);
  console.log("PASS", file.suggestedFilename());
} finally {
  await browser.close();
  app.httpServer.close();
}
