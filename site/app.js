import {connect} from './net.js?v=4';
import {makeGlobe} from './globe.js?v=4';
const $=id=>document.getElementById(id), body=document.body, side=$('side'), q=$('q');
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const store=(s,k,v)=>{try{if(v===undefined)return JSON.parse(s.getItem(k));s.setItem(k,JSON.stringify(v))}catch{return null}};
const rid=()=>[...crypto.getRandomValues(new Uint8Array(6))].map(x=>x.toString(36).padStart(2,'0')).join('');

const world=await fetch('data/world.json?v=4').then(r=>r.json()).catch(()=>null);
if(!world){$('status').textContent='Could not load the map. Check your connection and refresh.';throw Error('no map')}
const C=world.countries, N=C.length, KM=new Uint16Array(Uint8Array.from(atob(world.km),c=>c.charCodeAt()).buffer);
const flag=c=>`<img class="f" src="flags/${C[c].a}.svg" alt="">`;

// ---------- heat ----------
const heat=d=>Math.max(0,1-Math.pow(d/14000,.6));
const mix=(stops,t)=>{let i=0;while(i<stops.length-2&&t>stops[i+1][0])i++;const [a,x]=stops[i],[b,y]=stops[i+1],k=Math.max(0,Math.min(1,(t-a)/(b-a)));return 'rgb('+[0,2,4].map(o=>Math.round(parseInt(x.substr(o,2),16)*(1-k)+parseInt(y.substr(o,2),16)*k)).join()+')'};
const hot=d=>d===0?'#a80f1c':mix([[0,'fff3d6'],[.4,'ffd08a'],[.62,'ff9f5a'],[.8,'f2603a'],[1,'cc1f22']],heat(d));
const sky=d=>mix([[0,'c4e3f5'],[.3,'f7ecc4'],[.6,'ffc983'],[.85,'ff8f5c'],[1,'f4604a']],heat(d));
const far=d=>d===0?'Neighbour':d.toLocaleString()+' km';

// ---------- my session ----------
const me=store(sessionStorage,'pid')||rid(); store(sessionStorage,'pid',me);
let name=store(localStorage,'name')||'', muted=!!store(localStorage,'muted');
let code='', net=null, S=null, online=0, heardHost=0, joinedAt=0, leftUntil=0;
const isHost=()=>S&&S.host===me, P=id=>S.players.find(p=>p.id===id), nm=id=>id===me?'You':P(id)?.n||'Someone';
// The secret travels inside the shared state so any phone can take over as host. Lightly scrambled, not real secrecy.
const hide=c=>btoa(String(c*4999+Math.floor(Math.random()*1e6)*1000003)), secret=()=>S.sec?Number(atob(S.sec))%1000003/4999:null;

// ---------- host: the one device that runs the rules ----------
const COLORS=['#2463c9','#8a2fb0','#0c7a72','#c22a5b','#8a5a00','#4b5563','#5b3fd1','#a3390c'];
let seen={}, deadline=0, sentAt=0;
const MAX=5, TIMES=[10,20,40,60,0], secs=()=>S?.set.secs??40; // 0 = no limit
const live=()=>S.players.filter(p=>p.on);
function change(f){f();S.v++;push();render()}
function push(){if(!net)return;sentAt=Date.now();net.send({t:'st',from:me,left:left(),s:S})}
const left=()=>S?.turn&&secs()?Math.max(0,Math.round((deadline-Date.now())/1000)):0;
function after(id,ok){const n=S.players.length,i=S.players.findIndex(p=>p.id===id);for(let k=1;k<=n;k++){const p=S.players[(i+k+n)%n];if(p.on&&ok(p))return p.id}return null}
function nextTurn(){S.turn=S.set.turns?after(S.turn||S.picker,p=>p.id!==S.picker):null;deadline=Date.now()+secs()*1000}
// Opens the guessing: last round's winner goes first. If nobody won, the first go passes along.
function kickoff(){
  const w=S.lead; S.turn=null;
  if(S.set.turns)S.turn=w&&P(w)?.on&&w!==S.picker?w:after(w||S.picker,p=>p.id!==S.picker);
  S.starter=S.turn||S.starter; deadline=Date.now()+secs()*1000;
}
function begin(){S.lead=S.win||(S.starter?after(S.starter,()=>true):null);S.g=[];S.win=null;S.rd++;S.turn=null;S.sec=null;
  if(S.set.pick==='player'&&live().length>1){S.picker=S.lastPick?after(S.lastPick,()=>true):S.host;S.lastPick=S.picker;S.ph='pick'}
  else{S.picker=null;S.sec=hide(fresh());S.ph='play';kickoff()}}
