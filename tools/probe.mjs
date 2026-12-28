import mqtt from 'mqtt';
for (const u of ['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://test.mosquitto.org:8081/mqtt','wss://mqtt.eclipseprojects.io:443/mqtt','wss://public.mqtthq.com:8084/mqtt']){
 const t0=Date.now(),c=mqtt.connect(u,{connectTimeout:8000,reconnectPeriod:0}),top='gw-probe/'+Math.random();
 c.on('connect',()=>{const t1=Date.now();c.subscribe(top,()=>c.publish(top,'x'));c.on('message',()=>{console.log(u,'connect',t1-t0,'echo',Date.now()-t1);c.end()})});
 c.on('error',e=>console.log(u,'ERR',e.message));}
setTimeout(()=>process.exit(),12000)
