// From the approved "Neon cast in gameplay" mock-up: the line-only dancers, kept as drawn there.
import {cr,poly,Fig,P} from './eng.js';
export const BD='#05031a';
const LG=[[0,34],[.18,33],[.42,23],[.5,19],[.68,22],[.86,13],[1,10]],AR=[[0,14],[.12,15],[.42,11],[.5,10.5],[.65,11.5],[.92,7.5],[1,7]];
// live.pose bends the drawing's joints each frame; live.lag gives hair and skirts their follow-through
export const live={pose:o=>o,lag:(id,p)=>p,wave:null};
const fig=o=>{const F=new Fig({hk:.8,armP:AR,legP:LG,...live.pose(o),b:{sh:54,ch:48,wa:29,hi:50,...o.b}});F.ox=F.hip[0]-o.hip[0];F.oy=F.hip[1]-o.hip[1];F.O=(x,y)=>[x+F.ox,y+F.oy];live.F=F;return F;};
export const Q=p=>'M'+p.map(q=>P(...q)).join('L');
export const circ=(x,y,r)=>`M${x-r},${y}a${r},${r} 0 1 0 ${2*r},0a${r},${r} 0 1 0 ${-2*r},0Z`;
export function pen(F){const a=(F.hr||0)*Math.PI/180,k=F.hk;
 const H=(x,y)=>[F.headP[0]+(x*Math.cos(a)-y*Math.sin(a))*k,F.headP[1]+(x*Math.sin(a)+y*Math.cos(a))*k];
 const L=[];
 // each command: path, fill, stroke colour, stroke width
 const o={H,h:p=>p.map(q=>H(...q)),line:(d,c,w=4.5)=>{L.push([d,null,c,w]);},
  shape:(d,c,w=5.5,f=BD)=>{L.push([d,f==='none'?null:f,c,w]);},
  hold:(d,f=BD)=>{L.push([d,f]);},
  dot:(x,y,r,c)=>{L.push([circ(x,y,r),c]);},
  ring:(x,y,r,c,w=4.5,f='none')=>{L.push([circ(x,y,r),f==='none'?null:f,c,w]);},
  // limb as open tube outline over a dark body
  limb:(l,c1,c2,t0=0,t1=1,ex=0,w=5.5)=>{const L=F[l];o.hold(L.sec(t0,t1,ex,false));const e=typeof ex==='function'?ex:()=>ex;for(const[u,c]of[[1,c1],[-1,c2]]){const p=[];for(let i=0;i<=12;i++){const v=i/12,t=t0+(t1-t0)*v,q=L.at(t),n=L.n(t),r=(L.w(t)+e(v))*u;p.push([q[0]+n[0]*r,q[1]+n[1]*r]);}o.line(cr(p),c,w);}},
  cross:(l,t,c,ex=4,w=4.5,dy=7)=>{const L=F[l],q=L.at(t),n=L.n(t),r=L.w(t)+ex;o.line(`M${P(q[0]+n[0]*r,q[1]+n[1]*r)}Q${P(q[0],q[1]+dy)} ${P(q[0]-n[0]*r,q[1]-n[1]*r)}`,c,w);},
  at:(l,t,u,ex=0)=>{const L=F[l],q=L.at(t),n=L.n(t),r=(L.w(t)+ex)*u;return[q[0]+n[0]*r,q[1]+n[1]*r];},
  zig:(l,t0,t1,n,c,k=.6,w=3.6)=>{const p=[];for(let i=0;i<=n;i++)p.push(o.at(l,t0+(t1-t0)*i/n,i%2?k:-k));o.line(Q(p),c,w);},
  open:(l,c,sp=[-.6,-.22,.14,.5],len=36)=>{const q=F[l].at(1),a=F[l].ang(.97)*Math.PI/180;sp.forEach(v=>o.line(Q([[q[0]+Math.cos(a+v*.5)*8,q[1]+Math.sin(a+v*.5)*8],[q[0]+Math.cos(a+v)*len,q[1]+Math.sin(a+v)*len]]),c,4.5));},
  fist:(l,c,r=16,n=6)=>{const q=F[l].at(1),a=F[l].ang(.97)*Math.PI/180,x=q[0]+Math.cos(a)*r*.7,y=q[1]+Math.sin(a)*r*.7;o.shape(poly([...Array(n)].map((_,i)=>[x+Math.cos(a+i/n*6.283)*r,y+Math.sin(a+i/n*6.283)*r])),c,4.5);},
  side:(t,c1,c2,ex=5,w=5.5)=>{for(const[u,l,k,c]of[[-1,'lL',1,c1],[1,'lR',-1,c2]]){const a=F.tp(u,t,ex),b=o.at(l,.12,k,ex);o.hold(poly([a,b,[F.hip[0],F.hip[1]+30],F.tp(0,t)]));o.line(cr([a,F.tp(u,.93,ex+1),b]),c,w);}},
  torso:(c1,c2,end=.97)=>{o.hold(F.tsec(.05,1));const e=u=>cr([.1,.14,.24,.36,.48,.6,.74,.86,.97].filter(t=>t<=end).map(t=>F.tp(u,t)));o.line(e(-1),c1);o.line(e(1),c2);},
  neck:c=>{const A=H(-13,40),B=H(13,40);o.hold(poly([A,B,F.tp(.45,.08),F.tp(-.45,.08)]));o.line(Q([A,F.tp(-.42,.06)]),c,4);o.line(Q([B,F.tp(.42,.06)]),c,4);},
  tp:(pts,c,w=5,closed)=>o.line(cr(pts.map(p=>F.tp(...p)),closed),c,w),
  tq:(pts,c,w=5,closed)=>o.line(Q(pts.map(p=>F.tp(...p)))+(closed?'Z':''),c,w),
  foot:(s0,c,c2,heel=0)=>{const p=F['l'+s0].at(1),k=s0==='L'?-1:1,g=q=>q.map(([x,y])=>[p[0]+k*x,p[1]+y]);if(heel){o.shape(poly(g([[-10,-8],[10,-8],[50,30],[34,34],[6,16],[-6,34],[-12,34]])),c,4.5);}else{o.shape(poly(g([[-14,-10],[13,-10],[20,6],[52,16],[56,32],[-16,32]])),c,4.5);o.line(Q(g([[-16,40],[58,40]])),c2,6);}},
  face:(c,pts=[[-40,-26],[-34,18],[-16,48],[0,58],[16,48],[34,18],[40,-26],[26,-58],[-26,-58]])=>o.shape(cr(o.h(pts),true),c,4.5),
  mouth:(c,p=[[-11,33],[1,40],[14,30]])=>o.line(cr(o.h(p)),c,4),
  out:()=>L};return o;}
