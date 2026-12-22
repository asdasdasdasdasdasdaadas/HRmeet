import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { edition } from "../legal.mjs";

const folder = await mkdtemp(join(tmpdir(), "hrmeet-production-"));
const env = {
  HOST: "127.0.0.1",
  PORT: "0",
  NODE_ENV: "production",
  SITE_URL: "https://jobs.example.org",
  DB_FILE: join(folder, "data", "hrmeet.sqlite"),
  HR_ERASURE_JOURNAL_DIR: join(folder, "private", "journal"),
};
const init = (...args) =>
  spawnSync(process.execPath, ["server/init-storage.mjs", ...args], { env });
let child, base;
async function start() {
  child = spawn(process.execPath, ["server/main.mjs"], {
    env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  const [line] = await once(child.stdout, "data", {
    signal: AbortSignal.timeout(6000),
  });
  base = "http://127.0.0.1:" + String(line).split(" ")[1];
  assert.equal((await fetch(base + "/api/ready")).status, 200);
}
async function stop() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, "exit");
  child.kill("SIGTERM");
  const [code] = await exited;
  assert.equal(code, 0);
}
try {
  assert.notEqual(init("--existing").status, 0);
  assert.equal(init("--ensure").status, 0);
  assert.notEqual(init("--ensure").status, 0);
  await start();
  for (const path of ["/", "/rabota/", "/rabotodatelyam/", "/reset/"]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert(html.includes("window.HR_SERVER=true"), path);
    for (const [, asset] of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g))
      assert.equal((await fetch(base + asset)).status, 200, asset);
  }
  for (const path of [
    "/admin/",
    "/.env",
    "/server/main.mjs",
    "/var/hrmeet.sqlite",
  ])
    assert.equal((await fetch(base + path)).status, 404, path);
  const state = await (await fetch(base + "/api/state")).json();
  assert(!state.sandbox && !state.smsEnabled && !state.catalog.feedAd);
  assert.equal(state.listings.length, 0);
  const credentials = {
    email: "sample@example.org",
    password: randomUUID(),
    employer: false,
  };
  const post = (path, origin = env.SITE_URL) =>
    fetch(base + "/api/" + path, {
      method: "POST",
      headers: {
        "X-HRmeet": "1",
        "Content-Type": "application/json",
        Origin: origin,
      },
      body: JSON.stringify({
        ...credentials,
        name: "Тест",
        offer: edition,
        consent: edition,
      }),
    });
  assert.equal(
    (await post("register", "https://other.example.org")).status,
    403,
  );
  const reg = await post("register");
  assert.equal(reg.status, 200);
  assert.match(reg.headers.get("set-cookie"), /; Secure/);
  await stop();
  assert.notEqual(init().status, 0);
  assert.equal(init("--existing").status, 0);
  assert.equal(init("--ensure").status, 0);
  await start();
  assert.equal((await post("login")).status, 200);
  console.log(
    "Production routes, assets, storage, secure login and restart OK",
  );
} finally {
  await stop();
  await rm(folder, { recursive: true, force: true });
}
