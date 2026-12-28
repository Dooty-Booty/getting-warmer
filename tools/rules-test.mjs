// Winner goes first, guess timer, five-player limit.
import {createRequire} from 'module';import {execSync} from 'child_process';import path from 'path';
const {chromium}=createRequire(path.join(execSync('npm root -g').toString().trim(),'x.js'))('playwright');
const out=process.argv[2],U=process.argv[3]||'http://localhost:5178/';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const ok=(c,t)=>console.log(c?'PASS':'FAIL',t);
const mk=async(n,url,big)=>{const p=await(await b.newContext({viewport:big?{width:390,height:800}:{width:320,height:320}})).newPage();p.on('pageerror',e=>console.log('PAGEERR',e.message));await p.goto(url);await p.fill('#name',n);await p.click('#enter button');return p};
const st=p=>p.evaluate(()=>JSON.parse(sessionStorage.room).S), id=p=>p.evaluate(()=>JSON.parse(sessionStorage.pid));
const until=async(p,f,t=25000)=>{const e=Date.now()+t;for(;;){const s=await st(p).catch(()=>null);if(s&&f(s))return s;if(Date.now()>e)return null;await p.waitForTimeout(150)}};
const A=await mk('Ann',U,true);const code=await A.textContent('.code'),L=U+'?room='+code;
const rest=await Promise.all(['Ben','Cat','Dan','Eve'].map(n=>mk(n,L)));const all=[A,...rest];
ok(await until(A,s=>s.players.filter(p=>p.on).length===5),'five players fit');
const F=await mk('Flo',L);ok(await F.waitForFunction(()=>document.querySelector('#toast').textContent.includes('is full'),null,{timeout:20000}).then(()=>true,()=>false),'sixth is told the room is full');await F.close();
await A.click('[data-set=secs][data-v="10"]');ok(await until(rest[0],s=>s.set.secs===10),'time setting reaches friends');await A.screenshot({path:out+'/r1.png'});
await A.click('#start');const ids=await Promise.all(all.map(id));
let s=await until(A,s=>s.ph==='play');const t0=Date.now(),first=s.turn;s=await until(A,s=>s.turn!==first,16000);const dt=(Date.now()-t0)/1000;ok(s&&dt>8&&dt<13,'10s timer passes the turn, took '+dt.toFixed(1)+'s');
// the second player misses, so the winner is the third: not who would start by simple rotation
const m=all[ids.indexOf(s.turn)],mt=s.turn;await until(m,x=>x.turn===mt);const k=Number(Buffer.from(s.sec,'base64').toString())%1000003/4999;await m.fill('#q',k===28?'Peru':'Brazil');await m.press('#q','Enter');s=await until(A,x=>x.turn!==mt);
const w=all[ids.indexOf(s.turn)],secret=Number(Buffer.from(s.sec,'base64').toString())%1000003/4999;
const name=(await (await fetch(U+'data/world.json')).json()).countries[secret].n;
await until(w,x=>x.turn===s.turn);await w.fill('#q',name);await w.press('#q','Enter');
s=await until(A,s=>s.ph==='end');ok(s?.win===ids[all.indexOf(w)],'winner recorded');await A.waitForTimeout(500);console.log(await A.textContent('.win p'));
await A.click('[data-set=secs][data-v="0"]');await A.click('#start');s=await until(A,x=>x.ph==='play'&&x.rd===2);ok(s.turn===s.players.find(p=>p.pts===1).id,'winner goes first next round');
await A.waitForTimeout(300);ok(!/\d+s\)/.test(await A.textContent('#status')),'no limit shows no countdown');
await b.close();