export const tri=(x,y,r,a=0)=>poly([0,1,2].map(i=>[x+Math.sin(a+i*2.0944)*r,y-Math.cos(a+i*2.0944)*r]));

function neon(){const F=fig({headP:[296,140],hr:-8,neck:[300,192],chest:[308,256],waist:[300,334],hip:[286,426],armL:[[252,222],[176,266],[118,192]],armR:[[356,218],[430,156],[486,78]],legL:[[262,442],[196,592],[232,786]],legR:[[312,442],[400,592],[452,772]]}),p=pen(F);
 const pk='#ff2f8e',cy='#1fe3ff',vi='#9a5cff',lm='#d9ff3a';
 for(const k of[-1,1])[[0,vi,6.5],[1,cy,6.5],[2,pk,4.5],[3,vi,4]].forEach(([i,c,w])=>{const g=i*17;p.line(cr(live.lag('n'+k+i,p.h([[k*38,-40],[k*(98-g*.3),-78+g],[k*(156-g),-6+g*.5],[k*(160-g),106-g*.3],[k*(120-g*.6),200-g],[k*(156-g),286-g*1.4]]))),c,w);});
 p.limb('lL',cy,vi);p.limb('lR',vi,pk);p.torso(pk,cy);
 for(const l of['lL','lR']){[[.6,lm],[.7,pk],[.8,cy]].forEach(([t,c])=>p.cross(l,t,c,5));p.line(tri(...F[l].at(.5),13,3.14),lm,3.6);}
 p.foot('L',cy,lm);p.foot('R',pk,lm);
 // pleated skirt in triangles
 const a=F.tp(-1,.76,3),b=F.tp(1,.76,3),n=6,top=i=>[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n],bots=live.lag('nsk',[...Array(n+1)].map((_,i)=>F.O(200+i*32,512+Math.sin(i/n*3.14)*24)),.5),bot=i=>bots[i];
 p.hold(poly([a,b,...[...Array(n+1)].map((_,i)=>bot(n-i))]));for(let i=0;i<n;i++)p.line(poly([top(i+.5),bot(i),bot(i+1)]),[vi,pk,cy][i%3],3.8);p.line(Q([a,b]),lm,6);
 p.tq([[-.8,.13],[0,.43],[.8,.13]],vi,5);p.tq([[-.98,.42],[0,.52],[.98,.42]],pk,5);p.line(Q([F.tp(0,.17),F.tp(0,.36)]),'#8ff6ff',9);p.line(tri(...F.tp(0,.62),13,3.14),cy,3.6);
 p.neck(vi);p.limb('aL',vi,pk);p.limb('aR',cy,vi);p.cross('aL',.34,lm);p.cross('aR',.34,lm);p.cross('aL',.86,pk);p.cross('aR',.86,cy);p.open('aL',pk);p.open('aR',cy);
 p.face(vi);p.line(Q(p.h((live.wave||[0,0,-14,16,-22,18,-12,8,0,0]).map((y,i)=>[-44+i*88/9,-2+y]))),cy,5);p.mouth(pk);
 p.line(cr(p.h([[-50,6],[-54,-56],[0,-88],[54,-56],[50,6]])),pk,7);for(const k of[-1,1]){p.shape(cr(p.h([[k*46,-16],[k*64,-14],[k*66,18],[k*46,20]]),true),pk,4.5);const q=p.H(k*26,-44);p.line(tri(q[0],q[1],11,k*.35),lm,3.6);}
 return[p.out(),cy,pk];}

