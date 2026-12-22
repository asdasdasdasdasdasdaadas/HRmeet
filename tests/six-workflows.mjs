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
const company = "Студия Маяк · проверка";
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

async function isolated(width,height) {
  const context=await browser.newContext({viewport:{width,height},colorScheme:"light",reducedMotion:"reduce",isMobile:width<450,hasTouch:width<450});
  await context.route("**/*",route=>route.request().url().startsWith(base)?route.continue():route.abort());
  const p=await context.newPage();
  p.setDefaultTimeout(7500);
  p.on("pageerror",err=>errors.push(err.message));
  return p;
}
const take=(p,name)=>shot(p,name+".png");
async function publish(e,schedule,description,city="Владивосток",duplicate=false) {
  await go(e,"#/employer/new/design");
  await e.reload();
  await jobField(e,"title").fill(title);
  await jobField(e,"location").fill(city);
  await jobField(e,"format").selectOption("В офисе");
  await jobField(e,"test").selectOption("Без тестового");
  await jobField(e,"details").fill(description);
  await jobField(e,"skills").fill("Планирование и координация команды");
  await jobField(e,"days").fill("2");
  await jobField(e,"schedule").fill(schedule);
  await jobField(e,"overtime").selectOption("Не предусмотрены");
  await jobField(e,"min").fill("125000");
  await jobField(e,"max").fill("160000");
  await jobField(e,"active").check();
  await e.locator("[value=preview]").click();
  await e.locator(".hrPreview").waitFor();
  await e.locator("[value=publish]").click();
  if(duplicate) {
    await e.locator(".vacancyError").filter({hasText:"Такая вакансия уже открыта"}).waitFor();
  } else {
    await e.locator(".jobListing").getByRole("heading",{name:title,exact:true}).first().waitFor();
  }
  return (await state(e)).listings.filter(j=>j.title===title);
}
async function chooseRegion(p,city) {
  await p.getByRole("button",{name:/^Регион поиска/}).first().click();
  const d=p.getByRole("dialog",{name:"Город или регион"});
  await d.getByRole("textbox",{name:"Поиск региона"}).fill(city);
  await d.getByRole("button",{name:city,exact:true}).click();
  await d.waitFor({state:"detached"});
}
async function openThread(p){
  await p.getByRole("button",{name:"Открыть чаты",exact:true}).click();
  const panel=p.locator(".chatPanel");
  await panel.locator(".threadList > button").filter({hasText:title}).first().click();
  const editor=panel.getByRole("textbox",{name:"Сообщение",exact:true});
  await editor.waitFor();
  return {panel,editor};
}
async function openProfile(p) {
  await p.getByRole("button",{name:"Меню профиля",exact:true}).click();
  await p.locator(".drop").getByRole("button",{name:"Личные данные",exact:true}).click();
  const profile=p.getByRole("dialog",{name:"Профиль",exact:true});
  await profile.waitFor();
  return profile;
}
const suffix=p=>new URL(p.url()).hash;
const routeTo=(p,hash)=>p.waitForFunction(path=>location.hash===path,hash);
try {
  await start();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium"});
  const e=await isolated(1280,900);
  const c=await isolated(390,844);
  const g=await isolated(390,844);
  await login(e,true);
  const first=(await publish(e,"Пн–пт, 10:00–19:00","Координировать утреннюю смену подразделения."))[0];
  const shifts=await publish(e,"Пн–пт, 16:00–23:00","Координировать вечернюю смену подразделения.");
  assert.equal(shifts.length,2);
  assert(new Set(shifts.map(x=>x.passport.schedule)).size===2);
  await take(e,"01-distinct-shifts-published");
  const duplicate=await publish(e,"Пн–пт, 10:00–19:00","Те же условия утренней смены.", " владивосток ",true);
  assert.equal(duplicate.length,2);
  pass("V1","Distinct shifts publish; identical shift still refused");

  await go(g,"#/vacancies");
  await g.getByRole("heading",{name:"Поиск вакансий",exact:true}).waitFor();
  for(const name of ["Владивосток","Приморский край"]){
    await chooseRegion(g,name);
    const cards=g.locator(".grid article").filter({hasText:title});
    await cards.nth(1).waitFor();
    assert.equal(await cards.count(),2);
  }
  await take(g,"02-krai-includes-vladivostok");
  pass("V2","Vladivostok visible exactly and within Primorsky Krai");

  await login(c,false);
  await go(c,"#/resume/new");
  await prepareCv(c,cv1);
  await cvNext(c);
  await c.locator(".cvcard").getByRole("heading",{name:cv1,exact:true}).waitFor();
  await go(c,"#/applications");
  const resumeNav=c.locator("nav").getByRole("button",{name:"Мои резюме",exact:true});
  await resumeNav.click();
  await routeTo(c,"#/resumes");
  await c.locator(".cvcard").getByRole("heading",{name:cv1,exact:true}).waitFor();
  assert.equal(await resumeNav.getAttribute("aria-current"),"page");
  assert(await c.locator(".library .sectionTitle").getByRole("button",{name:"Создать резюме",exact:true}).isVisible());
  await take(c,"03-resume-nav-existing-list");
  pass("R1","Mobile Resume navigation opens saved list; separate create CTA remains");

  await go(c,"");
  const vacancies=c.getByRole("navigation",{name:"Основная навигация"}).getByRole("button",{name:"Вакансии",exact:true});
  await vacancies.click();
  await routeTo(c,"#/vacancies");
  let prof=await openProfile(c);
  await prof.getByRole("textbox",{name:"Имя и фамилия"}).fill("Отдельное несохранённое имя");
  await c.goBack().catch(()=>{});
  const question=c.getByRole("alertdialog",{name:"Закрыть без сохранения?",exact:true});
  await question.waitFor();
  assert.equal(suffix(c),"#/vacancies");
  assert.equal(await prof.getByRole("textbox",{name:"Имя и фамилия"}).inputValue(),"Отдельное несохранённое имя");
  await take(c,"04-dirty-profile-back-guard");
  await question.getByRole("button",{name:"Отмена",exact:true}).click();
  await question.waitFor({state:"detached"});
  await c.goBack().catch(()=>{});
  await question.getByRole("button",{name:"Вернуться назад",exact:true}).click();
  await routeTo(c,"");
  await prof.waitFor({state:"detached"});
  await vacancies.click();
  prof=await openProfile(c);
  const nameInput=prof.getByRole("textbox",{name:"Имя и фамилия"});
  const previous=await nameInput.inputValue();
  await nameInput.fill("Временная правка");
  await nameInput.fill(previous);
  await c.goBack().catch(()=>{});
  await routeTo(c,"");
  await prof.waitFor({state:"detached"});
  assert.equal(await question.count(),0);
  pass("R2","Dirty Back confirms, Cancel keeps values, and clean/reverted profile goes back normally");

  await go(c,"#/vacancy/"+(1001+first.id));
  await c.locator(".decision .lime").click();
  await c.locator(".applyForm textarea").fill("Добрый день! Могу работать в первой смене.");
  const blind=c.locator(".applyForm [name=blind]");
  if(await blind.isChecked())await blind.uncheck();
  await c.locator(".applyForm [name=confirmed]").check();
  await c.locator(".applyForm .lime").click();
  await c.locator(".notice").getByText("Отклик отправлен",{exact:true}).waitFor();
  const [thread]=Object.keys((await state(c)).threads);
  assert(thread);
  await go(e,"#/employer");
  await e.reload();
  await e.locator(".personCell").filter({hasText:"Илья Тестов"}).click();
  await e.locator(".dialog").getByText(cv1,{exact:true}).first().waitFor();
  await e.locator(".dialog").getByText("Решение",{exact:true}).first().click();
  await e.locator("[name=note]").fill("Приглашаем на короткую тестовую встречу.");
  await e.locator(".decisionForm").getByRole("button",{name:"Пригласить",exact:true}).click();
  await e.locator(".notice").getByText("Решение отправлено",{exact:true}).waitFor();
  await c.waitForFunction(async id=>(await (await fetch("/api/state")).json()).threads[id]?.status==="Приглашение",thread);
  pass("A1","Normal login, résumé, application and employer invitation work");

  await go(c,"#/applications");
  let {panel,editor}=await openThread(c);
  const draft="Уточните, пожалуйста, когда начинается утренняя смена.";
  await editor.fill(draft);
  const captured=[];
  const lost=async route=>{
    const req=route.request();
    if(req.method()!=="POST")return route.fallback();
    const data=req.postDataJSON();
    if(data?.action!=="message"||data.text!==draft)return route.fallback();
    captured.push(data.operationId);
    return route.abort("failed");
  };
  await c.route("**/api/application",lost);
  await panel.getByRole("button",{name:"Отправить",exact:true}).click();
  await panel.getByRole("alert").filter({hasText:"Текст остался в поле"}).waitFor();
  assert(captured.length>=1&&captured.every(v=>v===captured[0])&&typeof captured[0]==="string");
  assert.equal(await editor.inputValue(),draft);
  assert(await editor.evaluate(el=>{
    const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    return el.contains(hit);
  }));
  assert(!(await state(c)).threads[thread].messages?.some(m=>m.text===draft));
  await take(c,"05-chat-error-preserves-unobstructed-composer");
  await c.unroute("**/api/application",lost);
  await c.reload();
  ({panel,editor}=await openThread(c));
  assert.equal(await editor.inputValue(),draft);
  await take(c,"06-chat-draft-survives-reload");
  pass("C1","Failure preserves visible draft and draft survives page reload");

  const acceptedButLost=[];
  const delayedAck=async route=>{
    const req=route.request();
    if(req.method()!=="POST"||req.postDataJSON()?.text!==draft)return route.fallback();
    acceptedButLost.push(req.postDataJSON().operationId);
    const result=await route.fetch();
    assert.equal(result.status(),200);
    return route.abort("failed");
  };
  await c.route("**/api/application",delayedAck);
  await panel.getByRole("button",{name:"Отправить",exact:true}).click();
  await panel.getByRole("alert").filter({hasText:"Текст остался в поле"}).waitFor();
  assert(acceptedButLost.length>=1&&acceptedButLost.every(v=>v===captured[0]));
  assert.equal(await editor.inputValue(),draft);
  await c.unroute("**/api/application",delayedAck);
  await panel.getByRole("button",{name:"Отправить",exact:true}).click();
  await c.waitForFunction(()=>document.querySelector(".composer textarea")?.value==="");
  assert.equal((await state(c)).threads[thread].messages.filter(m=>m.text===draft).length,1);
  await take(c,"07-chat-retry-one-message");
  pass("C2","Accepted but lost response, repeated persistent operation, one saved message");

  const outgoing="Уточнение, которое отправляю сейчас.";
  const newer="Следующая мысль, написанная до ответа.";
  let resumeSend;
  const gate=new Promise(resolve=>{resumeSend=resolve});
  let reached;
  const requested=new Promise(resolve=>{reached=resolve});
  const delay=async route=>{
    const req=route.request();
    if(req.method()!=="POST"||req.postDataJSON()?.text!==outgoing)return route.fallback();
    reached();
    await gate;
    return route.continue();
  };
  await c.route("**/api/application",delay);
  await editor.fill(outgoing);
  await panel.getByRole("button",{name:"Отправить",exact:true}).click();
  await Promise.race([requested,new Promise((_,reject)=>setTimeout(()=>reject(new Error("Send did not start")),5000))]);
  try { await editor.fill(newer); } finally { resumeSend(); }
  // The bubble also contains a <time>. Check the exact message separately.
  const bubble = panel.locator(".chatHistory .mine").filter({hasText:outgoing});
  await bubble.waitFor();
  assert.equal(await bubble.evaluate(el=>el.firstChild.textContent), outgoing);
  assert.equal((await state(c)).threads[thread].messages.filter(m=>m.text===outgoing).length,1);
  assert.equal(await editor.inputValue(),newer);
  await c.unroute("**/api/application",delay);
  pass("C3","An older acknowledged send does not clear a newer draft");
  assert.deepEqual(errors,[]);
  console.log("OK",passed.length, "integrated cases");
} finally {
  await browser?.close();
  await stop();
  await rm(folder,{recursive:true,force:true});
}

