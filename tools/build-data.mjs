// Builds site/data/world.json (shapes, names, distances) and copies flags + libraries.
import fs from 'fs'; import {createRequire} from 'module';
const R=createRequire(import.meta.url), iso=R('i18n-iso-countries'), topo=R('topojson-client');
const A2=`AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK NO OM PK PW PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VE VN YE ZM ZW VA PS TW XK`.split(' ');
const NAME={CI:'Ivory Coast',CD:'DR Congo',CG:'Republic of the Congo',MM:'Myanmar',PS:'Palestine',TR:'Turkey',CZ:'Czechia',CV:'Cape Verde',TL:'Timor-Leste',VA:'Vatican City',ST:'São Tomé and Príncipe',BA:'Bosnia and Herzegovina',AG:'Antigua and Barbuda',KN:'Saint Kitts and Nevis',LC:'Saint Lucia',VC:'Saint Vincent and the Grenadines',TT:'Trinidad and Tobago',XK:'Kosovo',US:'United States',GB:'United Kingdom'};
const ALIAS={US:'USA,America,US,United States of America',GB:'UK,Great Britain,Britain,England,Scotland,Wales',CI:"Cote d'Ivoire",CD:'Congo Kinshasa,Democratic Republic of the Congo,DRC,Zaire',CG:'Congo,Congo Brazzaville',MM:'Burma',PS:'Palestinian Territories,West Bank,Gaza',TR:'Turkiye',CZ:'Czech Republic',CV:'Cabo Verde',TL:'East Timor',VA:'Holy See',KR:'Korea',KP:'DPRK',NL:'Holland,The Netherlands',AE:'UAE,Emirates,Dubai',SZ:'Swaziland',MK:'Macedonia',CF:'CAR',BA:'Bosnia',SA:'KSA',NZ:'Aotearoa',PG:'PNG',LK:'Ceylon',RU:'Russian Federation',CN:"People's Republic of China",FM:'FSM',VC:'St Vincent',KN:'St Kitts',LC:'St Lucia'};
const dn=new Intl.DisplayNames('en',{type:'region'});
const W=R('world-atlas/countries-50m.json'), T=R('world-atlas/countries-10m.json');
const code=g=>({Kosovo:'XK',Somaliland:'SO','N. Cyprus':'CY','Siachen Glacier':'IN'})[g.properties.name]||(g.id&&iso.numericToAlpha2(g.id));
const polys=a=>{ for(const w of [W,T]){ const gs=w.objects.countries.geometries.filter(g=>code(g)===a); if(gs.length) return topo.merge(w,gs).coordinates } throw a };
const lon0=p=>p[0][0][0], lat0=p=>p[0][0][1];
const countries=A2.map(a=>{
  let ps=polys(a);
  if(a==='FR') ps=ps.filter(p=>lon0(p)>-10&&lon0(p)<12&&lat0(p)>40);      // drop overseas parts
  if(a==='NL') ps=ps.filter(p=>lat0(p)>40);
  // rings that cross the date line continue past 180 instead of jumping to -180
  ps=ps.map(p=>p.map(r=>{let o=0,l=r[0][0];return r.map(([x,y])=>{if(x+o-l>180)o-=360;else if(x+o-l<-180)o+=360;l=x+o;return [l,y]})}));
  const rings=ps.flat().map(r=>r.map(([x,y])=>[+x.toFixed(2),+y.toFixed(2)]));
  const area=r=>Math.abs(r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+p[0]*q[1]-q[0]*p[1]},0));
  const big=ps.map(p=>p[0]).sort((m,n)=>area(n)-area(m))[0];
  // centre of the biggest landmass
  let X=0,Y=0,S=0; const [ox,oy]=big[0]; big.forEach((p,i)=>{const q=big[(i+1)%big.length],ax=p[0]-ox,ay=p[1]-oy,bx=q[0]-ox,by=q[1]-oy,k=ax*by-bx*ay;S+=k;X+=(ax+bx)*k;Y+=(ay+by)*k});
  const c=Math.abs(S)>1e-9?[ox+X/S/3,oy+Y/S/3]:[ox,oy];
  const xs=big.map(p=>p[0]),ys=big.map(p=>p[1]);
  const span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
  return {a:a.toLowerCase(),n:NAME[a]||dn.of(a).replace('&','and').replace('St.','Saint'),k:(ALIAS[a]||'').split(',').filter(Boolean),c:[+(((c[0]+540)%360)-180).toFixed(2),+c[1].toFixed(2)],s:+span.toFixed(2),r:rings.map(r=>r.flat())};
});
// border-to-border distances in km (0 = neighbours)
const D=Math.PI/180, pts=countries.map(c=>{const o=[],add=(x,y)=>o.push(Math.cos(y*D)*Math.cos(x*D),Math.cos(y*D)*Math.sin(x*D),Math.sin(y*D));
  for(const r of c.r) for(let i=0;i<r.length;i+=2){const x=r[i],y=r[i+1],u=r[i+2],v=r[i+3];add(x,y);if(u!==undefined&&Math.abs(u-x)<90){const n=Math.floor(Math.hypot(u-x,v-y)/.4);for(let j=1;j<=n;j++)add(x+(u-x)*j/(n+1),y+(v-y)*j/(n+1))}}
  return new Float64Array(o)});