// Random picks: every country is equally likely, except the last 10, which have to wait.
// Each device remembers those 10, so a new room does not start by repeating them.
const REST=10, played=()=>[].concat(S?.used||store(localStorage,'used')||[]).filter(c=>Number.isInteger(c)&&c>=0&&c<N).slice(-REST);
function fresh(){
  const old=played(), deck=C.map((_,i)=>i).filter(i=>!old.includes(i)), c=deck[Math.floor(Math.random()*deck.length)];
  S.used=[...old,c].slice(-REST); store(localStorage,'used',S.used); return c}
function rule(from,m){
  if(!P(from))return;
  const ok=Number.isInteger(m.c)&&m.c>=0&&m.c<N;
  if(m.a==='start'&&(S.ph==='lobby'||S.ph==='end'))change(begin);
  else if(m.a==='set'&&from===S.host&&(S.ph==='lobby'||S.ph==='end'))change(()=>{if(m.k==='pick')S.set.pick=m.v==='player'?'player':'random';if(m.k==='turns')S.set.turns=!!m.v;if(m.k==='secs'&&TIMES.includes(m.v))S.set.secs=m.v});
  else if(m.a==='pick'&&S.ph==='pick'&&from===S.picker&&(ok||m.c===-1))change(()=>{S.sec=hide(ok?m.c:fresh());S.ph='play';kickoff()});
  else if(m.a==='guess'&&ok&&S.ph==='play'&&from!==S.picker&&(!S.turn||S.turn===from)&&!S.g.some(x=>x.c===m.c))change(()=>{
    const a=secret();S.g.push({c:m.c,p:from,d:KM[a*N+m.c]});
    if(m.c===a){S.ph='end';S.win=from;P(from).pts++;S.turn=null}else if(S.turn)nextTurn()});
  else if(m.a==='skip'&&S.ph==='play'&&S.turn===from)change(nextTurn);
  else if(m.a==='reveal'&&S.ph==='play'&&(from===S.host||from===S.picker))change(()=>{S.ph='end';S.turn=null});
}
function hello(id,n){
  if(typeof id!=='string'||!/^\w{6,20}$/.test(id))return;
  n=String(n||'Player').trim().slice(0,16)||'Player'; seen[id]=Date.now(); const p=P(id);
  if(!p?.on&&live().length>=MAX){net?.send({t:'full',from:me,to:id});return}
  if(p){if(!p.on||p.n!==n)change(()=>{p.on=true;p.n=n});return}
  const old=S.players.find(x=>!x.on&&x.n.toLowerCase()===n.toLowerCase());   // same friend, new tab: keep their points
  if(old){change(()=>{S=JSON.parse(JSON.stringify(S).replaceAll(old.id,id));P(id).on=true});return}
  if(S.players.length>=MAX)S.players.splice(S.players.findIndex(x=>!x.on),1); // a new friend takes an empty seat
  change(()=>S.players.push({id,n,k:COLORS[S.players.length%COLORS.length],pts:0,on:true}));
}
function gone(id){const p=P(id);if(!p||!p.on)return;change(()=>{p.on=false;
  if(S.ph==='pick'&&S.picker===id)begin();else if(S.turn===id)nextTurn()})}