function ginger(){const F=fig({headP:[292,150],hr:-7,neck:[300,202],chest:[304,264],waist:[296,340],hip:[284,430],armL:[[250,232],[182,206],[182,112]],armR:[[354,230],[424,300],[352,376]],legL:[[256,448],[172,590],[158,784]],legR:[[314,448],[400,592],[434,784]],b:{sh:55,hi:58,leg:1.1}}),p=pen(F);
 const O='#ff7a1a',Y='#ffc93d',bl='#2a8bff',wh='#ffe9c2';
 // bass rings off the hips
 for(const k of[-1,1])[0,1,2].forEach(i=>{const x=284+F.ox*.5+k*(104+i*30+(live.kick||0)*(8+i*9)),r=52+i*20;p.line(`M${x-k*10},${440-r}Q${x+k*(18+i*5)},${440} ${x-k*10},${440+r}`,[Y,O,bl][i],5-i*.8);});
 [[0,O,7],[1,Y,5],[2,O,5],[3,Y,4]].forEach(([i,c,w])=>{const g=i*15;p.line(cr(live.lag('g'+i,p.h([[14,-62],[66,-112+g],[132-g,-76+g],[142-g,14],[176-g*1.3,84-g*.3],[150-g,152-g*1.4]]))),c,w);});
 p.limb('lL',O,Y);p.limb('lR',Y,O);p.torso(O,Y,.75);
 for(const l of['lL','lR']){p.limb(l,O,O,.6,.98,6,5.5);p.cross(l,.6,Y,8,6);p.zig(l,.65,.96,8,bl,.75,4);}p.foot('L',O,bl);p.foot('R',O,bl);p.cross('lR',.36,bl,3,7);
 // shorts
 for(const l of['lL','lR'])p.limb(l,Y,Y,.12,.24,5);p.side(.78,Y,Y);p.hold(cr([F.tp(-1,.78,4),F.tp(1,.78,4),F.O(334,476),F.O(290,500),F.O(286,500),F.O(236,476)],true));p.line(Q([F.O(287,452),F.O(286,498)]),Y,3.6);p.cross('lL',.24,Y,6,5);p.cross('lR',.24,Y,6,5);
 p.tp([[-1,.78,5],[0,.8],[1,.78,5]],bl,8);{const q=F.tp(0,.795);p.shape(poly([[q[0]-13,q[1]-10],[q[0]+13,q[1]-10],[q[0]+13,q[1]+10],[q[0]-13,q[1]+10]]),Y,4);}
 p.tp([[-.98,.22],[-.5,.2],[0,.27],[.5,.2],[.98,.22]],O,5);p.tp([[-.98,.47],[0,.5],[.98,.47]],O,5);
 for(const k of[-1,1]){p.tp([[k*.4,.07],[k*.52,.24],[k*.56,.42],[k*.66,.56,4],[k*1.02,.54,8]],Y,4.5);}
 p.neck(O);p.limb('aL',Y,O);p.limb('aR',O,Y);p.cross('aL',.8,bl,4,6);p.cross('aR',.8,bl,4,6);p.cross('aR',.28,O,4,6);p.open('aL',Y,[-.28,.16],42);p.fist('aR',bl,15,8);
 p.face(O);p.line(cr(p.h([[-42,-12],[-24,-24],[-6,-12],[12,-26],[28,-12],[42,-18]])),O,4);
 p.line(cr(p.h([[-28,4],[-18,-4],[-8,4]])),bl,4.5);p.line(cr(p.h([[8,2],[18,-7],[29,1]])),bl,4.5);p.mouth(Y,[[-13,28],[1,42],[15,26]]);p.line(Q(p.h([[-13,28],[15,26]])),Y,3.6);
 p.shape(cr(p.h([[-46,-54],[-20,-66],[0,-62],[20,-66],[46,-54],[42,-30],[18,-28],[0,-38],[-18,-28],[-42,-30]]),true),bl,6);p.line(Q(p.h([[-30,-52],[-38,-38]])),'#9fd2ff',3.6);p.line(Q(p.h([[24,-54],[14,-38]])),'#9fd2ff',3.6);
 return[p.out(),O,bl];}

