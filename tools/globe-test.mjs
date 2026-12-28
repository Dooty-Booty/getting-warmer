// Solo room: date-line countries, tapping the globe, wrong room code.
import {createRequire} from 'module';import {execSync} from 'child_process';import path from 'path';
const {chromium}=createRequire(path.join(execSync('npm root -g').toString().trim(),'x.js'))('playwright');
const out=process.argv[2],U='http://localhost:5178/';
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const ctx=await b.newContext({viewport:{width:1000,height:760}});
const bad=async()=>{const p=await ctx.newPage();await p.goto(U);await p.fill('#name','Al');await p.fill('#code','qqxqz');await p.click('#byCode button');
 console.log(await p.waitForFunction(()=>!document.querySelector('#toast').hidden&&document.querySelector('#toast').textContent,null,{timeout:30000}).then(h=>h.jsonValue(),()=>'FAIL no error shown'));await p.close()};
const solo=async()=>{const p=await ctx.newPage();p.on('pageerror',e=>console.log('PAGEERR',e.message));await p.goto(U);await p.fill('#name','Al');await p.click('#enter button');await p.click('#start');await p.waitForSelector('#q');
 for(const n of ['Fiji','Kiribati','Tuvalu','New Zealand','USA','Russia']){await p.fill('#q',n);await p.press('#q','Enter');await p.waitForTimeout(300)}
 await p.waitForTimeout(2500);await p.screenshot({path:out+'/g1.png'});
 await p.fill('#q','Fiji');await p.press('#q','Enter');console.log(await p.textContent('#toast'));
 await p.mouse.click(330,420);await p.waitForTimeout(400);console.log('tapped label:',await p.textContent('#tag'));
 const g=p.locator('#reveal');await g.click();await p.waitForSelector('body[data-view=end]');await p.waitForTimeout(2000);await p.screenshot({path:out+'/g2.png'});console.log('revealed',await p.textContent('.win'))};
// emailed link, opened by two friends at the same moment while nobody is in the room
const link=async()=>{const c=[...Array(5)].map(()=>'ABCDEFGH'[Math.random()*8|0]).join(''),ps=[];
 for(const n of ['Ann','Ben']){const p=await(await b.newContext({viewport:{width:900,height:700}})).newPage();await p.goto(U+'#'+c);await p.fill('#name',n);ps.push(p)}
 await Promise.all(ps.map(p=>p.click('#enter button')));
 for(const p of ps)console.log(await p.waitForFunction(()=>document.querySelectorAll('.players li').length===2,null,{timeout:30000}).then(()=>'PASS both in empty-link room',()=>'FAIL link room'));
 await ps[0].screenshot({path:out+'/g3.png'});
 await ps[0].context().route('**mail.google.com/**',r=>r.fulfill({body:'ok'}));
 const [m]=await Promise.all([ps[0].context().waitForEvent('page'),ps[0].click('#mail')]);const u=decodeURIComponent(m.url());console.log(u.includes('?room='+c)?'PASS email has link':'FAIL email '+u)};
await Promise.all([bad(),solo(),link()]);await b.close();
