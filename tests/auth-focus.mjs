import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp, mkdir, rm} from "node:fs/promises";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {chromium} from "playwright-core";

// Checks the server-served build, with a temporary local DB only. Never sends SMS.
const out = process.env.HR_QA_SCREENSHOTS && resolve(process.env.HR_QA_SCREENSHOTS);
if (out) await mkdir(out,{recursive:true});
const old = process.env.HR_FOCUS_ORIGINAL === "1";
const quick = process.env.HR_FOCUS_QUICK === "1";
const folder = await mkdtemp(join(tmpdir(),"hrmeet-focus-"));
let browser;
const errors = [];
let scenarios = 0, checks = 0;
const style = el => {
  const view = e => {
    const s = getComputedStyle(e);
    return {border:s.borderTopWidth,color:s.borderTopColor,outline:s.outlineStyle,shadow:s.boxShadow};
  };
  return {active:document.activeElement===el,child:view(el),outer:view(el.closest(".tel") || el),
    fits:document.documentElement.scrollWidth <= innerWidth+1};
};
async function check(p, input, kind, event, file, inactiveColor) {
  const s = await input.evaluate(style);
  assert(s.active && s.fits,JSON.stringify({kind,event,s}));
  if (out && file) {
    await p.evaluate(()=>document.fonts.ready);
    await p.screenshot({path:join(out,file+".png"), animations:"disabled", caret:"hide"});
  }
  if(file) console.log(file, JSON.stringify(s));
  if (old) {
    assert.equal(s.child.outline,"solid");
    assert.notEqual(s.child.shadow,"none");
  } else {
    assert.equal(s.child.outline,"none");
    assert.equal(s.child.shadow,"none");
    if (kind==="phone") assert.equal(s.child.border,"0px");
    assert.equal(s.outer.outline,"none");
    assert.equal(s.outer.shadow,"none");
    assert.equal(s.outer.border,"2px");
    assert.notEqual(s.outer.color,inactiveColor);
  }
  checks++;
}
async function run(dark,employer,mobile,forced=false) {
  const dir=await mkdtemp(join(folder,"case-"));
  const server=spawn(process.execPath,["server/main.mjs"],{env:{HR_PHONE_LOGIN: "1", HR_SANDBOX:"1",NODE_ENV:"test",HOST:"127.0.0.1",PORT:"0",DB_FILE:join(dir,"sandbox.sqlite")},stdio:["ignore","pipe","inherit"]});
  let context;
  try {
    const [ready] = await once(server.stdout,"data",{signal:AbortSignal.timeout(9000)});
    const port=/HRmeet (\d+) SANDBOX/.exec(String(ready))?.[1];
    assert(port);
    const base="http://127.0.0.1:"+port+"/";
    const role=employer?"employer":"candidate", theme=dark?"dark":"light";
    const name=role+"-"+theme+"-"+(mobile?"mobile":"desktop")+(forced?"-forced":"");
    context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1707,height:983},
      colorScheme:theme,forcedColors:forced?"active":"none",reducedMotion:"reduce",isMobile:mobile,hasTouch:mobile});
    await context.addInitScript(v=>localStorage.setItem("hrmeet-theme",v),theme);
    await context.route("**/*",route=>route.request().url().startsWith(base)?route.continue():route.abort());
    const p=await context.newPage();
    p.setDefaultTimeout(6000);
    p.on("pageerror", e=>errors.push(e.message));
    // Reproduce "Вернуться в кабинет" in the reported screen using a dummy account.
    const post=async(path,data)=>{
      const state=await (await p.request.get(base+"api/state")).json();
      const r=await p.request.post(base+"api/"+path,{headers:{"X-HRmeet":"1"},data:{uid:state.uid,...data}});
      assert.equal(r.status(),200,await r.text());
      return r.json();
    };
    const challenge=await post("code",{phone:"70000000021",employer:false});
    assert((await post("verify",{id:challenge.id,pin:challenge.code,name:"Пример Тестов"})).ok);
    await p.goto(base+"#/login"+(employer?"/employer":""));
    await p.getByRole("button",{name:"Вернуться в кабинет",exact:true}).waitFor();
    if (employer) {
      await p.getByRole("heading", {name:"Кабинет работодателя", level:1}).waitFor();
      assert.equal(await p.locator(".accessModes [aria-pressed=true]").textContent(),"Вход");
    } else assert.equal(await p.getByRole("button",{name:"Ищу работу",exact:true}).getAttribute("aria-pressed"),"true");
    await p.getByRole("button", { name: "Войти по телефону", exact: true }).click();
    const phone=p.getByRole("textbox",{name:"Номер телефона",exact:true});
    const roleButton=employer ? p.locator(".authBrand a") : p.getByRole("button",{name:"Работодатель",exact:true});
    await roleButton.focus();
    const resting=(await phone.evaluate(style)).outer.color;
    await p.keyboard.press("Tab");
    await check(p,phone,"phone","Tab",name+"-phone",resting);
    await p.keyboard.press("Shift+Tab");
    assert(await roleButton.evaluate(e=>document.activeElement===e&&getComputedStyle(e).outlineStyle==="solid"));
    if(mobile) await phone.tap(); else await phone.click();
    await check(p,phone,"phone","pointer",null,resting);
    if(!quick) {
      await p.locator(".auth .tel").click({position:{x:19,y:23}});
      await check(p,phone,"phone","prefix",null,resting);
      await phone.fill("22");
      await p.getByRole("button",{name:"Получить код",exact:true}).click();
      await p.getByRole("alert").getByText("Введите 10 цифр",{exact:false}).waitFor();
      await p.waitForFunction(()=>document.activeElement?.type==="tel");
      assert.equal(await phone.getAttribute('aria-invalid'),'true');
      await check(p,phone,"phone","error",null,resting);
    }
    await phone.fill("+7 (000) 000-00-98");
    assert.equal(await phone.inputValue(),"0000000098");
    await p.getByRole("button",{name:"Получить код",exact:true}).click();
    const pin=p.getByRole("textbox",{name:"Код подтверждения"});
    await pin.waitFor();
    assert.equal(await pin.getAttribute("maxlength"),"6");
    assert.equal(await pin.getAttribute("autocomplete"),"one-time-code");
    await check(p,pin,"pin","autofocus",name+"-code");
    await p.keyboard.press("Shift+Tab");
    const restingPin=(await pin.evaluate(style)).outer.color;
    await p.keyboard.press("Tab");
    await check(p,pin,"pin","Tab",null,restingPin);
    await p.keyboard.press("Shift+Tab");
    if(mobile) await pin.tap(); else await pin.click();
    await check(p,pin,"pin","pointer",null,restingPin);
    await p.getByRole("button",{name:/Изменить номер/}).click();
    await p.waitForFunction(()=>document.activeElement?.type==="tel");
    await check(p,phone,"phone","return",null,resting);
    console.log("PASS",name);
    scenarios++;
  } finally {
    await context?.close();
    server.kill();
    if(server.exitCode===null && server.signalCode===null) await once(server,"exit");
  }
}
try {
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});
  console.log("Chromium",browser.version());
  if(quick) await run(true,true,false);
  else {
    for(const dark of [true,false]) for(const employer of [true,false]) for(const mobile of [false,true]) await run(dark,employer,mobile);
    await run(true,true,false,true);
    await run(false,false,false,true);
  }
  assert.deepEqual(errors,[]);
  console.log("OK",scenarios,"scenarios",checks,"focused states");
} finally {
  await browser?.close();
  await rm(folder,{recursive:true,force:true});
}