function cherry(){const F=fig({headP:[296,150],hr:-9,neck:[304,202],chest:[310,264],waist:[302,338],hip:[288,422],armL:[[258,230],[186,178],[196,84]],armR:[[362,230],[432,186],[464,96]],legL:[[262,440],[214,600],[258,776]],legR:[[318,440],[396,594],[470,764]],b:{sh:50,wa:27,hi:52}}),p=pen(F);
 const R='#ff2244',cr_='#ffe6cf',pk='#ff7fa6',dr='#d1123a';
 p.limb('lL',R,R);p.limb('lR',R,R);p.torso(R,R);for(const l of['lL','lR']){p.cross(l,.3,cr_,3,6);p.cross(l,.33,cr_,3,3.4);for(let i=0;i<4;i++){const q=F[l].at(.42+i*.075);p.dot(...q,3.4,pk);}p.limb(l,R,R,.72,.98,4);p.cross(l,.72,cr_,6,5);p.zig(l,.76,.95,5,cr_,.6,3.4);p.line(Q([p.at(l,.1,0),p.at(l,.3,0)]),dr,3.4);}
 p.foot('L',R,0,1);p.foot('R',R,0,1);
 // two scalloped skirt tiers made of circles
 const tier=(x0,x1,y,dy,n,c,w,ty,t0,t1)=>{const pts=live.lag('c'+n,[...Array(n+1)].map((_,i)=>F.O(x0+(x1-x0)*i/n,y+Math.sin(i/n*3.1416)*dy)),.5),pt=u=>pts[Math.round(u*n)];let d=`M${P(...F.tp(t0,ty,3))}L${P(...pt(0))}`;for(let i=0;i<n;i++){const a=pt(i/n),b=pt((i+1)/n),r=Math.hypot(b[0]-a[0],b[1]-a[1])/2;d+=`A${r},${r} 0 0 0 ${P(...b)}`;}d+=`L${P(...F.tp(t1,ty,3))}`;p.hold(d+'Z');p.line(d,c,w);for(let i=1;i<n;i++){const a=pt(i/n),t=F.tp(t0+(t1-t0)*i/n,ty+.08);p.line(Q([t,a]),c,2.6);}};
 tier(164,412,524,18,9,cr_,4.5,.8,-1,1);tier(188,388,486,16,7,R,5.5,.76,-1,1);
 p.tp([[-1,.25],[-.5,.2],[0,.3],[.5,.2],[1,.25]],cr_,5.5);p.tp([[-1,.74,3],[0,.82],[1,.74,3]],cr_,5);p.tp([[-.55,.4],[-.5,.6],[-.6,.76]],dr,3.6);p.tp([[.55,.4],[.5,.6],[.6,.76]],dr,3.6);
 for(let i=0;i<5;i++){const t=.4+i*.065;p.tq([[-.2,t],[.2,t+.04]],cr_,3.2);p.tq([[.2,t],[-.2,t+.04]],cr_,3.2);}
 p.neck(R);p.tp([[-.42,.07],[0,.1],[.42,.07]],R,5);{const q=F.tp(0,.13);p.line(`M${q[0]},${q[1]+13}C${q[0]-22},${q[1]-2} ${q[0]-10},${q[1]-14} ${q[0]},${q[1]-4}C${q[0]+10},${q[1]-14} ${q[0]+22},${q[1]-2} ${q[0]},${q[1]+13}Z`,pk,3.6);}
 for(const[l,s]of[['aL',1],['aR',-1]]){p.limb(l,pk,pk,.3,.62);p.limb(l,R,R,.6,1,2);p.cross(l,.6,cr_,6,5);p.ring(...F[l].at(.16),25,R,5.5,BD);p.ring(...F[l].at(.16),15,pk,3);p.open(l,R);}
 // bob
 p.shape(cr(p.h([[0,-76],[-46,-58],[-64,-10],[-62,40],[-36,66],[-34,20],[-40,-20],[0,-34],[40,-20],[34,20],[36,66],[62,40],[64,-10],[46,-58]]),true),R,6);p.face(pk,[[-36,-22],[-32,18],[-15,46],[0,56],[15,46],[32,18],[36,-22],[14,-26],[-14,-26]]);
 p.line(cr(p.h([[-38,-16],[-20,-34],[-6,-16],[10,-36],[24,-18],[38,-24]])),R,4.5);p.line(cr(p.h([[-28,5],[-18,-5],[-8,5]])),cr_,4.5);p.line(Q(p.h([[-29,3],[-35,-3]])),cr_,3.4);{const q=p.H(18,4);p.ring(...q,7,cr_,4);}
 p.line(cr(p.h([[-10,32],[-4,29],[0,32],[4,29],[10,32],[0,40]]),true),R,4);
 {const[x,y]=p.H(-14,-84);for(const k of[-1,1])p.shape(`M${x},${y}C${x+k*14},${y-32} ${x+k*50},${y-28} ${x+k*42},${y+2}C${x+k*38},${y+22} ${x+k*14},${y+14} ${x},${y}Z`,cr_,4.5);p.ring(x,y,6,cr_,4,BD);}
 {const a=p.H(66,-44),b=p.H(88,-28),t=p.H(62,-92);p.line(`M${P(...a)}Q${a[0]+4},${a[1]-28} ${P(...t)}Q${b[0]+4},${b[1]-40} ${P(...b)}`,'#5dff7a',3.6);p.ring(a[0],a[1]+6,15,R,5,BD);p.ring(b[0],b[1]+8,15,R,5,BD);p.dot(a[0]-4,a[1]+1,2.6,cr_);p.dot(b[0]-4,b[1]+3,2.6,cr_);}
 return[p.out(),R,pk];}

