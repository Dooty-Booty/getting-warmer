import mqtt from 'mqtt';
for (const [u,o] of [['wss://broker.emqx.io:8084/mqtt'],['wss://broker.hivemq.com:8884/mqtt'],['wss://test.mosquitto.org:8081/mqtt'],['wss://public.cloud.shiftr.io:443/mqtt',{username:'public',password:'public'}],['wss://public.cloud.shiftr.io:443/',{username:'public',password:'public'}],['wss://mqtt.eclipseprojects.io:443/mqtt'],['wss://test.mosquitto.org:443/mqtt']]){
 const t0=Date.now(),c=mqtt.connect(u,{connectTimeout:8000,reconnectPeriod:0,...o}),top='gw-probe/'+Math.random();
 c.on('connect',()=>{const t1=Date.now();c.subscribe(top,{qos:1},()=>c.publish(top,'x',{qos:1}));c.on('message',()=>{console.log(u,'connect',t1-t0,'echo',Date.now()-t1);c.end()})});
 c.on('error',e=>console.log(u,'ERR',e.message));}
for(const u of ['wss://relay.damus.io','wss://nos.lol','wss://relay.primal.net','wss://relay.nostr.band','wss://nostr.mom','wss://offchain.pub']){const t=Date.now(),w=new WebSocket(u);w.onopen=()=>{console.log(u,'open',Date.now()-t);w.close()};w.onerror=()=>console.log(u,'ERR')}
setTimeout(()=>process.exit(),12000)
