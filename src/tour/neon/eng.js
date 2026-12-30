// small vector figure engine
export const r1=n=>Math.round(n*10)/10;
let uid=0; export const setUid=p=>{uid=0;pre=p;}; let pre='a';
export const st={ol:'#1a1030',ow:3.4,sx:-9,sy:-4,shade:true};
const hx=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
export const mix=(a,b,t)=>{const x=hx(a),y=hx(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('');};
export const dk=(c,t=.28)=>mix(c,'#2a1050',t), lt=(c,t=.35)=>mix(c,'#ffffff',t);
const P=(x,y)=>r1(x)+','+r1(y);
export function cr(p,closed=false,k=6){let d='M'+P(...p[0]);const n=p.length,g=i=>closed?p[(i+n)%n]:p[Math.max(0,Math.min(n-1,i))];
 for(let i=0;i<(closed?n:n-1);i++){const a=g(i-1),b=g(i),c=g(i+1),e=g(i+2);d+='C'+P(b[0]+(c[0]-a[0])/k,b[1]+(c[1]-a[1])/k)+' '+P(c[0]-(e[0]-b[0])/k,c[1]-(e[1]-b[1])/k)+' '+P(...c);}return d+(closed?'Z':'');}
export const poly=p=>'M'+p.map(q=>P(...q)).join('L')+'Z';
// cel shaded shape
export function S(d,f,o={}){const id=pre+(uid++),sh=o.sh||(typeof f==='string'&&f[0]==='#'?dk(f,o.sa??.26):null),w=o.ow??st.ow;let s='';
 const out=w?`stroke="${o.ol||st.ol}" stroke-width="${w}" stroke-linejoin="round"`:'';
 if((st.shade&&o.shade!==false&&sh)||o.in){s+=`<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><path d="${d}" fill="${sh&&o.shade!==false&&st.shade?sh:f}"/>`+(sh&&o.shade!==false&&st.shade?`<path d="${d}" fill="${f}" transform="translate(${o.sx??st.sx} ${o.sy??st.sy})"/>`:'')+(o.in||'')+`</g>`+(w?`<path d="${d}" fill="none" ${out}/>`:'');}
 else s+=`<path d="${d}" fill="${f}" ${out}/>`;return s;}
// outline underneath, fill on top: hides inner-joint loops
export const U=(d,f,o={})=>{const w=o.ow??st.ow;return (w?`<path d="${d}" fill="${st.ol}" stroke="${st.ol}" stroke-width="${w*2}" stroke-linejoin="round"/>`:'')+S(d,f,{...o,ow:0});};
export const ln=(d,c,w=3,x='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
export const el=(x,y,a,b,f,o='')=>`<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${a}" ry="${b}" fill="${f}" ${o}/>`;
export const T=(s,x,y,rot=0,k=1,ky=k)=>`<g transform="translate(${r1(x)} ${r1(y)}) rotate(${r1(rot)}) scale(${k} ${ky})">${s}</g>`;
const lerp=(a,b,t)=>a+(b-a)*t;
const prof=(pr,t)=>{for(let i=1;i<pr.length;i++)if(t<=pr[i][0]){const a=pr[i-1],b=pr[i],u=(t-a[0])/(b[0]-a[0]);return lerp(a[1],b[1],u*u*(3-2*u));}return pr[pr.length-1][1];};
// tapered curve with samples
export class Lb{constructor(A,B,C,pr,k=1){this.J=[A,B,C];this.pr=pr;this.k=k;}
 at(t){const[A,B,C]=this.J;const s=.24;const L=(a,b,u)=>[lerp(a[0],b[0],u),lerp(a[1],b[1],u)];
  if(t<.5-s/2)return L(A,B,t/.5);if(t>.5+s/2)return L(B,C,(t-.5)/.5);
  const u=(t-(.5-s/2))/s,p=L(A,B,1-s),q=L(B,C,s);return L(L(p,B,u),L(B,q,u),u);}
 n(t){const a=this.at(Math.max(0,t-.02)),b=this.at(Math.min(1,t+.02)),x=b[0]-a[0],y=b[1]-a[1],l=Math.hypot(x,y)||1;return[-y/l,x/l];}
 ang(t){const n=this.n(t);return Math.atan2(-n[0],n[1])*180/Math.PI;}
 w(t){return prof(this.pr,t)*this.k;}
 sec(t0,t1,ex=0,round=true){const f=typeof ex==='function'?ex:()=>ex,N=t1-t0<.06?1:Math.max(4,Math.round((t1-t0)*14)),l=[],r=[];
  for(let i=0;i<=N;i++){const t=lerp(t0,t1,i/N),p=this.at(t),n=this.n(t),w=this.w(t)+f((t-t0)/(t1-t0));l.push([p[0]+n[0]*w,p[1]+n[1]*w]);r.push([p[0]-n[0]*w,p[1]-n[1]*w]);}
  if(!round)return cr(l).replace(/Z$/,'')+'L'+cr(r.reverse()).slice(1)+'Z';return cr([...l,...r.reverse()],true);}
 band(t,h,ex){return this.sec(t-h/2,t+h/2,ex,false);}
}
export const LEG=[[0,40],[.18,39],[.42,27],[.5,23],[.68,26],[.86,17],[1,14]];
export const ARM=[[0,17],[.12,18.5],[.42,14],[.5,13],[.65,14.5],[.92,9.5],[1,9]];
export class Fig{constructor(o){Object.assign(this,o);const b=this.b={sh:62,ch:50,wa:35,hi:56,arm:1,leg:1,...o.b};
  this.aL=new Lb(...o.armL,o.armP||ARM,b.arm);this.aR=new Lb(...o.armR,o.armP||ARM,b.arm);this.lL=new Lb(...o.legL,o.legP||LEG,b.leg);this.lR=new Lb(...o.legR,o.legP||LEG,b.leg);
  this.TP=[[0,20],[.06,30],[.13,b.sh],[.22,b.sh*.9],[.33,b.ch],[.44,b.ch*.9],[.6,b.wa],[.84,b.hi*.97],[.95,b.hi],[1,b.hi*.86]];}
 tc(t){const p=[this.neck,this.chest,this.waist,this.hip],k=[0,.3,.6,1];let i=1;while(i<3&&t>k[i])i++;const u=(t-k[i-1])/(k[i]-k[i-1]);
  const a=p[Math.max(0,i-2)],b=p[i-1],c=p[i],d=p[Math.min(3,i+1)];const f=j=>.5*(2*b[j]+(c[j]-a[j])*u+(2*a[j]-5*b[j]+4*c[j]-d[j])*u*u+(3*b[j]-a[j]-3*c[j]+d[j])*u*u*u);return[f(0),f(1)];}
 tn(t){const a=this.tc(Math.max(0,t-.05)),b=this.tc(Math.min(1,t+.05)),x=b[0]-a[0],y=b[1]-a[1],l=Math.hypot(x,y);return[y/l,-x/l];}
 // point on torso: side u in -1..1 (viewer left to right)
 tp(u,t,ex=0){const c=this.tc(t),n=this.tn(t),w=(prof(this.TP,t)+ex)*u;return[c[0]+n[0]*w,c[1]+n[1]*w];}
 tsec(t0,t1,ex=0){const N=t1-t0<.12?1:Math.max(3,Math.round((t1-t0)*14)),f=typeof ex==='function'?ex:()=>ex,l=[],r=[];for(let i=0;i<=N;i++){const v=i/N,t=lerp(t0,t1,v);l.push(this.tp(-1,t,f(v)));r.push(this.tp(1,t,f(v)));}if(N===1){const c=lerp(t0,t1,.5),q=t=>this.tp(0,t+.012);return `M${P(...l[0])}Q${P(...q(t0+.01))} ${P(...r[0])}L${P(...r[1])}Q${P(...q(t1+.01))} ${P(...l[1])}Z`;}return cr([...l,...r.reverse()],true);}
 // free outline by [u,t] pairs
 tpath(p,closed=true){return cr(p.map(([u,t,e])=>this.tp(u,t,e||0)),closed);}
 torso(){return S(this.tsec(.03,1),this.skin,{sa:this.sa??.2});}
 leg(s,t1=1){return U(this['l'+s].sec(0,t1),this.skin,{sa:this.sa??.2});}
 arm(s,t0=0){const L=this['a'+s],k=s==='L'?1:-1,p=L.at(.03),w=L.w(.12);return U(L.sec(t0,1),this.skin,{sa:this.sa??.2})+(t0?'':el(p[0]+k*8,p[1]+5,w*.95,w*.8,this.skin));}
 // merged garment: hips + both thighs as one outlined piece
 hips(t0,l1,ex,f,o={}){const e=typeof ex==='function'?ex:()=>ex,a=this.lL.at(.13),b=this.lR.at(.13),c=this.hip,wL=this.lL.w(.1),wR=this.lR.w(.1);
  const leg=l=>this[l].sec(0,l1,e,false),mid=cr([this.tp(-1,.9,e(0)),this.tp(1,.9,e(0)),[b[0]+wR*.7,b[1]+6],[c[0]+6,c[1]+(o.cr??50)],[c[0]-6,c[1]+(o.cr??50)],[a[0]-wL*.7,a[1]+6]],true);
  const top=this.tsec(t0,1,e(0)),ds=[leg('lL'),leg('lR'),mid,top];
  let s=ds.map(d=>`<path d="${d}" fill="${st.ow?st.ol:f}" stroke="${st.ow?st.ol:'none'}" stroke-width="${st.ow*2}" stroke-linejoin="round"/>`).join('');
  s+=S(ds[0],f,{ow:0})+S(ds[1],f,{ow:0})+`<path d="${mid}" fill="${f}"/>`+`<path d="${top}" fill="${f}"/>`;
  return s+(o.seam===false?'':ln(`M${P(...this.tp(0,Math.min(1,t0+.06)))}L${P(c[0],c[1]+(o.cr??50)-3)}`,dk(f,.5),2.4)+ln(`M${P(c[0]-20,c[1]+34)}l14,8M${P(c[0]+22,c[1]+34)}l-14,8`,dk(f,.45),2.2));}
 sl(l,t0,t1,ex,f,o){return U(this[l].sec(t0,t1,ex,false),f,o);}
 bd(l,t,h,ex,f,o){return S(this[l].band(t,h,ex),f,{shade:false,ow:st.ow?2.4:0,...o});}
 bust(f,sz=1,o={}){const y=.33;let s='';const[a,b]=[-1,1].map(k=>{const c=this.tp(.46*k,y);return c;});const R=30*sz;
  s+=ln(`M${P(a[0]-R*.95,a[1]+R*.25)}C${P(a[0]-R*.7,a[1]+R*1.05)} ${P(a[0]+R*.6,a[1]+R*1.1)} ${P((a[0]+b[0])/2,(a[1]+b[1])/2+R*.55)}C${P(b[0]-R*.6,b[1]+R*1.1)} ${P(b[0]+R*.7,b[1]+R*1.05)} ${P(b[0]+R*.95,b[1]+R*.25)}`,o.c||dk(f,.55),2.6);return s;}
 cleav(sz=1){const c=this.tp(0,.245),d=this.tp(0,.3);return ln(`M${P(c[0]-1,c[1])}Q${P(c[0]+3,(c[1]+d[1])/2)} ${P(d[0],d[1]+8*sz)}`,dk(this.skin,.45),2.6);}
 navel(){const c=this.tp(0,.7);return ln(`M${P(c[0],c[1]-5)}v9`,dk(this.skin,.45),2.6);}
 abs(){const g=[];for(const t of[.52,.6,.68]){const a=this.tp(-.42,t),b=this.tp(.42,t),c=this.tp(0,t+.012);g.push(`M${P(...a)}Q${P(...c)} ${P(...b)}`);}g.push(`M${P(...this.tp(0,.47))}L${P(...this.tp(0,.76))}`);return ln(g.join(''),dk(this.skin,.36),2.2);}
 neckS(){const h=this.headP,n=this.tp(0,.06);return S(cr([[h[0]-13,h[1]+34],[h[0]+13,h[1]+34],[n[0]+17,n[1]-4],[n[0]+24,n[1]+7],[n[0]-24,n[1]+7],[n[0]-17,n[1]-4]],true),this.skin,{sh:dk(this.skin,.26),sx:-7,sy:10});}
 // hand at end of arm
 hand(s,kind='fist',o={}){const L=this['a'+s],p=L.at(1),a=o.ang??L.ang(.97),f=o.f||this.skin,d=dk(f,.5);const fing=(x1,y1,x2,y2,w=8)=>ln(`M${x1},${y1}L${x2},${y2}`,st.ow?st.ol:f,w+(st.ow?4.6:0))+ln(`M${x1},${y1}L${x2},${y2}`,o.tip||f,w);let g='';const m=o.m??1;
  if(kind==='fist'){g=S('M-4,-11C8,-17 26,-15 28,-4C30,8 24,15 10,14C0,13 -5,10 -4,-11Z',f)+ln('M12,-13L13,-3M20,-12L21,-2',d,2)+ln('M4,4C10,1 18,2 21,6',d,2.4);}
  if(kind==='open'){for(const[x,y]of[[36,-20],[43,-7],[42,6],[34,17]])g+=fing(14,y*.4,x,y,7.6);g+=fing(6,-9*m,16,-25*m,8);g+=S('M-4,-9C6,-15 20,-13 21,-3C22,8 14,13 6,12C-2,11 -5,8 -4,-9Z',f,{ow:0,shade:false});}
  if(kind==='peace'){g+=fing(16,-6,43,-17,8)+fing(16,1,44,3,8);g+=S('M-4,-11C8,-16 22,-14 24,-3C25,9 18,14 8,13C0,12 -5,9 -4,-11Z',f)+ln('M8,6C13,2 19,4 20,9',d,2.4);}
  if(kind==='point'){g+=fing(16,-6,46,-9,8);g+=S('M-4,-11C8,-16 24,-14 26,-3C27,9 20,14 8,13C0,12 -5,9 -4,-11Z',f)+ln('M8,5C14,1 21,3 22,8',d,2.4);}
  if(kind==='relax'){g+=fing(14,6,33,12,7.6)+fing(15,1,37,4,7.6)+fing(14,-5,34,-5,7.6)+fing(5,-8,20,-18,8);g+=S('M-4,-9C6,-14 20,-11 21,-1C21,9 12,13 5,11C-2,10 -5,8 -4,-9Z',f,{ow:0,shade:false});}
  return T(g,p[0],p[1],a,(o.k||1),(o.k||1)*(o.flip?-1:1));}
 shoe(s,o={}){const p=this['l'+s].at(1),d=o.d??(s==='L'?-1:1),h=o.sole??10,f=o.f,sc=o.sc||'#222222',H=o.heel||0;
  let g='';const top=o.top??-14;
  if(o.bare){g=S('M-13,-12C-16,4 -17,14 -13,20C0,24 34,25 47,22C54,19 50,11 40,8C24,4 14,-2 13,-12Z',f)+ln('M38,20C39,17 40,15 40,14M44,20C45,18 45,17 45,16M31,21C32,18 33,16 33,14',dk(f,.5),2);}
  else{ if(H)g+=S(`M-17,14L-2,16L-6,${18+h+H}L-16,${18+h+H}Z`,sc,{shade:false})+S(`M8,17L52,14C57,${18+h} 54,${18+h+H} 50,${18+h+H}L22,${18+h+H}C16,${22+h} 12,${20+h} 8,17Z`,sc,{shade:false});
   else g+=S(`M-19,14L55,14C60,${16+h} 58,${20+h} 53,${20+h}L-16,${20+h}C-20,${20+h} -20,${18+h} -19,14Z`,sc,{shade:false});
   g+=S(`M-16,${top}C-18,0 -20,10 -18,17L54,17C58,4 46,-4 34,-6C24,-8 18,-10 17,${top}Z`,f)+(o.in||'')+(o.cap?S('M34,-6C46,-4 58,4 54,17L30,17C28,8 30,0 34,-6Z',o.cap,{shade:false,ow:2.4}):'');}
  return T(g,p[0],p[1],o.rot||0,d*(o.k||1),o.k||1);}
 H(s){return T(s,this.headP[0],this.headP[1],this.hr||0,this.hk||1);}
}
export {P};
