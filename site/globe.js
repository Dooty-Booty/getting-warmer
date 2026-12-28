import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
const RAD=Math.PI/180, still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const vec=(lon,lat,r=1)=>{const p=(lon+180)*RAD,c=Math.cos(lat*RAD);return new THREE.Vector3(-Math.cos(p)*c*r,Math.sin(lat*RAD)*r,Math.sin(p)*c*r)};

export function makeGlobe(box,countries){
  const canvas=box.querySelector('canvas'), tag=box.querySelector('#tag');
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const scene=new THREE.Scene(), cam=new THREE.PerspectiveCamera(32,1,.05,50);
  const ctl=new OrbitControls(cam,canvas);
  Object.assign(ctl,{enableDamping:true,dampingFactor:.08,enablePan:false,autoRotateSpeed:.6});
  const ball=new THREE.SphereGeometry(1,128,64), max=renderer.capabilities.maxTextureSize;
  const earth=new THREE.Mesh(ball,new THREE.MeshBasicMaterial({color:0x3f86b8})); scene.add(earth);
  const loaded=new THREE.TextureLoader().loadAsync('img/earth.jpg').then(t=>{t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;earth.material.map=t;earth.material.color.set(0xffffff);earth.material.needsUpdate=true}).catch(()=>{});
  // guessed countries are painted on a second skin
  const W=Math.min(4096,max), H=W/2, skin=document.createElement('canvas'); skin.width=W; skin.height=H;
  const g=skin.getContext('2d'), tex=new THREE.CanvasTexture(skin); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=8;
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.002,128,64),new THREE.MeshBasicMaterial({map:tex,transparent:true})));
  // soft shading at the rim, and a halo behind
  const rim=(r,side,frag,extra)=>scene.add(new THREE.Mesh(new THREE.SphereGeometry(r,96,48),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side,
    vertexShader:'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec3 n,v;void main(){'+frag+'}'})));
  rim(1.004,THREE.FrontSide,'float f=1.-max(dot(n,v),0.);float s=max(0.,-dot(n,normalize(vec3(-.5,.6,.6))));gl_FragColor=vec4(mix(vec3(.02,.06,.16),vec3(1.),step(s,0.)*pow(f,3.)),clamp(s*.75+pow(f,4.)*.45,0.,.7));');
  rim(1.09,THREE.BackSide,'float f=max(-dot(n,v),0.);gl_FragColor=vec4(1.,1.,1.,smoothstep(0.,.42,f)*.55);');

  // shapes over the date line run past the edge of the map, so draw them again one turn away
  const paths=countries.map(c=>{const p=new Path2D();for(const r of c.r){let lo=999,hi=-999;for(let i=0;i<r.length;i+=2){lo=Math.min(lo,r[i]);hi=Math.max(hi,r[i])}
    for(const o of [0,lo<-180&&360,hi>180&&-360]){if(o===false)continue;for(let i=0;i<r.length;i+=2)p[i?'lineTo':'moveTo']((r[i]+o+180)/360*W,(90-r[i+1])/180*H);p.closePath()}}return p});
  const dot=c=>{const [x,y]=c.c,R=W/360*.9,p=new Path2D();p.ellipse((x+180)/360*W,(90-y)/180*H,R/Math.max(.2,Math.cos(y*RAD)),R,0,0,7);return p};
  let last='';
  function paint(list,outlines){
    const sig=JSON.stringify([list,outlines]); if(sig===last)return; last=sig;
    g.clearRect(0,0,W,H); g.lineJoin='round';
    if(outlines){g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=W/3000;paths.forEach((p,i)=>{g.stroke(p);if(countries[i].s<1.2)g.stroke(dot(countries[i]))})}
    for(const {c,color} of list){
      g.fillStyle=color;g.strokeStyle='#fff';g.lineWidth=W/1700;
      if(countries[c].s<1.2){const d=dot(countries[c]);g.fill(d);g.stroke(d)}
      g.fill(paths[c],'evenodd');g.stroke(paths[c]);
    }
    tex.needsUpdate=true;
  }
  let home=4, flight=null, label=null;
  function size(){
    // the canvas fills the window, but the globe is centred and sized to its box
    const b=box.getBoundingClientRect(),w=b.width,h=b.height; if(!w||!h)return;
    renderer.setSize(innerWidth,innerHeight,false); cam.aspect=w/h; cam.setViewOffset(w,h,-b.left,-b.top,innerWidth,innerHeight);
    const half=Math.atan(Math.tan(16*RAD)*Math.min(1,cam.aspect)), old=home;
    home=1.1/Math.sin(half); ctl.minDistance=1.35; ctl.maxDistance=home*1.3;
    cam.position.multiplyScalar(home/old);
  }
  cam.position.copy(vec(20,22,home)); new ResizeObserver(size).observe(box); addEventListener('resize',size); size();
  function fly(c){
    const o=countries[c], to=vec(...o.c), d=home*(o.s<4?.62:o.s<15?.8:1);
    if(still){cam.position.copy(to.multiplyScalar(d));return}
    flight={from:cam.position.clone().normalize(),to,d0:cam.position.length(),d1:d,t:performance.now()};
  }
  function frame(now){
    requestAnimationFrame(frame);
    if(flight){
      const k=Math.min(1,(now-flight.t)/1100), e=1-Math.pow(1-k,4);
      const q=new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(flight.from,flight.to),e);
      const dir=flight.from.clone().applyQuaternion(q); dir.y=Math.max(-.995,Math.min(.995,dir.y));
      cam.position.copy(dir.normalize().multiplyScalar(flight.d0+(flight.d1-flight.d0)*e));
      if(k===1)flight=null;
    }
    ctl.rotateSpeed=Math.min(1,(cam.position.length()-1)/(home-1)+.08);
    ctl.update(); renderer.render(scene,cam);
    if(label!==null){
      const p=vec(...countries[label].c), front=p.dot(cam.position)>1; tag.hidden=!front;
      if(front){p.project(cam);const b=box.getBoundingClientRect(),w=b.width,tw=tag.offsetWidth/2;
        const x=Math.max(tw+4,Math.min(w-tw-4,(p.x+1)/2*innerWidth-b.left));tag.style.transform=`translate(${x-tw}px,${Math.max(0,(1-p.y)/2*innerHeight-b.top-52)}px)`}
    }
  }
  requestAnimationFrame(frame);
  const inside=(r,x,y)=>{let f=false;for(let i=0,j=r.length-2;i<r.length;j=i,i+=2)if((r[i+1]>y)!==(r[j+1]>y)&&x<(r[j]-r[i])*(y-r[i+1])/(r[j+1]-r[i+1])+r[i])f=!f;return f};
  let down=null; const api={paint,fly,loaded,onTap:null,spin(v){ctl.autoRotate=v&&!still},
    label(c,text){label=c;tag.hidden=c===null;tag.textContent=text||''}};
  canvas.addEventListener('pointerdown',e=>{flight=null;down=[e.clientX,e.clientY]});
  canvas.addEventListener('wheel',()=>{flight=null},{passive:true});
  canvas.addEventListener('pointerup',e=>{
    if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>6||!api.onTap)return;
    const b=canvas.getBoundingClientRect(), ray=new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),cam);
    const hit=ray.intersectObject(earth)[0]; if(!hit)return;
    const p=hit.point.normalize(), lat=Math.asin(p.y)/RAD; let lon=Math.atan2(p.z,-p.x)/RAD-180; if(lon<-180)lon+=360;
    let c=countries.findIndex(o=>o.s<1.2&&vec(...o.c).angleTo(p)<.9*RAD);
    if(c<0)c=countries.findIndex(o=>o.r.reduce((f,r)=>f!==(inside(r,lon,lat)||inside(r,lon-360,lat)||inside(r,lon+360,lat)),false));
    if(c>=0)api.onTap(c);
  });
  return api;
}