function sage(){const F=fig({headP:[284,214],hr:-12,neck:[298,262],chest:[308,320],waist:[306,392],hip:[292,474],armL:[[262,292],[180,320],[124,254]],armR:[[362,284],[436,248],[504,292]],legL:[[262,490],[170,612],[206,784]],legR:[[322,490],[448,560],[528,690]],b:{sh:52,wa:31,hi:52}}),p=pen(F);
 const m='#2dffb0',pk='#ff4fa8',gd='#ffd24a',dm='#18b98a';
 // brush-stroke swirls and tail
 [[0,m,5],[1,pk,3.6]].forEach(([i,c,w])=>{p.line(cr([[64+i*18,560],[36+i*20,470],[60+i*18,380+i*10],[118+i*4,350+i*14]]),c,w);p.line(cr([[566-i*18,470],[584-i*22,390],[552-i*16,310+i*12],[500-i*4,330+i*10]]),c,w);});
 {const c=live.lag('st',[[330,488],[395,492],[461,462],[494,417],[490,372],[506,338]].map(q=>F.O(...q))),W=[18,21,28,24,22,4],l=[],r=[];c.forEach((q,i)=>{const a=c[Math.max(0,i-1)],b=c[Math.min(5,i+1)],m2=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=-(b[1]-a[1])/m2,ny=(b[0]-a[0])/m2;l.push([q[0]+nx*W[i],q[1]+ny*W[i]]);r.push([q[0]-nx*W[i],q[1]-ny*W[i]]);});p.shape(cr([...l,...r.slice().reverse()],true),m,5.5);[2,3,4].forEach(i=>p.line(Q([[l[i][0]*.85+r[i][0]*.15,l[i][1]*.85+r[i][1]*.15],[l[i][0]*.15+r[i][0]*.85,l[i][1]*.15+r[i][1]*.85]]),pk,3.6));}
 [[0,m,6.5],[1,dm,4.5],[2,m,4.5]].forEach(([i,c,w])=>{const g=i*17;p.line(cr(live.lag('s'+i,p.h([[10,-60],[78,-96+g],[134-g,-40+g*.4],[116-g,40],[146-g*1.2,104-g*.5],[118-g,150-g]]))),c,w);});
 const pant=t=>4+Math.sin(t*3.1)*24+t*4;p.limb('lL',pk,pk,.88,1,2);p.limb('lR',pk,pk,.88,1,2);
 p.torso(gd,gd,.75);p.limb('lL',m,m,.02,.9,pant);p.limb('lR',m,m,.02,.9,pant);p.hold(cr([F.tp(-1,.84,6),F.tp(1,.84,6),F.O(352,508),F.O(300,540),F.O(288,540),F.O(234,518)],true));for(const[u,l,k]of[[-1,'lL',1],[1,'lR',-1]])p.line(cr([F.tp(u,.84,6),F.tp(u,.95,9),p.at(l,.05,k,pant(.05))]),m,5.5);
 for(const l of['lL','lR']){p.cross(l,.9,m,16,5.5);[.34,.5,.66].forEach((t,i)=>p.line(cr([p.at(l,t,l==='lL'?1:-1,18),p.at(l,t+.07,l==='lL'?.3:-.3),p.at(l,t+.1,l==='lL'?-.2:.2)]),dm,3.4));}
 p.tp([[-1,.84,6],[0,.88],[1,.84,6]],pk,6);{const q=F.tp(0,.885);p.line(cr([q,[q[0]-22,q[1]+30],[q[0]-14,q[1]+58]]),pk,4);p.line(cr([q,[q[0]+18,q[1]+28],[q[0]+30,q[1]+54]]),pk,4);}
 // bare feet
 for(const[l,k,r]of[['lL',-1,0],['lR',1,-.55]]){const q=F[l].at(1),g=(x,y)=>[q[0]+k*(x*Math.cos(r)-y*Math.sin(r)),q[1]+x*Math.sin(r)+y*Math.cos(r)];p.shape(cr([[-10,-8],[-13,14],[-6,24],[34,26],[50,20],[30,8],[12,-8]].map(v=>g(...v)),true),gd,4.5);}
 p.tp([[-1,.24,2],[0,.23],[1,.24,2]],m,5.5);p.tp([[-1,.46,2],[0,.48],[1,.46,2]],pk,5.5);{const q=F.tp(0,.7);p.dot(...q,3,gd);}
 p.neck(gd);for(const l of['aL','aR']){p.limb(l,gd,gd);[.72,.79,.86,.93].forEach(t=>p.cross(l,t,pk,3,4.2,3));p.open(l,gd);}
 for(const k of[-1,1]){p.shape(cr(p.h([[k*50,-24],[k*56,-100],[k*50,-102],[k*12,-62]])),m,5.5);p.line(cr(p.h([[k*44,-52],[k*47,-80],[k*26,-64]])),pk,3.8);}
 p.face(gd);p.line(cr(p.h([[-50,56],[-54,0],[-34,-50],[0,-66],[34,-50],[52,-2],[48,40]])),m,6);p.line(cr(p.h([[-42,-8],[-22,-30],[-6,-8],[8,-32],[24,-12],[42,-22]])),m,4.5);
 for(const k of[-1,1]){p.line(cr(p.h([[k*8,4],[k*18,-4],[k*31,-2],[k*20,8]]),true),gd,3.8);p.line(Q(p.h([[k*19,-3],[k*19,7]])),pk,3.4);p.line(Q(p.h([[k*24,22],[k*44,18]])),pk,3);p.line(Q(p.h([[k*24,29],[k*42,30]])),pk,3);}
 p.line(cr(p.h([[-12,33],[-6,39],[0,33],[6,39],[13,31]])),m,4);
 return[p.out(),m,pk];}

