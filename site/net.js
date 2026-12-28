// Room messaging over free public MQTT relays. Every message goes to all relays and
// duplicates are dropped, so a room survives one or two relays being down.
// Messages are encrypted with a key made from the room code.
const RELAYS=['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://test.mosquitto.org:8081/mqtt'];
const enc=new TextEncoder(), dec=new TextDecoder();
const sha=s=>crypto.subtle.digest('SHA-256',enc.encode(s));
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');

export async function connect(code,onMessage,onOnline){
  const topic='getting-warmer/v1/'+hex(await sha('topic:'+code)).slice(0,32);
  const key=await crypto.subtle.importKey('raw',await sha('key:'+code),'AES-GCM',false,['encrypt','decrypt']);
  const seen=new Set(); let closed=false;
  const ready=new Set();
  const clients=RELAYS.map(url=>{
    const c=mqtt.connect(url,{reconnectPeriod:3000,connectTimeout:10000,keepalive:30,queueQoSZero:false});
    c.on('connect',()=>c.subscribe(topic,{qos:1},err=>{if(err||closed)return;ready.add(c);onOnline(ready.size)}));
    c.on('close',()=>{if(ready.delete(c)&&!closed)onOnline(ready.size)});
    c.on('error',()=>{});
    c.on('message',async(_,buf)=>{
      if(buf.length<13||buf.length>60000)return;
      const iv=buf.slice(0,12), id=hex(iv);
      if(seen.has(id))return; seen.add(id);
      if(seen.size>600)seen.delete(seen.values().next().value);
      let m; try{m=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,buf.slice(12))))}catch{return}
      if(!closed&&m&&typeof m==='object')onMessage(m);
    });
    return c;
  });
  return {
    async send(m){
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(m))));
      const out=new Uint8Array(12+ct.length); out.set(iv); out.set(ct,12); seen.add(hex(iv));
      for(const c of ready)c.publish(topic,mqtt.Buffer?mqtt.Buffer.from(out):out,{qos:1});
    },
    close(){closed=true;clients.forEach(c=>c.end())}
  };
}
