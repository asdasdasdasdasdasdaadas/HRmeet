import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const before = process.env.HR_MAC_BASELINE === "1";
const directory = process.env.HR_QA_SCREENSHOTS && resolve(process.env.HR_QA_SCREENSHOTS);
if (directory) await mkdir(directory, { recursive: true });
const folder = await mkdtemp(join(tmpdir(), "hrmeet-ui-feedback-"));
const server = spawn(process.execPath, ["server/main.mjs"], {
  env: { HR_PHONE_LOGIN: "1", HR_SANDBOX:"1", NODE_ENV:"test", HOST:"127.0.0.1", PORT:"0", DB_FILE:join(folder,"sandbox.sqlite") },
  stdio:["ignore","pipe","inherit"],
});
let browser;
try {
  const [ready] = await once(server.stdout, "data", { signal: AbortSignal.timeout(8000) });
  const port = /HRmeet (\d+) SANDBOX/.exec(String(ready))?.[1];
  assert(port, String(ready));
  const base = "http://127.0.0.1:" + port + "/";
  browser = await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args:["--no-sandbox"],
  });
  const browserErrors = [];
  const context = await browser.newContext({ viewport:{width:1360,height:940}, colorScheme:"dark", reducedMotion:"reduce" });
  await context.addInitScript(() => localStorage.setItem("hrmeet-theme", "dark"));
  await context.route("**/*", (route) => route.request().url().startsWith(base) ? route.continue() : route.abort());
  const p = await context.newPage();
  p.setDefaultTimeout(9000);
  p.on("pageerror", e => browserErrors.push(e.message));
  const screenshot = async (locator, name) => {
    if (!directory) return;
    await locator.page().evaluate(() => document.fonts.ready);
    await locator.screenshot({path:join(directory,name),animations:"disabled"});
  };
  const measure = (node) => {
    const s = getComputedStyle(node);
    return { background:s.backgroundColor, foreground:s.color, opacity:+s.opacity,
      border:s.borderTopWidth, borderColor:s.borderTopColor, outline:s.outlineStyle,
      outlineWidth:s.outlineWidth, shadow:s.boxShadow, padding:parseFloat(s.paddingInlineStart),
      h:node.getBoundingClientRect().height };
  };

  await p.goto(base+"#/help");
  await p.getByRole("heading",{name:"Помощь",exact:true}).waitFor();
  const titles = p.locator(".support details > summary");
  assert.equal(await titles.count(), 8);
  const summary = await titles.first().evaluate(measure);
  const row = await p.locator(".support details").first().evaluate(measure);
  await screenshot(p.locator(".support"),"01-faq-dark.png");
  if (!before) {
    assert(summary.padding>=12);
    assert(row.h>=44&&row.h<=55, JSON.stringify(row));
  }
  const first = titles.first();
  await first.focus();
  await p.keyboard.press("Enter");
  assert.equal(await first.evaluate(e=>e.parentElement.open),true);
  assert(await first.locator("..").getByText("Выберите резюме",{exact:false}).isVisible());
  await p.keyboard.press("Space");
  assert.equal(await first.evaluate(e=>e.parentElement.open),false);
  await p.getByPlaceholder("Найти ответ").fill("скачать");
  assert.equal(await titles.count(),1);
  const privacyAnswer = await p.locator(".support details p").textContent();
  if (!before) assert.match(privacyAnswer,/копии в откликах HRmeet/);
  console.log("FAQ", JSON.stringify({row,summarized:summary,keyboard:true,search:true}));

  await p.goto(base+"#/login");
  await p.getByRole("button", { name: "Войти по телефону", exact: true }).click();
  const phone = p.getByRole("textbox",{name:"Номер телефона",exact:true});
  await phone.waitFor();
  const phoneDefault = await p.locator(".auth .tel").evaluate(measure);
  await p.getByRole("button",{name:"Работодатель",exact:true}).focus();
  await p.keyboard.press("Tab");
  assert(await phone.evaluate(e=>e===document.activeElement));
  const focusedPhone = await phone.evaluate(measure);
  const outer = await p.locator(".auth .tel").evaluate(measure);
  assert.equal(await phone.getAttribute("autocomplete"),"tel-national");
  await screenshot(p.locator(".auth form"),"02-phone-dark.png");
  if (!before) {
    assert.equal(focusedPhone.border,"0px");
    assert.equal(focusedPhone.outline,"none");
    assert.equal(focusedPhone.shadow,"none");
    assert.equal(outer.border,"2px");
    assert.equal(outer.shadow,"none");
    assert.notEqual(outer.borderColor,phoneDefault.borderColor);
  }
  await phone.fill("00");
  await p.getByRole("button",{name:"Получить код"}).click();
  assert.equal(await phone.getAttribute("aria-invalid"),"true");
  assert(await p.getByRole("alert").getByText("Введите 10 цифр",{exact:false}).isVisible());
  await phone.fill("+7 (000) 000-00-91");
  assert.equal(await phone.inputValue(),"0000000091");
  await p.getByRole("button",{name:"Получить код"}).click();
  await p.getByRole("heading",{name:"Введите код",exact:true}).waitFor();
  const pin = p.getByRole("textbox",{name:"Код подтверждения"});
  assert.equal(await pin.getAttribute("autocomplete"),"one-time-code");
  assert.equal(await pin.getAttribute("maxlength"),"6");
  assert.equal(await pin.getAttribute("placeholder"),"000000");
  assert(await pin.evaluate(e=>e===document.activeElement));
  const pinFocus = await pin.evaluate(measure);
  await screenshot(p.locator(".auth form"),"03-code-dark.png");
  if (!before) {
    assert.equal(pinFocus.outline,"none");
    assert.equal(pinFocus.shadow,"none");
    assert.equal(pinFocus.border,"2px");
  }
  await pin.pressSequentially("1234567");
  assert.equal(await pin.inputValue(),"123456");
  const code = /Демокод (\d{6})/.exec(await p.locator(".authInfo").textContent())?.[1];
  assert(code);
  await pin.fill(code);
  await p.getByRole("button",{name:"Продолжить"}).click();
  await p.getByRole("textbox",{name:"Имя и фамилия"}).fill("Учебный кандидат");
  await p.getByRole("button",{name:"Создать профиль",exact:true}).click();
  await p.waitForFunction(async()=>!!(await (await fetch("/api/state")).json()).uid);
  await p.waitForURL((url) => url.pathname === "/" && url.hash === "");
  console.log("AUTH", JSON.stringify({nativeAutofillAttributes:true,digits:6,focusedPhone,outer,pinFocus}));

  await p.goto(base+"#/resumes");
  const newResume = p.locator(".library .sectionTitle").getByRole("button",{name:"Создать резюме",exact:true});
  let stats = p.getByText("Мой поиск · 30 дней",{exact:true});
  await newResume.waitFor();
  assert.equal(await stats.count(), before?1:0);
  assert(await newResume.isEnabled());
  assert.equal(await newResume.locator("svg").count(),1);
  const darkCTA = await newResume.evaluate(measure);
  await screenshot(p.locator("main.wrap"),"05-resumes-dark.png");
  await p.getByRole("button",{name:"Светлая",exact:true}).click();
  const lightCTA = await newResume.evaluate(measure);
  await screenshot(p.locator("main.wrap"),"04-resumes-light.png");
  if (!before) {
    assert.equal(darkCTA.background, lightCTA.background);
    assert.equal(lightCTA.background, "rgb(213, 250, 67)");
    assert.equal(lightCTA.opacity,1);
    assert.equal(await p.getByRole("button",{name:"Личные данные"}).count(),1);
    assert.equal(await p.locator("main .privacyControls a").count(),1);
    await newResume.hover();
    assert.notEqual((await newResume.evaluate(measure)).background,lightCTA.background);
    await p.getByRole("button",{name:"Удалить аккаунт",exact:true}).focus();
    await p.keyboard.press("Tab");
    assert.equal(await newResume.evaluate(el=>el===document.activeElement),true);
    assert.equal((await newResume.evaluate(measure)).outline,"solid");
    const disabled = await newResume.evaluate(el=>{
      el.disabled=true;
      const style=getComputedStyle(el), result={opacity:+style.opacity,cursor:style.cursor};
      el.disabled=false;
      return result;
    });
    assert.deepEqual(disabled,{opacity:0.5,cursor:"not-allowed"});
  }
  await newResume.click();
  await p.waitForURL(/#\/resume\/new$/);
  await p.getByRole("heading",{name:"Создание резюме",exact:true}).first().waitFor();
  await p.goto(base+"#/applications");
  assert.equal(await p.getByText("Мой поиск · 30 дней",{exact:true}).count(),before?1:0);
  console.log("RESUMES",JSON.stringify({statsOnResumes:before,statsOnApplications:before,darkCTA,lightCTA,createRoute:true}));

  await p.goto(base+"#/resumes");
  await p.setViewportSize({width:390,height:900});
  // Retain the user-selected theme after the mobile reflow.
  await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+1);
  await screenshot(p.locator("main.wrap"),"06-resumes-mobile.png");
  assert.deepEqual(browserErrors,[]);
  console.log(before?"Exact previous ZIP reproduced all five observations.":"All five feedback checks passed.");
} finally {
  await browser?.close();
  if(server.exitCode===null&&server.signalCode===null){
    const ended=once(server,"exit"); server.kill(); await ended;
  }
  await rm(folder,{recursive:true,force:true});
}