// ---------- everyone ----------
const newer=(a,b)=>a.e!==b.e?a.e>b.e:a.host===b.host?a.v>=b.v:a.host<b.host;
function onMessage(m){
  if(m.t==='st'&&m.s&&Array.isArray(m.s.players)){
    if(S&&!newer(m.s,S)){if(isHost()&&m.from!==me)push();return}
    const changed=!S||S.v!==m.s.v||S.e!==m.s.e; heardHost=Date.now(); leftUntil=Date.now()+(m.left||0)*1000;
    S=m.s; if(isHost()){deadline=leftUntil;for(const p of S.players)seen[p.id]=Date.now()}
    if(!P(me)?.on&&!isHost())net.send({t:'hi',from:me,n:name});
    if(changed){store(localStorage,'used',played());render()}
  }else if(m.t==='full'&&m.to===me&&S&&m.from===S.host&&!P(me)?.on){const c=code;leave();toast(`Room ${c} is full. Up to ${MAX} people can play.`);
  }else if(isHost()){
    if(m.t==='hi')hello(m.from,m.n);
    if(m.t==='act'){seen[m.from]=Date.now();rule(m.from,m)}
    if(m.t==='bye')gone(m.from);
  }
}
const act=m=>{if(isHost())rule(me,m);else if(!online)toast('Reconnecting. Try again in a second.');else net.send({...m,t:'act',from:me})};
let hiAt=0, tick=Date.now(), hidAt=0;
function woke(){heardHost=Date.now();hiAt=0;for(const k in seen)seen[k]=Date.now();net?.wake()}
setInterval(()=>{
  const now=Date.now(), slept=now-tick>8000; tick=now;
  if(!net)return; if(slept)woke();
  if(isHost()){
    seen[me]=now;
    for(const p of live())if(p.id!==me&&now-(seen[p.id]||0)>20000)gone(p.id);
    if(S.ph==='play'&&S.turn&&secs()&&now>deadline)change(nextTurn);
    if(now-sentAt>3000)push();
  }else{
    if(now-hiAt>4000&&online){hiAt=now;net.send({t:'hi',from:me,n:name})}
    if(S&&online){ // host vanished: next friend in line takes over
      const rank=live().filter(p=>p.id!==S.host).findIndex(p=>p.id===me);
      if(rank>=0&&now-heardHost>13000+rank*5000){const old=S.host;S.e++;S.host=me;deadline=now+secs()*1000;for(const p of S.players)seen[p.id]=now;gone(old);push()}
    }
    // an emailed link always works: if nobody is there yet, the first to open it opens the room
    if(!S&&viaLink&&online&&now-heardHost>7000){S=newRoom(0);push();render()}
    else if(!S&&now-joinedAt>(viaLink&&online?30000:14000)){const c=code;leave();toast(online?`Nobody is in room ${c}. Check the code or make a new room.`:'Could not reach the game servers. Check your internet or try another Wi-Fi.')}
  }
  clock();
},1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)hidAt=Date.now();else if(Date.now()-hidAt>10000){tick=Date.now();woke()}});

// A room made with the button outranks one opened from a link, so when both exist the original wins.
const newRoom=e=>({e,v:1,host:me,ph:'lobby',rd:0,set:{pick:'random',turns:true,secs:40},players:[{id:me,n:name,k:COLORS[0],pts:0,on:true}],g:[],picker:null,turn:null,sec:null,win:null});
let viaLink=false;
async function enter(c,create,link){
  code=c; joinedAt=heardHost=Date.now(); online=0; seen={}; hiAt=0; shown=null; store(localStorage,'name',name); history.replaceState(null,'','?room='+c);
  const saved=store(sessionStorage,'room'); S=saved&&saved.code===c?saved.S:null;
  viaLink=!!link; if(create)S=newRoom(100);
  if(isHost()){deadline=Date.now()+secs()*1000;for(const p of S.players)seen[p.id]=Date.now()}
  render(); net=await connect(c,onMessage,n=>{const was=online;online=n;if(n&&!was){heardHost=Date.now();if(isHost())push();else{hiAt=Date.now();net?.send({t:'hi',from:me,n:name})}}clock()});
}
function leave(){
  if(net){const n=net;net=null;
    const next=isHost()&&live().find(p=>p.id!==me);
    const last=next?(P(me).on=false,S.e++,S.host=next.id,S.turn===me&&(S.turn=after(me,p=>p.id!==S.picker)),{t:'st',from:me,left:secs(),s:S}):{t:'bye',from:me};
    n.send(last).finally(()=>setTimeout(()=>n.close(),800))}
  S=null;code='';store(sessionStorage,'room',null);history.replaceState(null,'',location.pathname);render();
}

