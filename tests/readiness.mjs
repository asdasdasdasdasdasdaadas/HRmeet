import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
const dir = await mkdtemp(join(tmpdir(),"hrmeet-ready-"));
const index = join(dir,"dist","index.html");
await mkdir(join(dir,"dist"));
await writeFile(index,"<html><head></head><body>Синтетическая сборка</body></html>");
const child = spawn(process.execPath,[resolve("server/main.mjs")],{
  cwd:dir,env:{HR_SANDBOX:"1",NODE_ENV:"test",HOST:"127.0.0.1",PORT:"0"},
});
try {
  const [line] = await once(child.stdout,"data",{signal:AbortSignal.timeout(6000)});
  const base="http://127.0.0.1:"+String(line).split(" ")[1];
  async function check(path,status,data) {
    const r=await fetch(base+"/api/"+path);
    assert.equal(r.status,status);
    assert.match(r.headers.get("x-request-id"),/^[0-9a-f-]{36}$/);
    assert.match(r.headers.get("cache-control"),/no-store/);
    const result=await r.json();
    assert.deepEqual(result,data);
    console.log("GET /api/"+path,status,JSON.stringify(result),"request ID present");
  }
  await check("ready",200,{ready:true});
  await rename(index,index+".held");
  await check("ready",503,{ready:false});
  await check("health",200,{ok:1});
  await rename(index+".held",index);
  await check("ready",200,{ready:true});
} finally {
  if(child.exitCode===null&&child.signalCode===null) {const exit=once(child,"exit");child.kill();await exit;}
  await rm(dir,{recursive:true,force:true});
}
