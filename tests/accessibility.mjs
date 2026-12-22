import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright-core";
import axe from "axe-core";
import { enroll, totp } from "../server/staff.mjs";

const temporary = await mkdtemp(join(tmpdir(), "hrmeet-accessibility-"));
const snapshots = process.env.HR_QA_SCREENSHOTS && resolve(process.env.HR_QA_SCREENSHOTS);
if (snapshots) await mkdir(snapshots, { recursive: true });
const database = join(temporary, "test.sqlite");
const key = randomBytes(32);
const child = spawn(process.execPath, ["server/main.mjs"], {
  env: {HR_PHONE_LOGIN: "1", HR_SANDBOX: "1", NODE_ENV: "test", HOST: "127.0.0.1", PORT: "0",
    ADMIN_KEY: key.toString("hex"), DB_FILE: database},
  stdio: ["ignore", "pipe", "inherit"],
});
const executablePath = process.env.CHROMIUM_PATH || "/usr/bin/chromium";
let browser;
const pages = [];
const checks = [];
const issues = [];
const axis = [];
const company = "Маяк · тестовая студия";
const title = "Координатор проектов";
const candidate = "Илья Тестов";
const cvTitle = "Менеджер операций";
const secondTitle = "Координатор найма";
const sampleLetter = "Здравствуйте! Координирую запуск проектов и работу распределённых команд.";
const narrow = { width: 320, height: 900 }, wide = { width: 1440, height: 940 };
const tags = ["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa","best-practice"];