// ---------- screens ----------
const globe=makeGlobe($('globe'),C);
let shown=null, warm='';
const players=()=>`<ul class="players">${S.players.map(p=>`<li class="${p.on?'':'off'} ${S.turn===p.id?'turn':''}"><i style="background:${esc(p.k)}">${esc(p.n[0].toUpperCase())}</i><span>${esc(p.n)}${p.id===me?' (you)':''}</span><small>${p.on?(S.ph!=='lobby'&&p.id===S.picker?(S.ph==='pick'?'picking':'picked'):p.pts+' pt'+(p.pts===1?'':'s')):'away'}</small></li>`).join('')}</ul>`;
const guesses=()=>S.g.length?`<ol class="guesses">${[...S.g].sort((a,b)=>(b.c===secretIfOver())-(a.c===secretIfOver())||a.d-b.d).map(x=>{const f=x.c===secretIfOver();return `<li>${flag(x.c)}<b>${esc(C[x.c].n)}</b><em style="background:${f?'#14873d':hot(x.d)};color:${f||heat(x.d)>.88?'#fff':'#1d1420'}">${f?'Found':far(x.d)}</em><small>${esc(nm(x.p))}</small></li>`}).join('')}</ol>`:'';
const secretIfOver=()=>S.ph==='end'?secret():-1;
const seg=(k,opts)=>`<div class="seg">${opts.map(([v,t])=>`<button data-set="${k}" data-v="${v}" aria-pressed="${(k==='secs'?secs():S.set[k])===v}" ${isHost()?'':'disabled'}>${t}</button>`).join('')}</div>`;
const rules=()=>`<div><h3>Who picks the country?</h3>${seg('pick',[['random','Random'],['player','A player']])}</div><div><h3>How do you guess?</h3>${seg('turns',[[false,'Anyone, any time'],[true,'Take turns']])}</div>${S.set.turns?`<div><h3>Time for each guess</h3>${seg('secs',TIMES.map(t=>[t,t?t+'s':'No limit']))}</div>`:''}${isHost()?'':`<p class="soft">${esc(P(S.host)?.n||'The host')} chooses the settings.</p>`}`;
const needTwo=()=>S.set.pick==='player'&&live().length<2;
const startBtn=t=>`<button id="start" ${needTwo()?'disabled':''}>${t}</button>${needTwo()?'<p class="soft">A player can only pick once a friend has joined. Random works on your own.</p>':''}`;

