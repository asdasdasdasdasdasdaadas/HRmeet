import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inRegion } from "../regionMatch.js";
import { duplicatesOpenVacancy } from "../vacancyIdentity.js";
assert(inRegion("  владивосток ", "Приморский край"));
assert(inRegion("москва", "Москва"));
assert(inRegion("Нижний  Новгород", "нижегородская область"));
assert(inRegion("Артем", "Приморский край"));
assert(!inRegion("Приморье", "Приморский край"));
assert(!inRegion("Владивосток", "Приморский"));
assert(!inRegion("Москва", "Московская область"));
assert(!inRegion("Санкт-Петербург", "Ленинградская область"));
assert(!inRegion("Благовещенск (Башкортостан)", "Амурская область"));
assert(!inRegion("", ""));
const company = "Вымышленная студия";
const vacancy = {
  company, position: "first", title: "Менеджер проектов", city: "Владивосток",
  format: "Удалённо", exp: "1–3 года", min: 120, max: 155, days: 1,
  contract: "Трудовой договор", test: "Без тестового",
  task: "Координировать запуски проектов", skills: "Планирование",
  passport: { base: 120000, bonus: 35000, trial: 0, schedule: "2/2, день", overtime: "Нет", stages: 2, places: 1, reason: "Новый отдел" },
};
assert(duplicatesOpenVacancy(vacancy, {...vacancy, city:undefined, location:"владивосток", passport:undefined, schedule:"2 / 2, ДЕНЬ"}));
assert(duplicatesOpenVacancy(vacancy, {...vacancy, passport:undefined}));
const d = await mkdtemp(join(tmpdir(),"hrmeet-region-test-"));
const child = spawn(process.execPath, ["server/main.mjs"], {
  env: { ...process.env, HR_PHONE_LOGIN: "1", HR_SANDBOX: "1", NODE_ENV: "test", HOST: "127.0.0.1", PORT: "0", DB_FILE: join(d,"db.sqlite") },
  stdio: ["ignore", "pipe", "inherit"],
});
try {
  const [msg] = await once(child.stdout, "data", {signal:AbortSignal.timeout(6000)});
  const base = "http://127.0.0.1:" + String(msg).match(/HRmeet (\d+)/)[1];
  let cookie, uid;
  async function post(path, body, expected=200) {
    const response = await fetch(base + "/api/" + path, { method:"POST", headers:{
      "Content-Type":"application/json","X-HRmeet":"1", ...(cookie && {Cookie:cookie}),
    }, body: JSON.stringify({...body,uid}) });
    const data = await response.json();
    assert.equal(response.status,expected,JSON.stringify(data));
    if (response.headers.get("set-cookie")) cookie=response.headers.get("set-cookie").split(";")[0];
    return data;
  }
  const {id,code}=await post("code",{phone:"70000000021", employer:true});
  await post("verify", {id,pin:code,name:"Проверка Расписания",organization:company});
  uid=(await (await fetch(base+"/api/state",{headers:{Cookie:cookie}})).json()).uid;
  assert(uid);
  const a=await post("jobs",{job:vacancy});
  const b=await post("jobs",{job:{...vacancy, position:"night", passport:{...vacancy.passport,schedule:"2/2, ночь"}}});
  assert.notEqual(a.id,b.id);
  const duplicate=await post("jobs",{job:{...vacancy,position:"same",city:"владивосток",passport:{...vacancy.passport,schedule:"2 / 2, ДЕНЬ"}}},409);
  assert.match(duplicate.error,/Такая вакансия уже открыта/);
  const repeated=await post("jobs",{job:vacancy});
  assert.equal(repeated.id,a.id);
  console.log("PASS: explicit regions, normalized city and shift, separate day and night, identical job rejected, same position idempotent");
} finally {
  child.kill();
  if (child.exitCode===null && child.signalCode===null) await once(child,"exit");
  await rm(d,{recursive:true});
}
