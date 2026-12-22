const {spawn}=require('node:child_process');
const {chromium}=require('playwright-core');
const path=require('node:path');
const fs=require('node:fs');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const out=process.env.HR_QA_SCREENSHOTS&&path.resolve(process.env.HR_QA_SCREENSHOTS);
if(out)fs.mkdirSync(out,{recursive:true});
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'hrmeet-key-layout-'));
const settle=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const press=async (p,k)=>{await p.keyboard.press(k);await settle(p)};
async function open(page,l){await l.focus();await press(page,'Enter')}
async function tab(page,l){await l.waitFor();await l.focus();await press(page,'Shift+Tab');await press(page,'Tab');assert(await l.evaluate(e=>document.activeElement===e))}
async function capture(page,label){if(!out)return;await page.screenshot({path:path.join(out,label+'.png'),animations:'disabled',caret:'hide'})}
async function scan(page,label,max,each){for(let i=0;i<max;i++){await press(page,label);if(await each(i))return true}return false}
const rects=loc=>loc.evaluate(el=>{
 const r=el.getBoundingClientRect(),s=getComputedStyle(el);const x=r.left+r.width/2,y=r.top+r.height/2;
 const hit=document.elementFromPoint(x,y);
 const c=el.closest('.strip > .shortcuts,.jobTabs,.regionList,.filterScroll');
 const box=c?.getBoundingClientRect();
 const arrow=[...(el.closest('.strip')?.querySelectorAll('button.slide')||[])].some(a=>{
  const b=a.getBoundingClientRect();return b.right>r.left+0.5&&b.left<r.right-0.5&&b.bottom>r.top+0.5&&b.top<r.bottom-0.5;
 });
 return {active:document.activeElement===el,visible:hit&&el.contains(hit),style:s.outlineStyle,width:s.outlineWidth,offset:s.outlineOffset,
  y:Math.round(r.top),bottom:Math.round(r.bottom),clip:box?[Math.round(box.top),Math.round(box.top+c.clientHeight),Math.round(box.left),Math.round(box.left+c.clientWidth)]:null,
  inside:!box||r.left>=box.left-1&&r.right<=box.left+c.clientWidth+1&&r.top>=box.top-1&&r.bottom<=box.top+c.clientHeight+1,arrow,scroll:document.documentElement.scrollWidth-innerWidth,paint:hit?.closest('.chatPanel,header,.overlay,nav')?.className};
});
const validate=async (loc,desc,negativeOffset=-2)=>{
 const detail=await rects(loc);
 console.log(desc,JSON.stringify(detail));
 assert(detail.active&&detail.inside&&detail.visible&&!detail.arrow&&detail.scroll<=1,JSON.stringify(detail));
 assert.deepEqual([detail.style,detail.width,detail.offset],['solid','2px',negativeOffset+'px']);
};
const cases=[[390,844,'light',false,'01'],[1280,860,'dark',false,'02'],[320,510,'dark',false,'03'],[1280,860,'dark',true,'04'],[390,844,'light',true,'05']];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'/usr/bin/chromium'),headless:true});
 try {
 for(const served of ['build']){
  const app=process.cwd();
  const server=spawn(process.execPath,['server/main.mjs'],{cwd:app,env:{NODE_ENV:'test',HR_SANDBOX:'1',HOST:'127.0.0.1',PORT:'0',DB_FILE:path.join(tmp,served+'.sqlite')},stdio:['ignore','pipe','inherit']});
  try {
   const [msg]=await once(server.stdout,'data',{signal:AbortSignal.timeout(6000)});
   const port=/HRmeet (\d+) SANDBOX/.exec(String(msg))?.[1];assert(port);
   const base='http://127.0.0.1:'+port+'/';
   for(const [w,h,theme,employer,n] of cases){
    const mobile=w<=420;
    const p=await browser.newPage({viewport:{width:w,height:h},colorScheme:theme,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
    const id=[served,employer?'employer':'candidate',w,h,theme].join('-');
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    try{
     p.setDefaultTimeout(5000);
     await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
     const post=async(name,data)=>{
      const r=await p.request.post(base+'api/'+name,{headers:{'X-HRmeet':'1'},data});
      assert.equal(r.status(),200,await r.text());return r.json();
     };
     assert((await post('register',{email:'check'+n+'@example.org',password:require('node:crypto').randomUUID(),employer,name:'Проверка Интерфейса',organization:employer?'Демо компания':undefined})).ok);
     if(!employer){
      await p.goto(base+'#/resumes');
      const create=p.locator('.library .sectionTitle').getByRole('button',{name:'Создать резюме',exact:true});await create.waitFor();
      const fab=p.getByRole('button',{name:'Открыть чаты',exact:true});
      const panel=p.locator('.chatPanel');
      await open(p,fab);await panel.waitFor();
      // An unobstructed toolbar action must not collapse chat.
      if(w>320){
       const menu=p.getByRole('button',{name:'Меню профиля',exact:true});
       await menu.focus();await settle(p);
       assert.equal(await panel.count(),1);
      }
      await p.locator('.chatFab').focus();
      const found=await scan(p,'Shift+Tab',36,async i=>{
       if(!await create.evaluate(e=>document.activeElement===e))return false;
       await panel.waitFor({state:'detached'});
       const d=await rects(create);
       console.log('chat-keyboard',id,i+1,JSON.stringify(d));
       assert(d.active&&d.visible&&d.style==='solid'&&await panel.count()===0);
       await capture(p,id+'-resume-focus');
       return true;
      });
      assert(found);
      await press(p,'Enter');
      await p.getByRole('heading',{name:'Создание резюме',exact:true}).first().waitFor();
      await p.goto(base+'#/resumes');
      await open(p,fab);await panel.waitFor();
      const searchBox=p.getByRole('searchbox',{name:'Поиск диалогов'});
      await searchBox.focus();
      await settle(p);
      assert(await searchBox.evaluate(e=>document.activeElement===e));
      await press(p,'Escape');
      await panel.waitFor({state:'detached'});
      await p.waitForFunction(()=>document.querySelector('.chatFab')===document.activeElement);
      assert(await fab.evaluate(e=>document.activeElement===e));

      await p.goto(base+'#/vacancies');
      const strip=p.locator('.searchOptions > .shortcuts');
      await strip.waitFor();
      const chips=strip.getByRole('button');
      await tab(p,chips.first());
      for(let i=0;i<await chips.count();i++){
       if(i)await press(p,'Tab');
       const el=chips.nth(i);
       await validate(el,'quick-filter '+id+' '+await el.innerText());
       if(/Частичная занятость/.test(await el.innerText())||(!mobile&&/Удалённо/.test(await el.innerText()))) await capture(p,id+'-quick-'+i);
      }
      await p.goto(base);
      const region=p.getByRole('button',{name:/^Регион поиска/}).first();
      await open(p,region);
      const cities=p.getByRole('dialog',{name:'Город или регион'});
      const q=cities.getByRole('textbox',{name:'Поиск региона'});await q.waitFor();
      const kazan=cities.getByRole('button',{name:'Казань',exact:true});
      const got=await scan(p,'Tab',12,async()=>kazan.evaluate(e=>document.activeElement===e));
      assert(got);
      await validate(kazan,'city-scroll '+id);
      await capture(p,id+'-city');
      await press(p,'Escape');
      assert(await region.evaluate(e=>document.activeElement===e));

      await p.goto(base);
      await open(p,p.locator('.homeFilter'));
      const filters=p.getByRole('dialog',{name:'Параметры поиска'});await filters.waitFor();
      const tenure=filters.getByRole('button',{name:'Занятость',exact:true});
      assert(await scan(p,'Tab',25,async()=>tenure.evaluate(e=>document.activeElement===e)));
      await validate(tenure,'filter-scroll '+id);
      await capture(p,id+'-filters');
      await press(p,'Escape');
      assert(await p.locator('.homeFilter').evaluate(e=>document.activeElement===e));
     }else{
      await p.goto(base+'#/employer');
      await open(p,p.getByRole('navigation',{name:'Кабинет работодателя'}).getByRole('button',{name:'Вакансии',exact:true}));
      const sorter=p.getByRole('combobox',{name:'Сортировка вакансий'});
      await sorter.focus();await press(p,'Tab');
      const states=p.locator('.jobTabs > button');
      for(let k=0;k<await states.count();k++){
       if(k)await press(p,'Tab');
       await validate(states.nth(k),'employer-tab '+id+' '+(await states.nth(k).innerText()).replace('\n',' '),-4);
       if(k===0)await capture(p,id+'-status-tabs');
      }
      await open(p,sorter);
      const popup=p.getByRole('listbox',{name:'Сортировка вакансий'});
      await popup.waitFor();await press(p,'End');await press(p,'Escape');assert(await sorter.evaluate(e=>document.activeElement===e));
     }
     assert.deepEqual(errors,[]);
     console.log('PASS',id);
    }finally{await p.close()}
   }
  }finally{
    server.kill();
    if(server.exitCode===null&&server.signalCode===null)await once(server,'exit');
  }
 }
 }finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(err=>{console.error(err);process.exitCode=1});