function render(){
  const view=!code?'home':!S?'joining':S.ph; body.dataset.view=view;
  $('room').hidden=$('leave').hidden=!code; $('room').textContent='Invite '+code;
  if(code&&S)store(sessionStorage,'room',{code,S});
  const pick=view==='pick'&&S.picker===me, guess=view==='play'&&S.picker!==me;
  $('bar').hidden=!pick&&!guess; $('go').textContent=pick?'Choose':'Guess';
  q.placeholder=pick?'Pick the secret country':'Type a country';
  if(!pick&&!guess)clearBox();
  globe.spin(view==='home'||view==='joining'||view==='lobby');
  if(view==='home')home();
  else if(view==='joining')side.innerHTML=`<h2>Finding room ${esc(code)}</h2><p class="soft">This takes a few seconds.</p>`;
  else{
    const top=side.scrollTop;
    side.innerHTML=view==='lobby'?`<div><p class="soft">Room code</p><p class="code">${esc(code)}</p></div><div class="two"><button id="mail">Invite by email</button><button id="invite" class="alt">Share link</button></div>${players()}${rules()}${startBtn('Start')}`
     :view==='pick'?`<h2>${pick?'Pick a country for them to find':esc(P(S.picker)?.n)+' is picking a country'}</h2>${pick?'<p class="soft">Type it, or tap it on the globe. Only you will see it.</p><button id="anyc">Pick one for me</button>':''}${players()}`
     :view==='play'?`${S.picker===me?`<div class="win">${flag(secret())}<h2>${esc(C[secret()].n)}</h2><p class="soft">Your secret country. Watch them look for it.</p></div>`:''}${players()}${guesses()||'<p class="soft">No guesses yet. Start anywhere: each one shows how far away the secret country is.</p>'}${S.turn===me?'<button id="skip" class="plain">Skip my turn</button>':''}${isHost()||S.picker===me?`<button id="reveal" class="plain">${S.picker===me?'Show the answer':'Give up and show the answer'}</button>`:''}`
     :`<div class="win">${flag(secret())}<h2>${esc(C[secret()].n)}</h2><p>${S.win?`<b>${esc(nm(S.win))}</b> found it on guess ${S.g.length}.`:'Nobody found it this time.'}${S.win&&S.set.turns?` ${S.win===me?'You go':esc(nm(S.win))+' goes'} first next round.`:''}</p></div>${startBtn('Next round')}${players()}${guesses()}${rules()}`;
    side.scrollTop=shown&&shown.ph===view?top:0;
    effects(view,pick);
  }
  clock();
}
function effects(view,pick){
  const key=S.rd+':'+S.g.length, list=S.g.map(x=>({c:x.c,color:hot(x.d)})), prev=shown;
  if(view==='end')list.push({c:secret(),color:'#14873d'});
  if(view==='play'&&S.picker===me)list.push({c:secret(),color:'#14873d'});
  globe.paint(list,pick);
  const best=S.g.length?Math.min(...S.g.map(x=>x.d)):null;
  body.style.setProperty('--bg',view==='end'?'#9fdcae':best===null||view==='lobby'||view==='pick'?'#c4e3f5':sky(best));
  const same=prev&&prev.key===key&&prev.ph===view; shown={key,ph:view};
  if(same)return;
  $('toast').hidden=true;
  const x=S.g.at(-1);
  if(view==='end'){const c=secret();globe.label(c,C[c].n);globe.fly(c);if(prev&&prev.ph!=='end'){S.win?(sound([523,659,784,1047]),confetti()):sound([330,262])}}
  else if(view==='play'&&x){
    const before=S.g.slice(0,-1), b=before.length?Math.min(...before.map(o=>o.d)):Infinity;
    warm=`${nm(x.p)} guessed ${C[x.c].n}. ${x.d===0?'It’s a neighbour!':b===Infinity?far(x.d)+' away.':x.d<b?'Warmer!':x.d===b?'Just as close.':'Colder.'}`;
    globe.label(x.c,`${C[x.c].n}: ${far(x.d)}`);globe.fly(x.c);
    if(prev)sound([220+heat(x.d)*520]);
  }else{warm='';globe.label(null);if(prev&&view==='play')sound([392,523])}
}
function clock(){
  let t='';
  if(!code)t='';
  else if(!online&&Date.now()-joinedAt>4000)t='Reconnecting…';
  else if(S){
    const s=S.turn?isHost()?left():Math.max(0,Math.round((leftUntil-Date.now())/1000)):0;
    if(S.ph==='play'){
      if(S.turn)t=(S.turn===me?'Your turn':nm(S.turn)+'’s turn')+(secs()?` (${s}s)`:'')+`. ${warm}`;
      else t=warm||(S.picker===me?'They’re guessing now.':'The secret country is set. Go!');
    }else if(S.ph==='lobby')t=live().length>1?`${live().length} of ${MAX} players here`:'Waiting for friends. Keep this page open.';
  }
  if($('status').textContent!==t)$('status').textContent=t;
  $('go').disabled=!!(S&&S.ph==='play'&&S.turn&&S.turn!==me);
}
const urlCode=()=>(new URLSearchParams(location.search).get('room')||location.hash.slice(1)).trim().toUpperCase();
function home(){
  const inv=urlCode(), ok=/^[A-Z]{5}$/.test(inv);
  globe.paint([],false);globe.label(null);body.style.setProperty('--bg','#c4e3f5');warm='';
  side.innerHTML=`<h2>${ok?'You’re invited to room '+inv:'Find the secret country with your friends'}</h2><p class="soft">Guess a country. The closer it is, the redder it gets.</p>
  <form id="enter"><label>Your name<input id="name" type="text" maxlength="16" autocomplete="nickname" value="${esc(name)}"></label><button name="b" value="${ok?'join':'make'}">${ok?'Join the game':'Make a room'}</button></form>
  <form id="byCode" class="or"><p>${ok?'Have a different code?':'Joining a friend? Type their room code, don’t make a new room.'}</p><input id="code" type="text" maxlength="5" aria-label="Room code" placeholder="Room code" autocomplete="off"><button>Join</button></form>`;
}
addEventListener('hashchange',()=>{if(!code)render()});
const getName=()=>{name=$('name').value.trim().slice(0,16);if(!name){toast('Type your name first.');$('name').focus()}return name};
side.addEventListener('submit',e=>{
  e.preventDefault(); if(!getName())return; const inv=urlCode();
  if(e.target.id==='byCode'){const c=$('code').value.trim().toUpperCase();if(!/^[A-Z]{5}$/.test(c))return toast('Room codes are 5 letters.');enter(c)}
  else if(/^[A-Z]{5}$/.test(inv))enter(inv,false,true);
  else enter([...crypto.getRandomValues(new Uint8Array(5))].map(x=>'ABCDEFGHJKLMNPQRSTUVWXYZ'[x%24]).join(''),true);
});
const link=()=>location.origin+location.pathname+'?room='+code;
function mail(){ // phones open their mail app; computers open a ready-written Gmail message
  const su=encodeURIComponent('Play Getting Warmer with me'), t=encodeURIComponent(`Come guess the secret country with me!\n\nOpen this link, type your name and press Join the game:\n${link()}\n\nIf it asks for a room code, type ${code}.\nNothing to install and no account needed.`);
  if(matchMedia('(pointer:coarse)').matches)location.href=`mailto:?subject=${su}&body=${t}`;
  else if(!open(`https://mail.google.com/mail/?view=cm&fs=1&su=${su}&body=${t}`,'_blank'))toast('Your browser blocked the email window. Use Share link instead.');
}
async function invite(){
  const url=link();
  if(navigator.share&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({title:'Getting Warmer',text:'Play with me. Room '+code,url})}catch{}return}
  try{await navigator.clipboard.writeText(url);toast('Invite link copied. Send it to your friends.')}catch{toast('Share this link: '+url)}
}
side.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.set)act({a:'set',k:b.dataset.set,v:b.dataset.set==='secs'?+b.dataset.v:b.dataset.v==='true'?true:b.dataset.v==='false'?false:b.dataset.v});
  if(b.id==='start')act({a:'start'});if(b.id==='invite')invite();if(b.id==='mail')mail();if(b.id==='anyc')act({a:'pick',c:-1});
  if(b.id==='skip')act({a:'skip'});if(b.id==='reveal')act({a:'reveal'})});
