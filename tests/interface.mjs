import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
const child = spawn(process.execPath, ["server/main.mjs"], {
  env: {
    ...process.env,
    PORT: "0",
    HOST: "127.0.0.1",
    HR_SANDBOX: "1",
    DB_FILE: ":memory:",
  },
});
const origin =
  "http://127.0.0.1:" +
  String((await once(child.stdout, "data"))[0]).split(" ")[1];
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
import assert from "node:assert/strict";
try {
  const p = await b.newPage();
  p.setDefaultTimeout(4500);
  await p.goto(origin);
  await p.click(".homeFilter");
  await p.waitForSelector(".overlay .dialog");
  await p.keyboard.press("Shift+Tab");
  assert(
    await p.evaluate(() => document.activeElement.closest(".dialog") !== null),
  );
  await p.keyboard.press("Escape");
  await p.waitForSelector(".overlay", { state: "detached" });
  assert(await p.evaluate(() => document.activeElement.matches(".homeFilter")));
  await p.context().setOffline(true);
  await p.waitForSelector(".networkLost");
  await p.waitForTimeout(3800);
  await p.context().setOffline(false);
  await p.waitForSelector(".networkLost", { state: "detached" });
  assert.equal(await p.locator("#syncError").count(), 0);
  console.log("Focus trap, return, reconnect OK");
} finally {
  await b.close();
  child.kill();
}