function cadence(){const F=fig({headP:[290,262],hr:-3,hk:.86,neck:[296,312],chest:[300,366],waist:[296,432],hip:[288,504],armL:[[240,340],[166,410],[186,318]],armR:[[356,338],[430,322],[496,330]],legL:[[258,520],[190,646],[160,784]],legR:[[318,520],[392,646],[428,784]],b:{sh:60,ch:52,wa:41,hi:54,arm:1.5,leg:1.28}}),p=pen(F);
 const pk='#ff2d7e',rd='#ff1f3a',w='#f4f0ff',pu='#8a5cff';
 // impact marks
 // hood behind the head
 p.shape(Q(p.h([[-54,60],[-68,4],[-50,-60],[0,-86],[50,-60],[68,4],[54,60]])),pu,5.5);
 p.limb('lL',w,w);p.limb('lR',w,w);
 for(const l of['lL','lR']){p.line(Q([p.at(l,.3,.2),p.at(l,.36,.45),p.at(l,.42,.2)]),pu,3.4);p.line(Q([p.at(l,.3,-.2),p.at(l,.36,-.45),p.at(l,.42,-.2)]),pu,3.4);p.cross(l,.64,pk,2,5,3);p.cross(l,.68,pk,2,5,3);p.limb(l,pu,pu,.76,.98,7);p.cross(l,.76,pu,8,5,3);p.zig(l,.8,.96,5,pk,.7,3.8);}
 p.foot('L',pu,pk);p.foot('R',pu,pk);p.torso(w,w,.75);
 // abs as a grid of blocks
 for(let i=0;i<3;i++)for(const k of[-1,1]){const t=.5+i*.09;p.tq([[k*.08,t],[k*.5,t-.006],[k*.46,t+.068],[k*.08,t+.074]],pu,3.4,true);}
 for(const l of['lL','lR'])p.limb(l,pk,pk,.12,.27,6);p.side(.8,pk,pk,6);p.hold(poly([F.tp(-1,.8,5),F.tp(1,.8,5),F.O(330,540),F.O(290,560),F.O(284,560),F.O(240,540)]));p.cross('lL',.27,pk,7,6,2);p.cross('lR',.27,pk,7,6,2);p.tq([[-1,.8,5],[1,.8,5]],w,7);p.line(Q([F.O(288,520),F.O(287,558)]),pk,3.4);
 p.tq([[-.98,.22],[-.5,.14],[-.34,.24],[.34,.24],[.5,.14],[.98,.22]],pk,5);p.tq([[-.98,.44],[.98,.44]],pk,5.5);{const q=F.tp(0,.33);p.line(`M${q[0]},${q[1]-15}V${q[1]+17}M${q[0]-10},${q[1]-5}H${q[0]+10}`,w,4.5);}
 for(const k of[-1,1])p.tq([[k*.4,.05],[k*.72,.3],[k*.78,.6,3],[k*.86,.84,14],[k*1.06,.84,20],[k*1.06,.5,14],[k*1,.17,7]],pu,5.5);
 p.neck(w);p.limb('aL',w,w,0,.94);p.limb('aR',w,w,0,.94);for(const l of['aL','aR'])p.line(cr([p.at(l,.14,.5),p.at(l,.24,.75),p.at(l,.34,.4)]),pu,3.4);
 const glove=(x,y,r,a,k)=>{const g=q=>q.map(([u,v])=>[x+(u*Math.cos(a)-k*v*Math.sin(a))*r,y+(u*Math.sin(a)+k*v*Math.cos(a))*r]);p.shape(poly(g([[-.8,-.5],[-.3,-1],[.55,-1],[1.15,-.45],[1.15,.4],[.6,.95],[-.35,.95],[-.8,.55]])),rd,6.5);p.line(Q(g([[-.35,.45],[-.1,.05],[.5,.1],[.55,.5],[.15,.75]])),pk,4.5);p.shape(poly(g([[-1.35,-.55],[-.85,-.55],[-.85,.6],[-1.35,.6]])),w,4.5);p.line(Q(g([[.1,-.72],[.62,-.7]])),w,4);};
 const jab=(l,k)=>{const L=F[l],[s0,e0,w0]=L.J,a=Math.atan2(w0[1]-e0[1],w0[0]-e0[0]),x=Math.min(1,Math.hypot(w0[0]-s0[0],w0[1]-s0[1])/170),r=30+x*x*17;glove(w0[0]+Math.cos(a)*r*.62,w0[1]+Math.sin(a)*r*.62,r,a,k);return x;};const xl=Math.hypot(F.aL.J[2][0]-F.aL.J[0][0],F.aL.J[2][1]-F.aL.J[0][1]),xr=Math.hypot(F.aR.J[2][0]-F.aR.J[0][0],F.aR.J[2][1]-F.aR.J[0][1]);if(xl<=xr)jab('aL',1);else jab('aR',1);
 p.face(w,[[-40,-24],[-38,18],[-20,48],[0,56],[20,48],[38,18],[40,-24],[24,-58],[-24,-58]]);p.shape(Q(p.h([[-42,46],[-48,-20],[-30,-60],[0,-68],[30,-60],[48,-20],[42,46]])),'#c98a5e',5.5,'none');p.line(Q(p.h([[-44,-20],[-24,-26],[-12,-18],[4,-27],[18,-18],[44,-22]])),'#c98a5e',4.5);
 for(const k of[-1,1]){const[x,y]=p.H(k*22,6);p.ring(x,y,18.5,w,4.5,BD);const q=[];for(let i=0;i<=44;i++){const a=i/44*Math.PI*5*k,r=14*i/44;q.push([x+Math.cos(a)*r,y+Math.sin(a)*r]);}p.line(Q(q),rd,3);}
 p.line(Q(p.h([[-9,38],[10,37]])),pk,4);if(xl<=xr)jab('aR',1);else jab('aL',-1);
 return[p.out(),pk,pu];}

