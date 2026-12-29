import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
const width=Number(process.argv[2]||1366),height=Number(process.argv[3]||768),evidence=process.argv[4]?resolve(process.argv[4]):null;
const profile=await mkdtemp(join(tmpdir(),'aveliza-f56a9-'));
const binary=process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'/usr/bin/google-chrome';
const browser=spawn(binary,['--headless=new','--disable-background-networking','--disable-sync','--no-first-run','--proxy-server=http://127.0.0.1:9','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const until=async f=>{let last;for(let i=0;i<200;i++){try{const v=await f();if(v)return v}catch(e){last=e}await delay(100)}throw last||Error('timeout')};let socket;
try{
 const port=await until(async()=>(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((ok,fail)=>{socket.addEventListener('open',ok,{once:true});socket.addEventListener('error',fail,{once:true})});
 let id=0;const wait=new Map();const cdp=(method,params={})=>new Promise((ok,fail)=>{const n=++id;wait.set(n,{ok,fail});socket.send(JSON.stringify({id:n,method,params}))});socket.addEventListener('message',({data})=>{const m=JSON.parse(data);if(m.id&&wait.has(m.id)){const p=wait.get(m.id);wait.delete(m.id);m.error?p.fail(Error(m.error.message)):p.ok(m.result)}});
 await cdp('Runtime.enable');await cdp('Page.enable');await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await cdp('Page.navigate',{url:'http://127.0.0.1:4186/'});
 const evaluate=async(fn,...args)=>{const r=await cdp('Runtime.evaluate',{expression:`(${fn.toString()})(...${JSON.stringify(args)})`,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 await until(()=>evaluate(()=>document.body.textContent.includes('Programación QA recuperada')&&document.body.textContent.includes('Asignadas 25')));
 if(evidence)await mkdir(evidence,{recursive:true});
 for(const [tab,name] of [['Compras','compras'],['Grilla de Ventas','grilla'],['Asignación de Pedidos','asignacion'],['Pesadas','pesadas']]){
  await evaluate(tab=>{const b=[...document.querySelectorAll('nav button')].find(x=>x.textContent.trim()===tab);if(!b)throw Error('tab');b.click();window.scrollTo(0,0)},tab);await delay(150);
  assert.equal(await evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'horizontal page overflow '+tab);
  if(evidence){const shot=await cdp('Page.captureScreenshot',{format:'png'});await writeFile(join(evidence,name+'-'+width+'.png'),Buffer.from(shot.data,'base64'));}
 }
 console.log('F56A9_VIEWS_PASS '+width+'x'+height);
}finally{if(socket)socket.close();browser.kill();}
