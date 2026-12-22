// Read-only UI checks for the local sandbox after seed-ratings.mjs.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const base = 'http://127.0.0.1:3000/';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
  for(const width of [1440,390,320]){
    const p = await browser.newPage({viewport:{width,height:820},colorScheme:width===390?'light':'dark'});
    p.setDefaultTimeout(3500);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await p.goto(base+'#/vacancies');
    const count=async n=>p.getByRole('heading',{name:'Вакансии '+n,exact:true}).waitFor();
    const btn=name=>p.getByRole('button',{name,exact:true});
    await count(22);
    const mobile=width<700;
    const open=async()=>{if(mobile) await btn('Фильтры').click()};
    const check=async n=>mobile?btn('Показать ('+n+')').waitFor():count(n);
    const controls=p.locator('.reputationFilters:visible');
    const set=(label,n)=>controls.getByRole('combobox',{name:label,exact:true}).selectOption(String(n));
    const rating=n=>set('Рейтинг работодателя',n), polite=n=>set('Индекс вежливости',n);
    await open();
    await rating(4); await check(11);
    await polite(80); await check(7);
    assert(await controls.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await rating(0); await check(10);
    await rating(5); await check(0);
    await rating(4); await check(7);
    if(mobile)await btn('Показать (7)').click();
    await count(7);
    if(mobile){
      await open(); await polite(40); await check(11);
      await p.keyboard.press('Escape'); await count(7);
    }
    await btn('Рейтинг от 4,0').click(); await count(10);
    await btn('Вежливость от 80%').click(); await count(22);
    await open(); await rating(4.8); await polite(100); await check(4);
    if(mobile)await btn('Показать (4)').click();
    await btn('Сбросить фильтры').click(); await count(22);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(errors,[]);
    await p.close();
    console.log(width,'OK');
  }
}finally{await browser.close()}
