import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
const child=spawn(process.execPath,['server/main.mjs'],{env:{...process.env,PORT:'0',HOST:'127.0.0.1',HR_SANDBOX:'1',DB_FILE:':memory:'}})
const origin='http://127.0.0.1:'+String((await once(child.stdout,'data'))[0]).split(' ')[1]
const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']})
try{for(const [k,width,colorScheme,path] of [['desktop',1440,'light','/'],['phone',390,'light','/'],['night',1440,'dark','/'],['ops',1280,'dark','/admin/'],['candidate',1366,'light','/rabota/'],['company',1366,'light','/rabotodatelyam/'],['small',320,'dark','/'],['tablet',768,'light','/']]){
const p=await b.newPage({viewport:{width,height:width>500?960:844},colorScheme,reducedMotion:'reduce'})
p.on('pageerror',console.error)
p.on('response',r=>{if(r.status()>=400&&r.status()!==401)console.error(r.status(),r.url())})
await p.goto(origin+path);await p.waitForTimeout(500);await p.evaluate(()=>document.fonts.ready)
console.log(k,await p.evaluate(()=>[document.documentElement.scrollWidth,document.title]))
await p.screenshot({path:'work/'+k+'.png'});await p.close()
}}finally{await b.close();child.kill()}