function drifa(){const F=fig({headP:[298,166],hk:.8,neck:[300,216],chest:[300,280],waist:[300,356],hip:[298,440],armL:[[240,246],[156,210],[142,110]],armR:[[360,246],[444,210],[458,110]],legL:[[266,458],[204,612],[178,784]],legR:[[330,458],[396,612],[424,784]],b:{sh:62,ch:54,wa:38,hi:54,arm:1.42,leg:1.18}}),p=pen(F);
 const ic='#56d4ff',w='#f2fbff',gd='#ffe08a',st_='#7a9cff';
 // shard halo
 for(const k of[-1,1])[[150,330,214,300,170,392],[170,430,232,440,178,500],[140,250,196,214,160,300]].forEach((q,i)=>{const s=poly([[300+k*(q[0]+34),q[1]],[300+k*(q[2]+34),q[3]],[300+k*(q[4]+34),q[5]]]);p.line(s,[ic,st_,w][i],4);});
 // angular hair
 for(const k of[-1,1]){[[0,gd,6.5],[1,w,4.5],[2,gd,4]].forEach(([i,c,z])=>{const g=i*17;p.line(Q(live.lag('d'+k+i,p.h([[k*20,-62],[k*(74-g*.6),-26+g*.4],[k*(92-g),70],[k*(122-g*1.2),150-g*.4],[k*(104-g),216-g],[k*(140-g*1.5),286-g*1.6]]))),c,z);});}
 p.limb('lL',st_,st_);p.limb('lR',st_,st_);p.torso(w,w,.75);
 for(const l of['lL','lR']){const L=l==='lL'?1:-1;p.line(Q([p.at(l,.24,.9),p.at(l,.34,-.7),p.at(l,.46,.8)]),st_,3.4);p.limb(l,ic,ic,.62,.98,7);[.64,.72,.8,.88].forEach(t=>{p.cross(l,t,w,8,4.2,2);const q=F[l].at(t);p.line(poly([[q[0]-7,q[1]-6],[q[0]+7,q[1]-6],[q[0]+7,q[1]+7],[q[0]-7,q[1]+7]]),ic,3);});}
 p.foot('L',ic,w);p.foot('R',ic,w);
 for(const l of['lL','lR'])p.limb(l,ic,ic,.11,.2,5);p.side(.8,ic,ic);p.hold(poly([F.tp(-1,.8,5),F.tp(1,.8,5),F.O(344,478),F.O(302,500),F.O(294,500),F.O(250,478)]));p.cross('lL',.2,ic,7,5.5,2);p.cross('lR',.2,ic,7,5.5,2);
 p.tq([[-1,.8,6],[1,.8,6]],w,7);[-.92,-.68,-.44,.44,.68,.92].forEach(u=>{const q=F.tp(u,.79);p.line(Q([[q[0]-7,q[1]],[q[0],q[1]-19],[q[0]+7,q[1]]]),w,3.4);});{const[x,y]=F.tp(0,.8);p.shape(poly([[x-19,y-16],[x+19,y-16],[x+19,y+16],[x-19,y+16]]),ic,5);p.line(`M${x},${y-9}V${y+9}M${x-8},${y-5}L${x+8},${y+5}M${x+8},${y-5}L${x-8},${y+5}`,w,3);}
 for(let i=0;i<2;i++)for(const k of[-1,1]){const t=.52+i*.1;p.tq([[k*.06,t],[k*.44,t-.02],[k*.38,t+.06],[k*.06,t+.08]],st_,3.2,true);}
 p.tq([[-.98,.22],[-.52,.13],[-.26,.25],[0,.19],[.26,.25],[.52,.13],[.98,.22]],ic,5);p.tq([[-.98,.42],[0,.49],[.98,.42]],ic,5.5);p.tq([[-.72,.3],[0,.4],[.72,.3]],st_,3.6);[-.7,-.35,0,.35,.7].forEach(u=>p.dot(...F.tp(u,.455-Math.abs(u)*.05),3,w));
 p.neck(w);[-.5,-.17,.17,.5].forEach(u=>{const q=F.tp(u,.05);p.line(Q([[q[0]-6,q[1]+3],[q[0]+u*14,q[1]-15],[q[0]+6,q[1]+3]]),ic,3.2);});
 for(const l of['aL','aR']){p.limb(l,w,w);p.cross(l,.27,ic,3,5,3);p.limb(l,ic,ic,.64,.98,3);[.7,.8,.9].forEach(t=>{for(const u of[1,-1]){const a=p.at(l,t-.02,u,3),b=p.at(l,t,u,17),c=p.at(l,t+.03,u,3);p.line(Q([a,b,c]),w,3.2);}});p.fist(l,w,20,6);}
 p.face(w,[[-36,-44],[-40,0],[-22,44],[0,62],[22,44],[40,0],[36,-44],[0,-50]]);
 for(const k of[-1,1]){p.line(poly(p.h([[k*5,2],[k*36,-14],[k*30,10],[k*24,46],[k*16,12]])),ic,4.5);p.line(Q(p.h([[k*12,2],[k*27,-3]])),w,4);}
 p.line(poly(p.h([[0,-46],[6,-22],[0,-8],[-6,-22]])),ic,3.6);p.line(poly(p.h([[-13,28],[13,28],[10,48],[-10,48]])),st_,4);p.line(Q(p.h([[-44,10],[-42,-34],[0,-64],[42,-34],[44,10]])),gd,5.5);
 [[-32,-62,-46,-96],[-14,-72,-18,-116],[14,-72,18,-116],[32,-62,46,-96]].forEach(q=>p.line(Q(p.h([[q[0]-8,q[1]+4],[q[2],q[3]],[q[0]+8,q[1]+2]])),ic,4));
 return[p.out(),ic,gd];}
export const cast={neon,ginger,cherry,sage,cadence,drifa};