const N=countries.length, km=new Uint16Array(N*N);
const thin=(a,k)=>{const o=[];for(let i=0;i<a.length;i+=3*k)o.push(a[i],a[i+1],a[i+2]);return o};
const best=(A,B)=>{let m=-2,ia=0,ib=0;for(let i=0;i<A.length;i+=3)for(let j=0;j<B.length;j+=3){const d=A[i]*B[j]+A[i+1]*B[j+1]+A[i+2]*B[j+2];if(d>m){m=d;ia=i;ib=j}}return m};
for(let i=0;i<N;i++)for(let j=i+1;j<N;j++){
  let A=pts[i],B=pts[j]; const rough=Math.acos(Math.min(1,best(thin(A,12),thin(B,12))))*6371;
  if(rough<2500){ // refine near pairs with full detail, keeping only points that could matter
    const lim=Math.cos(Math.min(3,(rough+5)/6371)), near=(P,Q)=>{const q=thin(Q,12),o=[],l=Math.cos(Math.min(3,(rough+400)/6371));for(let a=0;a<P.length;a+=3){for(let b=0;b<q.length;b+=3)if(P[a]*q[b]+P[a+1]*q[b+1]+P[a+2]*q[b+2]>=l){o.push(P[a],P[a+1],P[a+2]);break}}return o};
    A=near(A,B);B=near(B,A);
    var d=Math.acos(Math.min(1,best(A,B)))*6371;
  } else d=rough;
  km[i*N+j]=km[j*N+i]=d<4?0:Math.round(d);
}
fs.writeFileSync('../site/data/world.json',JSON.stringify({countries,km:Buffer.from(km.buffer).toString('base64')}));
for(const c of countries) fs.copyFileSync(`node_modules/flag-icons/flags/4x3/${c.a}.svg`,`../site/flags/${c.a}.svg`);
for(const [f,t] of [['three/build/three.module.min.js','three.js'],['three/examples/jsm/controls/OrbitControls.js','OrbitControls.js'],['mqtt/dist/mqtt.min.js','mqtt.js']]) fs.copyFileSync('node_modules/'+f,'../site/vendor/'+t);
const q=(a,b)=>console.log(a,b,km[A2.indexOf(a)*N+A2.indexOf(b)]);
q('FR','BR');q('FR','ES');q('NP','IN');q('NP','RU');q('GB','FR');q('US','RU');q('AU','NZ');q('SG','MY');q('IT','VA');q('PT','JP');q('KR','JP');q('TV','FJ');q('MA','ES');q('CU','US');q('XK','RS');
console.log(N,countries.map(c=>c.n).join(', '));
