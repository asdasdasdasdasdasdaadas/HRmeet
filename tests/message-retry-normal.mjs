import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {randomUUID} from "node:crypto";

const dir=await mkdtemp(join(tmpdir(),"hrmeet-message-retry-"));
const proc=spawn(process.execPath,["server/main.mjs"],{env:{HR_PHONE_LOGIN: "1", HR_SANDBOX:"1",NODE_ENV:"test",HOST:"127.0.0.1",PORT:"0",DB_FILE:join(dir,"test.sqlite")},stdio:["ignore","pipe","inherit"]});

try {
  const [line]=await once(proc.stdout,"data",{signal:AbortSignal.timeout(6000)});
  const addr="http://127.0.0.1:"+String(line).match(/HRmeet (\d+)/)[1]+"/api/";
  async function signIn(phone, employer){
    let cookie,uid;
    const req=async (path,body)=>{
      const r=await fetch(addr+path,{method:body?"POST":"GET",headers:{
        "Content-Type":"application/json","X-HRmeet":"1",...(cookie?{Cookie:cookie}:{}),
      },body:body?JSON.stringify({...body,uid}):undefined});
      const data=await r.json();
      assert.equal(r.status,200,JSON.stringify(data));
      if(r.headers.get("set-cookie"))cookie=r.headers.get("set-cookie").split(";")[0];
      return data;
    };
    const x=await req("code",{phone,employer});
    await req("verify",{id:x.id,pin:x.code,name:employer?"Редактор Тестовый":"Соискатель Тестовый",organization:employer?"Тестовая редакция":undefined});
    uid=(await req("state")).uid;
    assert(uid);
    return req;
  }
  const recruiter=await signIn("70000000021",true);
  const candidate=await signIn("70000000022",false);
  const vacancy=await recruiter("jobs",{job:{
    company:"Тестовая редакция",position:randomUUID(),title:"Редактор",city:"Владивосток",format:"В офисе",
    exp:"1–3 года",min:120,max:155,days:2,contract:"Трудовой договор",test:"Без тестового",
    task:"Редактировать тексты и проверять факты",skills:"Русский язык",
    passport:{base:120000,bonus:35000,trial:0,schedule:"Пн–пт, 10:00–19:00",overtime:"Нет",stages:2,places:1,reason:"Новый отдел"},
  }});
  const old=await candidate("state");
  const cv={key:randomUUID(),name:"Соискатель Тестовый",title:"Редактор",city:"Владивосток",skills:"Русский язык",format:"В офисе",contact:"candidate@example.invalid",updated:Date.now()};
  await candidate("profile",{rev:old.rev,data:{...old.db,cvs:[cv]}});
  const listed=(await candidate("state")).listings.find(job=>job.id===vacancy.id);
  assert(listed);
  const thread=randomUUID();
  await candidate("application",{action:"apply",job:vacancy.id,thread,cv:cv.key,letter:"",confirmed:true,blind:false,revision:listed.revision});
  const normalMessage={action:"message",thread,operationId:randomUUID(),text:"Добрый день! Подскажите график встречи."};
  await candidate("application",normalMessage);
  await candidate("application",normalMessage);
  for(const req of [candidate,recruiter]){
    const messages=(await req("state")).threads[thread].messages;
    assert.equal(messages.length,1);
    assert.equal(messages[0].text,normalMessage.text);
    assert.equal(messages[0].operation,undefined);
  }
  console.log("Message retry: one message in both legitimate views; internal replay token omitted.");
}finally{
  proc.kill();
  if(proc.exitCode===null&&proc.signalCode===null)await once(proc,"exit");
  await rm(dir,{recursive:true,force:true});
}