async function check(id, description, fn) {
  try {
    await fn();
    checks.push(id);
    console.log("PASS", id, description);
  } catch(error) {
    issues.push(id);
    console.error("FAIL", id, description, "\n", error?.stack || error);
  }
}
async function scan(page, label) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(axe.source);
  const {violations, incomplete} = await page.evaluate(async (values) => {
    const report = await axe.run({runOnly: {type:"tag", values}});
    return Object.fromEntries(["violations","incomplete"].map((kind)=>
      [kind,report[kind].map((r)=>({id:r.id,nodes:r.nodes.map(n=>[n.target.join(","),n.failureSummary])}))]));
  }, tags);
  axis.push({label, violations, incomplete});
  console.log("axe", label, violations.map(x=>x.id+":"+x.nodes.length).join(",") || "0", "incomplete", incomplete.map(x=>x.id+":"+x.nodes.length).join(",") || "0");
}
async function focus(page, target) {
  const handle = await target.elementHandle();
  try {
    await page.waitForFunction(el => el === document.activeElement, handle,
      {timeout:3500});
  } catch(error) {
    console.error("Expected focus:", await handle.evaluate(el=>el.outerHTML.slice(0,220)),
      "actual:", await page.evaluate(()=>document.activeElement?.outerHTML.slice(0,220)));
    throw error;
  }
}
async function keyboard(page, loc) {
  await loc.focus();
  await page.keyboard.press("Enter");
}
async function fit(page) {
  assert(await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 1 &&
    [...document.querySelectorAll(".overlay > .dialog,.geo,dialog[open]")].every(e=>e.scrollWidth<=e.clientWidth+1)
  ), "Unwanted horizontal scrolling");
}
async function shot(page, file) {
  if (!snapshots) return;
  await fit(page);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({path:join(snapshots,file),animations:"disabled", caret:"hide"});
}
async function openPage(viewport, colorScheme = "light", extra = {}) {
  const page = await browser.newPage({viewport,colorScheme,reducedMotion:"reduce", ...extra});
  page.setDefaultTimeout(5000);
  page.on("pageerror", e => issues.push("pageerror: "+e.message));
  pages.push(page);
  return page;
}
const focusEnabled = (el) => {
  const styles = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  const top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
  const x = (Math.max(0,r.left)+Math.min(innerWidth,r.right))/2;
  const hit = document.elementFromPoint(x, (top+bottom)/2);
  return styles.outlineStyle !== "none" && parseFloat(styles.outlineWidth)>=2 &&
    bottom > top && (el.contains(hit) || hit?.contains(el));
};
function goto(page, base, path) { return page.goto(base + path); }
const state = async (p,base) => (await p.request.get(base+"api/state")).json();
async function post(p,base,path,data) {
  const r = await p.request.post(base+"api/"+path,{headers:{"X-HRmeet":"1"},
    data:{uid:(await state(p,base)).uid,...data}});
  assert.equal(r.status(),200,await r.text());
  return r.json();
}
async function seedSignIn(p,base,employer) {
  const code = await post(p,base,"code",{phone:employer?"70000000021":"70000000022",employer});
  const signed = await post(p,base,"verify",{id:code.id,pin:code.code,name:employer?"Анна Тестова":candidate,organization:employer?company:undefined});
  assert(signed.ok && (await state(p,base)).account, JSON.stringify(signed));
}
async function chooseTheme(page, scheme) {
  await page.emulateMedia({colorScheme:scheme});
  await page.evaluate((theme)=>{
    localStorage.setItem("hrmeet-theme",theme);
    window.applyTheme?.(theme);
  },scheme);
}
try {
  const [line] = await once(child.stdout, "data", {signal:AbortSignal.timeout(6000)});
  const base = "http://127.0.0.1:"+String(line).split(" ")[1]+"/";
  browser = await chromium.launch({executablePath,args:["--no-sandbox"]});
  console.log("Engine", browser.version(), "axe", axe.version);
  const g = await openPage(narrow,"dark",{isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const c = await openPage(narrow,"dark",{isMobile:true,hasTouch:true,deviceScaleFactor:1,acceptDownloads:true});
  const e = await openPage(wide);
  const a = await openPage(narrow,"dark");
  await seedSignIn(e,base,true);
  await seedSignIn(c,base,false);

  await check("K01","Переход к содержанию, явный видимый фокус, безопасная комбинация поиска", async()=>{
    await goto(g,base,"");
    const skip=g.getByRole("link",{name:"К содержанию"});
    await skip.waitFor({state:"attached"});
    await g.keyboard.press("Tab");
    await focus(g,skip);
    assert(await skip.evaluate(focusEnabled));
    await shot(g,"01-skip-focus-mobile-dark.png");
    await g.keyboard.press("Enter");
    await focus(g,g.getByRole("main"));
    await g.keyboard.press("/");
    assert(!await g.locator(".hero input").evaluate(el=>el===document.activeElement));
    await g.keyboard.press("Control+k");
    await focus(g,g.locator(".hero input"));
    assert.equal(await g.locator(".hero input").getAttribute("aria-keyshortcuts"),"Control+K Meta+K");
  });

  await check("K02","Фильтры: модальность, Tab/Shift+Tab, Escape, возврат к управляющей кнопке",async()=>{
    await goto(g,base,"");
    const trigger=g.locator(".homeFilter");
    await keyboard(g,trigger);
    const dialog=g.getByRole("dialog",{name:"Параметры поиска"});
    await dialog.waitFor();
    assert.equal(await dialog.getAttribute("aria-modal"),"true");
    assert.equal(await g.locator("main[inert]").count(),1);
    assert.equal(await g.locator("footer[inert]").count(),1);
    const first=dialog.getByRole("button",{name:"Закрыть",exact:true});
    const last=dialog.getByRole("button",{name:/^Показать/}).last();
    await focus(g,dialog.locator("#modal-heading"));
    await g.keyboard.press("Shift+Tab");
    await focus(g,last);
    await g.keyboard.press("Tab");
    await focus(g,first);
    await g.keyboard.press("Escape");
    await dialog.waitFor({state:"detached"});
    await focus(g,trigger);
  });

  await check("K03","Выбор города: поиск, стрелки и Escape возвращают фокус",async()=>{
    await goto(g,base,"#/vacancies");
    const trigger=g.getByRole("button",{name:/^Регион поиска/}).first();
    await keyboard(g,trigger);
    const picker=g.getByRole("dialog",{name:"Город или регион"});
    const search=picker.getByRole("textbox",{name:"Поиск региона"});
    await focus(g,search);
    await search.fill("Казань");
    await g.keyboard.press("ArrowDown");
    await focus(g,picker.getByRole("button",{name:"Казань",exact:true}));
    await g.keyboard.press("Escape");
    await picker.waitFor({state:"detached"});
    await focus(g,trigger);
  });

  await check("F01","Вход: заголовок, ошибка номера связана с полем, подтверждение и возврат",async()=>{
    const login=await openPage(narrow,"light");
    await goto(login,base,"#/login");
    await login.getByRole("heading",{level:1,name:"Вход и регистрация"}).waitFor();
    await login.getByRole("button", { name: "Войти по телефону", exact: true }).click();
    const tel=login.getByRole("textbox",{name:"Номер телефона"});
    await tel.fill("12");
    await keyboard(login,login.getByRole("button",{name:"Получить код"}));
    await focus(login,tel);
    const alert=login.getByRole("alert").filter({hasText:"Введите 10 цифр"});
    await alert.waitFor();
    assert.equal(await tel.getAttribute("aria-invalid"),"true");
    assert((await tel.getAttribute("aria-describedby")).includes(await alert.getAttribute("id")));
    await shot(login,"02-login-error-mobile-light.png");
    await tel.fill("0000000023");
    await keyboard(login,login.getByRole("button",{name:"Получить код"}));
    await focus(login,login.getByRole("textbox",{name:"Код подтверждения"}));
    await keyboard(login,login.getByRole("button",{name:/Изменить номер/}));
    await focus(login,tel);
  });

  // Real publisher with form mechanics; a single fallback fixture keeps checks independent.
  const published = await (async()=>{
    await goto(e,base,"#/employer/new/design");
    await e.reload();
    await e.locator(".hrTabs").waitFor();
    const field=(k)=>e.locator("[name="+k+"]");
    await field("title").fill(title);
    await field("location").fill("Москва");
    await field("skills").fill("Планирование и работа с командой");
    await field("format").selectOption("Удалённо");
    await field("schedule").fill("Пн–пт, 10:00–19:00");
    await field("overtime").selectOption("Не предусмотрены");
    await field("test").selectOption("Без тестового");
    await field("active").check();
    await field("min").fill("125000");
    await field("max").fill("80000");
    await check("F02","Работодатель: связанная ошибка вилки и фокус предпросмотра",async()=>{
      await keyboard(e,e.locator("[value=preview]"));
      const alert=e.getByRole("alert").filter({hasText:"Верхняя граница зарплаты"});
      await alert.waitFor();
      await focus(e,field("max"));
      assert.equal(await field("max").getAttribute("aria-invalid"),"true");
      assert((await field("max").getAttribute("aria-describedby")).includes(await alert.getAttribute("id")));
      await shot(e,"03-vacancy-error-desktop-light.png");
      await field("max").fill("160000");
      await keyboard(e,e.locator("[value=preview]"));
      await focus(e,e.getByRole("region",{name:"Предпросмотр для кандидата"}));
      await e.getByText("Срок первого ответа: 2 дн.").waitFor();
    });
    if (await e.locator("[value=preview]").isVisible()) {
      await field("max").fill("160000");
      await keyboard(e,e.locator("[value=preview]"));
    }
    await keyboard(e,e.locator("[value=publish]"));
    await e.locator(".jobListing").getByRole("heading",{name:title}).waitFor();
    return (await state(e,base)).listings[0];
  })();
  const vacancyPath="#/vacancy/"+(1001+published.id);

  {
    await g.setViewportSize({width: 900, height: 900});
    await chooseTheme(g,"dark");
    await goto(g,base,vacancyPath);
    await g.getByRole("button",{name:"Откликнуться",exact:true}).first().click();
    const modal=g.getByRole("dialog",{name:"Войдите для отклика"});
    await modal.waitFor();
    const alert=modal.locator(".authError");
    const box=()=>alert.evaluate(el=>({h:el.getBoundingClientRect().height,
      position:getComputedStyle(el).position,background:getComputedStyle(el).backgroundColor}));
    assert.equal(await alert.textContent(),"");
    const initial=await box();
    if(process.env.HR_ALERT_BASELINE==="1") assert(initial.h>=24);
    else assert.deepEqual(initial,{h:1,position:"absolute",background:"rgba(0, 0, 0, 0)"});
    console.log("Empty auth alert:",JSON.stringify(initial));
    if(snapshots) await modal.screenshot({path:join(snapshots,process.env.HR_ALERT_BASELINE==="1"?"HRmeet-auth-before.png":"HRmeet-auth-after.png")});
    await modal.getByRole("button", { name: "Войти по телефону", exact: true }).click();
    const phone=modal.getByRole("textbox",{name:"Номер телефона",exact:true});
    await phone.fill("00");
    await modal.getByRole("button",{name:"Получить код",exact:true}).click();
    assert.match(await alert.textContent(),/Введите 10 цифр/);
    await focus(g,phone);
    assert((await phone.getAttribute("aria-describedby")).includes(await alert.getAttribute("id")));
    assert((await box()).h>=24);
    if(snapshots&&process.env.HR_ALERT_BASELINE!=="1") await modal.screenshot({path:join(snapshots,"HRmeet-auth-real-error.png")});
    await phone.fill("000");
    assert.equal(await alert.textContent(),"");
    if(process.env.HR_ALERT_BASELINE!=="1") assert.equal((await box()).h,1);
    console.log("Auth alert: real error rendered and linked; clears on edit");
    await g.keyboard.press("Escape");
    await chooseTheme(g,"light");
    await g.setViewportSize(narrow);
  }

  // Keyboard navigation runs against the now-published vacancy.
    await check("K04","SPA: фокус заголовка; Назад возвращает точную ссылку",async()=>{
      await goto(g,base,"");
      await keyboard(g,g.getByRole("navigation",{name:"Основная навигация"}).getByRole("button",{name:"Вакансии",exact:true}));
      await focus(g,g.getByRole("heading",{level:1,name:"Поиск вакансий"}));
      const link=g.locator('a[data-route-link="'+vacancyPath+'"]').first();
      await keyboard(g,link);
      await focus(g,g.getByRole("heading",{level:1,name:title}));
      await g.goBack();
      await focus(g,link);
    });

  await check("F03","Мастер резюме: объявление шага, ошибки, отдельный предпросмотр",async()=>{
    await goto(c,base,"#/resume/new");
    const next=c.locator(".wizFoot [type=submit]");
    const titleField=c.locator("[name=title]");
    await keyboard(c,next);
    await focus(c,titleField);
    assert.equal(await titleField.getAttribute("aria-invalid"),"true");
    await titleField.fill("QA · Черновик");
    await keyboard(c,next);
    await focus(c,c.locator(".wizPanel h2"));
    await c.locator("[name=contact]").fill("не почта");
    await keyboard(c,next);
    await focus(c,c.locator("[name=contact]"));
    await c.getByRole("alert").filter({hasText:"Проверьте адрес электронной почты"}).waitFor();
    await shot(c,"04-resume-error-mobile-dark.png");
    await keyboard(c,c.locator(".wizTitle button"));
    await focus(c,c.getByRole("heading",{level:2,name:"Предпросмотр",exact:true}));
    await keyboard(c,c.getByRole("button",{name:"Вернуться к форме"}));
    await focus(c,c.locator(".wizPanel h2"));
  });
  const cv=(name)=>({key:crypto.randomUUID(),name:candidate,title:name,contact:"candidate@example.invalid",
    phone:"+70000000022",city:"Москва",format:"Удалённо",skills:"Excel",active:false,
    about:"Координирую работу распределённых команд",updated:Date.now()});
  const cvs=[cv(cvTitle),cv(secondTitle)];
  const current=await state(c,base);
  await post(c,base,"profile",{rev:current.rev,data:{...current.db,cvs}});
  await goto(c,base,"#/resumes");
  await c.reload();

  await check("F04","Резюме: названная карточка, HTML-эквивалент и русский читаемый PDF",async()=>{
    const card=c.locator(".cvcard").filter({hasText:cvTitle});
    const action=card.getByRole("button",{name:"Открыть резюме: "+cvTitle});
    await keyboard(c,action);
    const dialog=c.getByRole("dialog",{name:"Резюме",exact:true});
    await dialog.getByText("Координирую работу распределённых команд").waitFor();
    const [download]=await Promise.all([c.waitForEvent("download"),keyboard(c,dialog.getByRole("button",{name:"Скачать PDF"}))]);
    const file=join(temporary,"qa.pdf");
    await download.saveAs(file);
    const pdf=await readFile(file);
    assert(/\/Lang\s*\(ru\)/.test(pdf.toString("latin1")), "PDF must declare Russian language");
    assert.match(execFileSync("pdftotext",[file,"-"],{encoding:"utf8"}),new RegExp(cvTitle));
    await c.keyboard.press("Escape");
    await focus(c,action);
  });

  await check("K05","Меню профиля: переход внутри меню, вложенное подтверждение, Escape и восстановление",async()=>{
    await goto(c,base,"#/resumes");
    const menu=c.getByRole("button",{name:"Меню профиля"});
    await keyboard(c,menu);
    await c.keyboard.press("ArrowDown");
    const profile=c.locator(".drop").getByRole("button",{name:"Личные данные"});
    await keyboard(c,profile);
    const dialog=c.getByRole("dialog",{name:"Профиль",exact:true});
    await dialog.getByRole("textbox",{name:"Имя и фамилия"}).fill("Имя только для проверки");
    await c.keyboard.press("Escape");
    const alert=c.getByRole("alertdialog",{name:"Закрыть без сохранения?"});
    await focus(c,alert.getByRole("button",{name:"Отмена"}));
    await c.keyboard.press("Escape");
    await alert.waitFor({state:"detached"});
    await c.keyboard.press("Escape");
    await keyboard(c,c.getByRole("alertdialog").getByRole("button",{name:"Закрыть",exact:true}));
    await dialog.waitFor({state:"detached"});
    await focus(c,menu);
  });
  await goto(c,base,vacancyPath);
  const apply=c.locator(".decision .lime");
  await keyboard(c,apply);
  const dialog=c.getByRole("dialog",{name:"Отклик на вакансию"});
  const combo=dialog.getByRole("combobox",{name:"Резюме"});
  await check("F05","Отклик: клавишами выбрать другое резюме; первый Escape закрывает только список",async()=>{
    await keyboard(c,combo);
    assert.equal(await combo.getAttribute("aria-expanded"),"true");
    await dialog.getByRole("listbox",{name:"Резюме"}).waitFor();
    await c.keyboard.press("ArrowDown");
    await c.keyboard.press("Enter");
    assert.equal(await combo.getAttribute("aria-expanded"),"false");
    assert.match(await combo.innerText(),new RegExp(secondTitle));
    const valueId=await combo.getAttribute("aria-describedby");
    assert.equal(await c.evaluate(id=>document.getElementById(id).textContent,valueId),secondTitle);
    await keyboard(c,combo);
    await c.keyboard.press("Escape");
    assert.equal(await combo.getAttribute("aria-expanded"),"false");
    await dialog.waitFor();
    await focus(c,combo);
  });

  await check("F06","Мобильная форма на слабой сети: статус, сохранение письма, подтверждение и повтор",async()=>{
    const letter=dialog.getByRole("textbox",{name:/Сопроводительное письмо/});
    const send=dialog.getByRole("button",{name:"Откликнуться",exact:true});
    await letter.fill(sampleLetter);
    await c.context().setOffline(true);
    await dialog.getByRole("status").filter({hasText:"Нет связи"}).waitFor();
    assert(await send.isDisabled());
    await c.context().setOffline(false);
    await dialog.getByRole("status").filter({hasText:"Нет связи"}).waitFor({state:"detached"});
    await c.route("**/api/application", async route=>{
      await new Promise(resolve=>setTimeout(resolve,450));
      await route.abort("internetdisconnected");
    },{times:1});
    await dialog.locator("[name=confirmed]").check();
    await keyboard(c,send);
    await dialog.getByRole("status").filter({hasText:"Отправляем отклик"}).waitFor();
    await dialog.getByRole("alert").filter({hasText:"Письмо осталось в черновике"}).waitFor();
    assert.equal(await letter.inputValue(),sampleLetter);
    assert.equal(Object.keys((await state(c,base)).threads).length,0);
    await shot(c,"05-application-retry-mobile-dark.png");
    await keyboard(c,dialog.getByRole("button",{name:"Повторить отправку"}));
    await dialog.waitFor({state:"detached"});
    await c.getByRole("status").filter({hasText:"Отклик отправлен"}).waitFor();
  });
  const threads=Object.values((await state(c,base)).threads);
  const submitted=threads[0] || await post(c,base,"application",{
    action:"apply",job:published.id,cv:cvs[1].key,confirmed:true,thread:crypto.randomUUID(),
    revision:published.revision,letter:sampleLetter});
  await check("F07","Работодатель открывает резюме; даты просмотра, ответа и решения не смешаны",async()=>{
    await goto(e,base,"#/employer");
    await e.reload();
    const row=e.getByRole("button",{name:/Открыть резюме.*Илья Тестов/}).first();
    await keyboard(e,row);
    const review=e.getByRole("dialog",{name:"Резюме кандидата"});
    await review.getByText(secondTitle,{exact:true}).first().waitFor();
    await e.keyboard.press("Escape");
    await focus(e,row);
    await post(e,base,"application",{thread:submitted.thread,action:"message",text:"Спасибо за отклик. Уточните удобное время встречи."});
    await post(e,base,"application",{thread:submitted.thread,action:"invite",note:"Приглашаем обсудить работу на встрече."});
    await goto(c,base,"#/applications");
    await c.reload();
    await keyboard(c,c.locator(".timeline summary").first());
    const time=c.locator(".timeline").first();
    await time.getByText(/Просмотрен ·/).first().waitFor();
    await time.getByText(/Первый ответ/).first().waitFor();
    await time.getByText(/Решение · Приглашение/).waitFor();
  });

  // A test-only TOTP administrator. No real account or data.
  const db=new DatabaseSync(database);
  const login="qaadmin", password=randomBytes(24).toString("hex"), secret=randomBytes(20);
  db.prepare("INSERT INTO staff(login,role,salt,pw,secret) VALUES(?,?,?,?,?)")
    .run(...await enroll(login,"admin",password,key,secret));
  db.prepare("INSERT INTO reports VALUES(?,?,?)").run(published.id,"qa","Тестовая жалоба для проверки клавиатуры");
  db.close();
  await check("D01","Админка: пропуск, фокус раздела, именованный диалог модерации и отмена",async()=>{
    await goto(a,base,"admin/");
    const skip=a.getByRole("link",{name:"К содержанию"});
    await a.keyboard.press("Tab");
    await focus(a,skip);
    await a.keyboard.press("Enter");
    await focus(a,a.locator("#signin-title"));
    await a.locator("[name=login]").fill(login);
    await a.locator("[name=password]").fill(password);
    await a.locator("[name=code]").fill(totp(secret,Math.floor(Date.now()/30000)));
    await keyboard(a,a.getByRole("button",{name:"Войти",exact:true}));
    await focus(a,a.getByRole("heading",{name:"Обзор",level:1}));
    const nav=a.getByRole("navigation",{name:"Разделы модерации"});
    await keyboard(a,nav.getByRole("button",{name:/Жалобы/}));
    await focus(a,a.getByRole("heading",{name:"Жалобы",level:1}));
    const action=a.getByRole("button",{name:"Заблокировать вакансию"});
    await keyboard(a,action);
    const dlg=a.getByRole("dialog",{name:"Заблокировать вакансию"});
    await focus(a,dlg.getByRole("button",{name:"Отмена"}));
    assert(await a.locator("dialog").getAttribute("aria-describedby"));
    await shot(a,"06-admin-dialog-mobile-dark.png");
    await scan(a,"admin dialog mobile dark");
    await a.keyboard.press("Escape");
    await dlg.waitFor({state:"hidden"});
    await focus(a,action);
  });

  await check("L01","Оба лендинга: пропуск навигации и понятные подписанные состояния",async()=>{
    for(const path of ["rabota/","rabotodatelyam/"]) {
      await goto(g,base,path);
      await g.keyboard.press("Tab");
      await focus(g,g.getByRole("link",{name:"К содержанию"}));
      await g.keyboard.press("Enter");
      await focus(g,g.getByRole("main"));
      await g.getByRole("navigation",{name:"Разделы страницы"}).count();
      if(path==="rabota/"){
        await g.locator("input[name=q]").fill("совпадений нет xyz");
        await keyboard(g,g.getByRole("button",{name:"Найти",exact:true}));
        await focus(g,g.locator("#jobs-heading"));
        await g.getByRole("status").filter({hasText:"В подборке нет таких вакансий"}).waitFor();
        await keyboard(g,g.getByRole("button",{name:"Сбросить всё"}));
        await focus(g,g.locator("input[name=q]"));
      } else {
        const filter=g.getByRole("checkbox",{name:"Только с опытом бариста"});
        await filter.focus();
        await g.keyboard.press("Space");
        assert.equal(await g.locator("#total").textContent(),"2 из 3");
        assert.match(await g.locator("#poolTip").textContent(),/Ильи больше нет/);
      }
    }
  });

  await check("V01","Размер зоны, контраст фокуса и отсутствие перекрытия на 320 px",async()=>{
    await goto(g,base,"#/vacancies");
    await fit(g);
    const filter=g.getByRole("button",{name:/^Фильтры/}).first();
    await keyboard(g,filter);
    const modal=g.getByRole("dialog",{name:"Параметры поиска"});
    const box=modal.getByRole("checkbox").first();
    const rect=await box.boundingBox();
    assert(rect.width>=24 && rect.height>=24);
    await box.focus();
    assert(await box.evaluate(focusEnabled));
    await g.keyboard.press("Escape");
    const nav=g.getByRole("navigation",{name:"Основная навигация"});
    await nav.getByRole("button",{name:"Избранное",exact:true}).focus();
    assert(await nav.getByRole("button",{name:"Избранное",exact:true}).evaluate(focusEnabled));
    await goto(c,base,"#/applications");
    const action=c.locator(".application .timeline summary").first();
    await action.focus();
    await c.waitForFunction(focusEnabled,await action.elementHandle());
  });

  await check("V02","Уменьшение движения: без анимации и плавного скролла; контраст в forced colors",async()=>{
    await goto(g,base,"");
    assert.equal(await g.locator("html").evaluate(el=>getComputedStyle(el).scrollBehavior),"auto");
    assert.equal(await g.locator(".hero").evaluate(el=>getComputedStyle(el).animationName),"none");
    await g.emulateMedia({forcedColors:"active"});
    await g.keyboard.press("Tab");
    assert(await g.getByRole("link",{name:"К содержанию"}).evaluate(focusEnabled));
    await g.emulateMedia({forcedColors:"none"});
  });

  await check("V03","Reflow 320/640/1440 CSS px, малый доступный экран 320×480 в формах",async()=>{
    for(const [w,h] of [[320,480],[640,560],[1440,900]]){
      for(const [p,paths] of [[g,["","#/vacancies",vacancyPath,"#/login","rabota/","rabotodatelyam/"]],[c,["#/resume/new","#/resumes","#/applications"]],[e,["#/employer","#/employer/new/design"]],[a,["admin/"]]]){
        await p.setViewportSize({width:w,height:h});
        for(const path of paths){
          await goto(p,base,path);
          // The office editor is lazy loaded; wait for stable meaningful content.
          await p.locator("main:visible h1").first().waitFor();
          await fit(p);
        }
      }
    }
  });

  await check("X01","AX-дерево Chromium: landmarks, заголовок, видимость модального состояния",async()=>{
    await g.setViewportSize(narrow);
    await goto(g,base,"");
    await g.getByRole("heading",{level:1,name:"Найти работу"}).waitFor();
    const cdp=await g.context().newCDPSession(g);
    await cdp.send("Accessibility.enable");
    const ax=async()=> (await cdp.send("Accessibility.getFullAXTree")).nodes.filter(n=>!n.ignored);
    const tree=await ax();
    assert(tree.some(n=>n.role?.value==="main"));
    assert(tree.some(n=>n.role?.value==="heading" && n.name?.value==="Найти работу" &&
      n.properties?.some(x=>x.name==="level" && x.value.value===1)));
    await keyboard(g,g.locator(".homeFilter"));
    await g.getByRole("dialog",{name:"Параметры поиска"}).waitFor();
    const focusedTree=await ax();
    assert(focusedTree.some(n=>n.role?.value==="dialog" && n.name?.value==="Параметры поиска"));
    assert(!focusedTree.some(n=>n.role?.value==="navigation" && n.name?.value==="Основная навигация"));
    await cdp.detach();
    await g.keyboard.press("Escape");
  });

  await check("X02","Axe WCAG 2.2 AA и best practices на ключевых маршрутах в двух темах",async()=>{
    for(const [scheme,pos] of [["light",wide],["dark",narrow]]){
      for(const p of [g,c,e,a]){await p.setViewportSize(pos);await chooseTheme(p,scheme);}
      for(const [p,path,label] of [[g,"","home"],[g,"#/vacancies","search"],[g,vacancyPath,"vacancy"],[g,"#/login","login"],[g,"#/privacy","privacy policy"],[g,"rabota/","candidate landing"],[g,"rabotodatelyam/","employer landing"],[c,"#/resume/new","resume wizard"],[c,"#/resumes","resumes"],[c,"#/applications","applications"],[e,"#/employer","office"],[e,"#/employer/new/design","vacancy editor"],[a,"admin/","admin desk"]]){
        await goto(p,base,path);
        await p.locator("main:visible h1").first().waitFor();
        await scan(p,label+" "+scheme);
      }
      await goto(g,base,"");
      await keyboard(g,g.locator(".homeFilter"));
      await scan(g,"filters "+scheme);
      await g.keyboard.press("Escape");
    }
    assert.deepEqual(axis.filter(row=>row.violations.length).map(row=>[row.label,row.violations]),[]);
  });

  console.log("RESULT", new Set(checks).size, "/", 19, "checks;", axis.length, "axe scans");
  assert.deepEqual(issues,[]);
  assert.equal(new Set(checks).size,19);
} finally {
  if (!child.killed) child.kill();
  await browser?.close();
  await rm(temporary,{recursive:true,force:true});
}