$('room').onclick=invite;$('leave').onclick=leave;
const snd=()=>{$('sound').innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/>${muted?'<path d="m17 9 5 6m0-6-5 6"/>':'<path d="M17 9q2 3 0 6m3-9q4 6 0 12"/>'}</svg>`;$('sound').setAttribute('aria-label',muted?'Turn sound on':'Turn sound off')};snd();
$('sound').onclick=()=>{muted=!muted;store(localStorage,'muted',muted);snd()};
let toastT;function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>$('toast').hidden=true,4500)}
let ac;function sound(notes){if(muted)return;try{ac??=new AudioContext();ac.resume();notes.forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.12;o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+.35);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.36)})}catch{}}
function confetti(){for(let i=0;i<60;i++){const b=document.createElement('div');b.className='bit';b.style.cssText=`left:${Math.random()*100}vw;background:${['#f2503b','#ffc983','#fff','#14873d','#2f7fb8'][i%5]};--x:${Math.random()*160-80}px;--a:${Math.random()*1000}deg;animation-delay:${Math.random()*.6}s`;body.append(b);setTimeout(()=>b.remove(),3800)}}

// ---------- country box ----------
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\bst\b/g,'saint').replace(/&/g,'and').replace(/[^a-z ]/g,'').replace(/\s+/g,' ').trim();
const NAMES=C.flatMap((c,i)=>[c.n,...c.k].map((n,j)=>({i,n:norm(n),j})));
function typo(a,b){ // edit distance, comparing against the start of longer names
  let row=[...Array(b.length+1).keys()];
  for(let i=1;i<=a.length;i++){let d=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const t=row[j];row[j]=Math.min(t+1,row[j-1]+1,d+(a[i-1]!==b[j-1]));d=t}}
  return Math.min(row[b.length],...row.slice(Math.max(1,a.length-1),a.length+2).map(x=>x+.5));
}
function find(s){
  s=norm(s); if(!s)return [];
  const score=o=>o.n===s?0:o.n.startsWith(s)?1:o.n.split(' ').some(w=>w.startsWith(s))?2:s.length>3?3+typo(s,o.n):99;
  const best=new Map(); for(const o of NAMES){const k=score(o)+o.j*.01;if(k<=3+Math.max(1.5,s.length*.35)&&k<(best.get(o.i)??99))best.set(o.i,k)}
  const l=[...best].sort((a,b)=>a[1]-b[1]); return l.filter(x=>x[1]<3||l[0][1]>=3).slice(0,6).map(x=>x[0]);
}
let opts=[], sel=0;
function drawOpts(){
  const l=$('sugg'); l.hidden=!opts.length; q.setAttribute('aria-expanded',!!opts.length);
  l.innerHTML=opts.map((c,i)=>`<li role="option" id="o${i}" data-c="${c}" aria-selected="${i===sel}">${flag(c)}${esc(C[c].n)}</li>`).join('');
  opts.length?q.setAttribute('aria-activedescendant','o'+sel):q.removeAttribute('aria-activedescendant');
  const exact=opts.length&&norm(C[opts[0]].n)===norm(q.value); $('flag').hidden=!exact; if(exact)$('flag').src=`flags/${C[opts[0]].a}.svg`;
}
function clearBox(){q.value='';opts=[];sel=0;drawOpts()}
function submit(c){
  if(!S)return;
  if(S.ph==='pick'){act({a:'pick',c});return clearBox()}
  if(S.turn&&S.turn!==me)return toast('Wait for your turn.');
  if(S.g.some(x=>x.c===c)){toast(C[c].n+' was already guessed.');return clearBox()}
  act({a:'guess',c}); clearBox();
}
q.addEventListener('input',()=>{opts=find(q.value);sel=0;drawOpts()});
q.addEventListener('keydown',e=>{if(e.key==='Escape'){opts=[];drawOpts()}if(!opts.length||!/^Arrow(Up|Down)$/.test(e.key))return;e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+opts.length)%opts.length;drawOpts()});
$('bar').addEventListener('submit',e=>{e.preventDefault();if(!opts.length)opts=find(q.value);if(opts.length)submit(opts[sel]);else if(q.value.trim())toast('No country called “'+q.value.trim()+'”.');q.focus()});
$('sugg').addEventListener('pointerdown',e=>{const l=e.target.closest('li');if(l){e.preventDefault();submit(+l.dataset.c)}});
globe.onTap=c=>{
  if(!S)return;
  if(S.ph==='pick'&&S.picker===me){q.value=C[c].n;opts=[c];sel=0;drawOpts();globe.label(c,C[c].n)}
  else{const x=S.g.find(o=>o.c===c);if(x)globe.label(c,`${C[c].n}: ${S.ph==='end'&&c===secret()?'found':far(x.d)}`)}
};

const back=store(sessionStorage,'room'); // a refresh drops you back in your room
if(back&&name&&back.code===urlCode())enter(back.code);else render();
