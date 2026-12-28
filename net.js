// Room messaging over free public relays. Every message goes to all of them and duplicates
// are dropped, so two friends only need ONE relay in common. The last four use port 443,
// the normal web port, because many school, work and phone networks block the others.
// Messages are encrypted with a key made from the room code.
import {schnorr} from './vendor/schnorr.js';
const MQTT=[['wss://broker.emqx.io:8084/mqtt'],['wss://broker.hivemq.com:8884/mqtt'],['wss://test.mosquitto.org:8081/mqtt'],
  ['wss://public.cloud.shiftr.io/mqtt',{username:'public',password:'public'}]];
const NOSTR=['wss://nos.lol','wss://relay.primal.net','wss://offchain.pub'], KIND=24817; // 2xxxx = never stored
const enc=new TextEncoder(), dec=new TextDecoder();
const sha=s=>crypto.subtle.digest('SHA-256',enc.encode(s));
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const to64=b=>{let s='';for(const x of b)s+=String.fromCharCode(x);return btoa(s)}, from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt());

export async function connect(code,onMessage,onOnline){
  const topic='getting-warmer/v1/'+hex(await sha('topic:'+code)).slice(0,32);
  const key=await crypto.subtle.importKey('raw',await sha('key:'+code),'AES-GCM',false,['encrypt','decrypt']);
  const seen=new Set(), ready=new Set(); let closed=false;
  const up=l=>{if(!closed&&!ready.has(l)){ready.add(l);onOnline(ready.size)}}, down=l=>{if(ready.delete(l)&&!closed)onOnline(ready.size)};
  async function receive(buf){
    if(closed||buf.length<13||buf.length>60000)return;
    const iv=buf.slice(0,12), id=hex(iv);
    if(seen.has(id))return; seen.add(id);
    if(seen.size>600)seen.delete(seen.values().next().value);
    let m; try{m=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,buf.slice(12))))}catch{return}
    if(!closed&&m&&typeof m==='object')onMessage(m);
  }
  const mqttLink=([url,opt])=>{
    const c=mqtt.connect(url,{reconnectPeriod:2000,connectTimeout:10000,keepalive:30,queueQoSZero:false,...opt});
    const l={send:b=>c.publish(topic,mqtt.Buffer?mqtt.Buffer.from(b):b,{qos:0}),wake:()=>c.stream?.destroy?.(),end:()=>c.end()};
    c.on('connect',()=>c.subscribe(topic,{qos:0},err=>{if(!err)up(l)}));
    c.on('close',()=>down(l)); c.on('error',()=>{}); c.on('message',(_,b)=>receive(new Uint8Array(b)));
    return l;
  };
  const sk=schnorr.utils.randomPrivateKey(), pk=hex(schnorr.getPublicKey(sk));
  let lastEvent=null; // the same signed event goes to every relay of this kind
  const event=async b=>{
    const e={pubkey:pk,created_at:Math.floor(Date.now()/1000),kind:KIND,tags:[['t',topic]],content:to64(b)};
    const h=await sha(JSON.stringify([0,e.pubkey,e.created_at,e.kind,e.tags,e.content]));
    return JSON.stringify(['EVENT',{id:hex(h),...e,sig:hex(schnorr.sign(new Uint8Array(h),sk))}]);
  };
  const nostrLink=url=>{
    let ws,wait=2000,t; const l={send:async b=>{const w=ws;if(lastEvent?.b!==b)lastEvent={b,e:event(b)};const e=await lastEvent.e;if(w.readyState===1)w.send(e)},wake:()=>{wait=500;ws?.close();},end:()=>{clearTimeout(t);ws?.close()}};
    const open=()=>{ if(closed)return;
      const w=ws=new WebSocket(url);
      w.onopen=()=>{wait=2000;w.send(JSON.stringify(['REQ','room',{kinds:[KIND],'#t':[topic],limit:0}]));up(l)};
      w.onmessage=m=>{try{const d=JSON.parse(m.data);if(d[0]==='EVENT')receive(from64(d[2].content));else if(d[0]==='CLOSED')down(l)}catch{}};
      w.onclose=()=>{down(l);if(!closed&&ws===w){t=setTimeout(open,wait);wait=Math.min(wait*2,30000)}};
    };
    open(); return l;
  };
  const links=[...MQTT.map(mqttLink),...NOSTR.map(nostrLink)];
  return {
    async send(m){
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(m))));
      const out=new Uint8Array(12+ct.length); out.set(iv); out.set(ct,12); seen.add(hex(iv));
      for(const l of ready)try{l.send(out)}catch{}
    },
    wake(){links.forEach(l=>l.wake())},          // phones kill connections while the page sleeps
    close(){closed=true;links.forEach(l=>l.end())}
  };
}
