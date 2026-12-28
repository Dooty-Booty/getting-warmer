// Can a friend with an invite link reach the room when networks are awkward?
import {createRequire} from 'module';import {execSync} from 'child_process';import path from 'path';
const {chromium}=createRequire(path.join(execSync('npm root -g').toString().trim(),'x.js'))('playwright');
const U=process.argv[2]||'http://localhost:5178/';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const mk=async(allow)=>{const c=await b.newContext({viewport:{width:500,height:500}});if(allow)await c.routeWebSocket(/.*/,ws=>{if(allow.test(ws.url()))ws.connectToServer();else ws.close()});const p=await c.newPage();p.on('pageerror',e=>console.log('PAGEERR',e.message));return p};
const two=p=>p.waitForFunction(()=>document.querySelectorAll('.players li:not(.off)').length>=2,null,{timeout:30000}).then(()=>true,()=>false);
const run=async(name,ha,fa,mid)=>{try{
 const A=await mk(ha),B=await mk(fa);await A.goto(U);await A.fill('#name','Host');await A.click('#enter button');const code=await A.textContent('.code');
 if(mid)await mid(A,'before');
 await B.goto(U+'#'+code);await B.fill('#name','Friend');await B.click('#enter button');
 if(mid)await mid(A,'after',B);
 const [x,y]=await Promise.all([two(A),two(B)]);const pa=await A.textContent('.code'),pb=await B.textContent('.code');console.log(x&&y&&pa===pb?'PASS':'FAIL',name,'| host sees friend',x,'| friend sees host',y,'|',(await B.textContent('#toast'))||(await B.textContent('#status')));
}catch(e){console.log('ERR',name,e.message.split('\n')[0])}};
await Promise.all([
 run('normal'),
 run('host and friend share only one web-port relay',/emqx|shiftr/,/hivemq|shiftr/),
 run('host and friend share only one backup relay',/emqx|nos.lol/,/hivemq|nos.lol/),
 run('friend network allows only port 443',null,/^wss:\/\/[^:\/]+(:443)?(\/|$)/),
 run('only nostr relays',/nos\.lol|primal|offchain/,/nos\.lol|primal|offchain/),
 run('host page asleep while friend joins',null,null,async(A,w)=>{const s=A._cdp??=await A.context().newCDPSession(A);
   if(w==='before'){await A.waitForTimeout(3000);await A.context().setOffline(true);await s.send('Emulation.setScriptExecutionDisabled',{value:false});await s.send('Debugger.enable');await s.send('Debugger.pause')}
   else{await new Promise(r=>setTimeout(r,14000));await s.send('Debugger.resume');await s.send('Debugger.disable');await A.context().setOffline(false)}}),
]);
await b.close();
