'use strict';
(function(){
const R=window.PCRules;
const noop=()=>{};
const AU=window.PCAudio||{};
['init','setMode','resetCourse','pushTempo','keyChange','bank','sfx','feudSilence','grace','tag','weddingWon','runLost'].forEach(k=>{if(typeof AU[k]!=='function')AU[k]=noop;});
if(typeof AU.toggleMute!=='function')AU.toggleMute=()=>false;
if(typeof AU.isMuted!=='function')AU.isMuted=()=>false;
const au=(fn,...a)=>{try{return AU[fn](...a);}catch(e){console.warn('audio',fn,e);}};

// ---------------------------------------------------------------- palette
const C={card:'#F2EBDD',walnut:'#3B2F27',ink:'#1F2A44',pencil:'#8C8A84',red:'#C2412D',gold:'#C9A23A'};
const FELL="'IM Fell English',serif", HAND="Kalam,cursive", FELLI='@italic';
const fontOf=(f,size)=>f===FELLI?`italic ${size}px 'IM Fell English',serif`:`${size}px ${f}`;

// ---------------------------------------------------------------- canvas + layout
const cv=document.getElementById('c'),ctx=cv.getContext('2d');
let W,H,DPR,LW,LH,portrait,scale,offX,offY;
function resize(){DPR=Math.min(2,window.devicePixelRatio||1);W=innerWidth;H=innerHeight;
  cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);cv.style.width=W+'px';cv.style.height=H+'px';
  portrait=W/H<1.1;LW=portrait?900:1600;LH=portrait?1600:900;scale=Math.min(W/LW,H/LH);offX=(W-LW*scale)/2;offY=(H-LH*scale)/2;}
addEventListener('resize',resize);resize();
const CARD_ROT=-0.6*Math.PI/180;
function lay(){const n=S.wedding?S.wedding.chairs:6;
  if(!portrait){const r=n===8?205:210;return {cx:560,cy:n===8?385:400,r,ring:r+(n===8?66:58),card:{x:32,y:32,w:1536,h:836},bar:{x0:110,x1:1010,y:806},barRows:1,barGap:106,col:{x:1090,w:450}};}
  const r=n===8?215:225;return {cx:450,cy:615,r,ring:r+(n===8?62:56),card:{x:32,y:32,w:836,h:1536},bar:{x0:70,x1:830,y:1080},barRows:2,barGap:124,col:null};}
function toLogical(px,py){let x=(px-offX)/scale,y=(py-offY)/scale;const cx=LW/2,cy=LH/2,c=Math.cos(-CARD_ROT),s=Math.sin(-CARD_ROT);
  const dx=x-cx,dy=y-cy;return [cx+dx*c-dy*s,cy+dx*s+dy*c];}

// ---------------------------------------------------------------- seeded noise + ink
function hsh(a,b,c){let h=(Math.imul(a|0,0x27d4eb2d)^Math.imul(b|0,0x165667b1)^Math.imul((c|0)+7,0x9e3779b1))>>>0;
  h=Math.imul(h^(h>>>15),0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;return (h>>>0)/4294967296;}
function jit(seed,v,t){const i=Math.floor(t),f=t-i,u=f*f*(3-2*f);return hsh(seed,i,v)*(1-u)+hsh(seed,i+1,v)*u-.5;}
const strSeed=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h|0;};
let BOIL=0; // current boil variant for boiling things
const pen={c:C.ink,w:2,a:1,amp:1.2,v:0,dbl:true};
function setPen(c,w=2,v=0,a=1,amp=1.2,dbl=true){pen.c=c;pen.w=w;pen.v=v;pen.a=a;pen.amp=amp;pen.dbl=dbl;}
function wob(pts,closed,seed,upto=1){ // pts: dense [x,y]
  const n=pts.length;if(n<2)return;let total=0;const L=[0];for(let i=1;i<n;i++){total+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);L.push(total);}
  const lim=total*upto;const out=[];
  for(let i=0;i<n;i++){if(L[i]>lim)break;const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)];let nx=-(b[1]-a[1]),ny=b[0]-a[0];const l=Math.hypot(nx,ny)||1;nx/=l;ny/=l;
    const o=jit(seed,pen.v,L[i]/14)*2*pen.amp;out.push([pts[i][0]+nx*o,pts[i][1]+ny*o]);}
  const draw=(dx,dy,alpha)=>{ctx.globalAlpha=alpha;ctx.beginPath();out.forEach((p,i)=>i?ctx.lineTo(p[0]+dx,p[1]+dy):ctx.moveTo(p[0]+dx,p[1]+dy));if(closed&&upto>=1)ctx.closePath();ctx.stroke();};
  ctx.save();ctx.strokeStyle=pen.c;ctx.lineWidth=pen.w;ctx.lineCap='round';ctx.lineJoin='round';
  draw(0,0,pen.a);if(pen.dbl)draw(.6,.5,pen.a*.35);ctx.restore();}
function sampleLine(x1,y1,x2,y2){const n=Math.max(2,Math.ceil(Math.hypot(x2-x1,y2-y1)/7));const p=[];for(let i=0;i<=n;i++)p.push([x1+(x2-x1)*i/n,y1+(y2-y1)*i/n]);return p;}
function sampleArc(cx,cy,rx,ry,a0,a1){const n=Math.max(8,Math.ceil(Math.abs(a1-a0)*Math.max(rx,ry)/7));const p=[];for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;p.push([cx+Math.cos(a)*rx,cy+Math.sin(a)*ry]);}return p;}
function iLine(x1,y1,x2,y2,seed){wob(sampleLine(x1,y1,x2,y2),false,seed);}
function iCircle(cx,cy,r,seed,upto=1){wob(sampleArc(cx,cy,r,r,0,Math.PI*2),true,seed,upto);}
function iEllipse(cx,cy,rx,ry,seed){wob(sampleArc(cx,cy,rx,ry,0,Math.PI*2),true,seed);}
function iArc(cx,cy,r,a0,a1,seed,ry){wob(sampleArc(cx,cy,r,ry||r,a0,a1),false,seed);}
function iPoly(pts,closed,seed){const d=[];for(let i=0;i<pts.length-(closed?0:1);i++){const a=pts[i],b=pts[(i+1)%pts.length];const s=sampleLine(a[0],a[1],b[0],b[1]);if(i)s.shift();d.push(...s);}wob(d,closed,seed);}
function fillBlob(cx,cy,r,seed,color,alpha){ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.beginPath();const n=14;
  for(let i=0;i<=n;i++){const a=i/n*Math.PI*2,rr=r*(.7+.6*hsh(seed,i%n,3));const x=cx+Math.cos(a)*rr,y=cy+Math.sin(a)*rr;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.fill();ctx.restore();}
function text(str,x,y,font,size,color,align='left',alpha=1,rot=0,clip=1){ctx.save();ctx.translate(x,y);if(rot)ctx.rotate(rot);ctx.font=fontOf(font,size);ctx.fillStyle=color;ctx.globalAlpha=alpha;ctx.textAlign=align;ctx.textBaseline='alphabetic';
  if(clip<1){const w=ctx.measureText(str).width;const x0=align==='center'?-w/2:align==='right'?-w:0;ctx.beginPath();ctx.rect(x0-4,-size*1.4,(w+8)*clip,size*2);ctx.clip();}
  ctx.fillText(str,0,0);ctx.restore();}
const RICH=/([0-9][0-9,.]*|×|\+|½)/;
function richParts(str){return str.split(RICH).filter(x=>x!=='').map(p=>({p,f:RICH.test(p)&&/^([0-9][0-9,.]*|×|\+|½)$/.test(p)?HAND:FELL}));}
function richMeasure(str,size){return richParts(str).reduce((a,q)=>a+measure(q.p,q.f,q.f===HAND?size*1.05:size),0);}
function richText(str,x,y,size,color,align='left'){const w=richMeasure(str,size);let cx=align==='center'?x-w/2:align==='right'?x-w:x;
  for(const q of richParts(str)){const sz=q.f===HAND?size*1.05:size;text(q.p,cx,y+(q.f===HAND?1:0),q.f,sz,color,'left');cx+=measure(q.p,q.f,sz);}}
function wrapRich(str,size,maxW){const words=str.split(' '),lines=[];let cur='';for(const w of words){const t=cur?cur+' '+w:w;if(richMeasure(t,size)>maxW&&cur){lines.push(cur);cur=w;}else cur=t;}if(cur)lines.push(cur);return lines;}
function measure(str,font,size){ctx.save();ctx.font=fontOf(font,size);const w=ctx.measureText(str).width;ctx.restore();return w;}
function wrap(str,font,size,maxW){const words=str.split(' '),lines=[];let cur='';for(const w of words){const t=cur?cur+' '+w:w;if(measure(t,font,size)>maxW&&cur){lines.push(cur);cur=w;}else cur=t;}if(cur)lines.push(cur);return lines;}

// card grain texture
const grain=document.createElement('canvas');grain.width=grain.height=256;{const g=grain.getContext('2d'),im=g.createImageData(256,256);
  const vn=(x,y,c)=>{const xi=Math.floor(x/c),yi=Math.floor(y/c),fx=x/c-xi,fy=y/c-yi,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),m=256/c;const h=(a,b)=>hsh(((a%m)+m)%m,((b%m)+m)%m,c);return lerp2(lerp2(h(xi,yi),h(xi+1,yi),u),lerp2(h(xi,yi+1),h(xi+1,yi+1),u),v)-.5;},lerp2=(a,b,t)=>a+(b-a)*t;
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){const n=vn(x,y,4)*1.0+vn(x,y,16)*.8+(hsh(x,y,5)-.5)*1.2;const v=Math.max(0,Math.min(255,190+n*80));const i=(y*256+x)*4;im.data[i]=v;im.data[i+1]=v*.97;im.data[i+2]=v*.92;im.data[i+3]=255;}
  g.putImageData(im,0,0);}
let grainPat=null;

// ---------------------------------------------------------------- guest drawing
function drawGuest(id,x,y,s,face,color,seedBase,gaze){
  const g=R.GUESTS[id];if(!g)return;const look=g.look,seed=seedBase|0,r=26*s*(look==='bowtie'?.82:1);
  const w=Math.max(1.4,2*s);setPen(color,w,pen.v,1,1.1*s);
  // shoulders
  iArc(x,y+r*1.95,r*1.55,Math.PI*1.08,Math.PI*1.92,seed+1,r*.95);
  // head
  iCircle(x,y,r,seed+2);
  // look
  switch(look){
    case 'quiff':wob(sampleArc(x+r*.15,y-r*.95,r*.55,r*.35,Math.PI*.95,Math.PI*2.1),false,seed+3);iArc(x-r*.2,y-r*.85,r*.5,Math.PI*1.1,Math.PI*1.9,seed+4);break;
    case 'perm':for(let i=0;i<5;i++){const a=Math.PI*(1.1+i*.2);iCircle(x+Math.cos(a)*r*.95,y+Math.sin(a)*r*.95,r*.26,seed+10+i);}break;
    case 'bald':iArc(x-r*.18,y+r*.36,r*.2,Math.PI*1.1,Math.PI*1.9,seed+5);iArc(x+r*.18,y+r*.36,r*.2,Math.PI*1.1,Math.PI*1.9,seed+6);iArc(x+r*.55,y-r*.5,r*.25,Math.PI*1.3,Math.PI*1.7,seed+7);break;
    case 'bowtie':{const ny=y+r*1.25;iPoly([[x,ny],[x-r*.55,ny-r*.28],[x-r*.55,ny+r*.28]],true,seed+5);iPoly([[x,ny],[x+r*.55,ny-r*.28],[x+r*.55,ny+r*.28]],true,seed+6);break;}
    case 'hat':iLine(x-r*1.7,y-r*.62,x+r*1.7,y-r*.7,seed+5);iPoly([[x-r*.85,y-r*.64],[x-r*.7,y-r*1.45],[x+r*.75,y-r*1.45],[x+r*.88,y-r*.68]],false,seed+6);break;
    case 'spiky':{for(let i=0;i<5;i++){const a=Math.PI*(1.2+i*.15),b2=a+(hsh(seed,i,8)-.5)*.3;iLine(x+Math.cos(a)*r*.95,y+Math.sin(a)*r*.95,x+Math.cos(b2)*r*1.32,y+Math.sin(b2)*r*1.32,seed+40+i);}
      iPoly([[x-r*2.0,y+r*.45],[x-r*1.96,y+r*1.25],[x-r*1.56,y+r*1.25],[x-r*1.52,y+r*.45]],false,seed+6);iLine(x-r*1.98,y+r*.62,x-r*1.54,y+r*.62,seed+7);break;}
    case 'bun':iCircle(x,y-r*1.28,r*.36,seed+5);iArc(x,y,r*1.02,Math.PI*1.15,Math.PI*1.85,seed+6);break;
    case 'parting':iArc(x,y-r*.05,r*1.03,Math.PI*1.05,Math.PI*1.95,seed+5);iLine(x-r*.3,y-r*.98,x-r*.05,y-r*.45,seed+6);
      iPoly([[x,y+r*1.12],[x-r*.13,y+r*1.5],[x,y+r*2],[x+r*.13,y+r*1.5]],true,seed+7);break;
    case 'glasses':iCircle(x-r*.38,y-r*.08,r*.25,seed+5);iCircle(x+r*.38,y-r*.08,r*.25,seed+6);iLine(x-r*.13,y-r*.1,x+r*.13,y-r*.1,seed+7);break;
    case 'bob':wob(sampleArc(x,y,r*1.18,r*1.12,Math.PI*.78,Math.PI*2.22),false,seed+5);iLine(x-r*1.0,y+r*.68,x-r*.62,y+r*.75,seed+6);iLine(x+r*1.0,y+r*.68,x+r*.62,y+r*.75,seed+7);break;
    case 'collar':{ctx.save();ctx.fillStyle=color;ctx.globalAlpha=1;ctx.fillRect(x-r*.7,y+r*1.08,r*1.4,r*.3);ctx.fillStyle=C.card;ctx.fillRect(x-r*.16,y+r*1.1,r*.32,r*.24);ctx.restore();break;}
    case 'tophat':iPoly([[x-r*1.2,y-r*.75],[x+r*1.2,y-r*.8]],false,seed+5);iPoly([[x-r*.7,y-r*.77],[x-r*.65,y-r*2.0],[x+r*.68,y-r*2.0],[x+r*.72,y-r*.79]],false,seed+6);break;
    case 'headscarf':wob(sampleArc(x,y-r*.05,r*1.15,r*1.1,Math.PI*.85,Math.PI*2.15),false,seed+5);iPoly([[x-r*.2,y+r*1.05],[x,y+r*1.5],[x+r*.25,y+r*1.05]],false,seed+6);break;
    case 'mic':iLine(x+r*1.3,y+r*.4,x+r*1.05,y+r*1.6,seed+5);iCircle(x+r*1.35,y+r*.22,r*.24,seed+6);break;
  }
  // face
  const ex=r*.36,ey=y-r*.05,my=y+r*.42;const gx=gaze?gaze[0]*r*.07:0,gy=gaze?gaze[1]*r*.07:0;
  const dot=(px,py)=>{ctx.save();ctx.fillStyle=color;ctx.beginPath();ctx.arc(px+gx,py+gy,Math.max(1.6,2.4*s),0,7);ctx.fill();ctx.restore();};
  setPen(color,w,pen.v,1,.6*s,false);
  switch(face){
    case 'grin':dot(x-ex,ey);dot(x+ex,ey);iArc(x,my-r*.22,r*.36,Math.PI*.15,Math.PI*.85,seed+20);break;
    case 'laugh':iArc(x-ex,ey+r*.08,r*.15,Math.PI*1.1,Math.PI*1.9,seed+21);iArc(x+ex,ey+r*.08,r*.15,Math.PI*1.1,Math.PI*1.9,seed+22);
      wob([...sampleLine(x-r*.34,my-r*.1,x+r*.34,my-r*.1),...sampleArc(x,my-r*.1,r*.34,r*.34,0,Math.PI)],true,seed+23);break;
    case 'glare':dot(x-ex,ey+r*.05);dot(x+ex,ey+r*.05);iLine(x-ex-r*.2,ey-r*.3,x-ex+r*.18,ey-r*.14,seed+24);iLine(x+ex+r*.2,ey-r*.3,x+ex-r*.18,ey-r*.14,seed+25);iLine(x-r*.22,my,x+r*.22,my+r*.02,seed+26);break;
    case 'glazed':iLine(x-ex-r*.13,ey,x-ex+r*.13,ey,seed+27);iLine(x+ex-r*.13,ey,x+ex+r*.13,ey,seed+28);iLine(x-r*.18,my,x+r*.18,my,seed+29);break;
    case 'cry':iArc(x-ex,ey+r*.08,r*.15,Math.PI*1.1,Math.PI*1.9,seed+21);iArc(x+ex,ey+r*.08,r*.15,Math.PI*1.1,Math.PI*1.9,seed+22);
      wob([...sampleLine(x-r*.3,my-r*.1,x+r*.3,my-r*.1),...sampleArc(x,my-r*.1,r*.3,r*.3,0,Math.PI)],true,seed+23);
      ctx.save();ctx.fillStyle=color;for(const sx of [-1,1]){ctx.beginPath();ctx.arc(x+sx*(ex+r*.1),ey+r*.42,2.2*s,0,7);ctx.fill();}ctx.restore();break;
    case 'smile':dot(x-ex,ey);dot(x+ex,ey);iArc(x,my-r*.12,r*.24,Math.PI*.2,Math.PI*.8,seed+30);break;
    case 'soft':iArc(x-ex,ey-r*.04,r*.14,Math.PI*.15,Math.PI*.85,seed+31);iArc(x+ex,ey-r*.04,r*.14,Math.PI*.15,Math.PI*.85,seed+32);iArc(x,my-r*.12,r*.22,Math.PI*.2,Math.PI*.8,seed+33);break;
    case 'shock':dot(x-ex,ey);dot(x+ex,ey);iCircle(x,my+r*.02,r*.12,seed+34);break;
    default:dot(x-ex,ey);dot(x+ex,ey);iLine(x-r*.16,my,x+r*.16,my,seed+35);
  }}
function placeCard(id,x,y,s,color,rot,face,seedBase,lift=0){ // a folded place card with face + name
  ctx.save();ctx.translate(x,y-lift);ctx.rotate(rot);
  const w=92*s,h=100*s;setPen(color,1.8,0,1,1);
  ctx.save();ctx.fillStyle=C.card;ctx.fillRect(-w/2,-h/2,w,h);ctx.restore();
  if(lift>0){ctx.save();ctx.globalAlpha=.18;ctx.fillStyle=C.walnut;ctx.fillRect(-w/2+5,-h/2+lift+5,w,h);ctx.restore();ctx.save();ctx.fillStyle=C.card;ctx.fillRect(-w/2,-h/2,w,h);ctx.restore();}
  iPoly([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]],true,seedBase+50);
  iLine(-w/2+5,-h/2+9*s,w/2-5,-h/2+9*s,seedBase+51);
  drawGuest(id,0,-h*.08,.72*s,face||'neutral',color,seedBase);
  text(R.GUESTS[id].name,0,h/2-9*s,HAND,18*s,color,'center');
  if(S.wedding&&S.wedding.locked&&S.wedding.locked.includes(id)){setPen(C.red,1.6,0,.9,1.5);iEllipse(0,0,w*.62,h*.6,seedBase+52);}
  ctx.restore();}

// ---------------------------------------------------------------- state
const S={phase:'boot',wi:0,wedding:null,seats:[],bar:[],tricks:[],pros:[],course:0,ledger:[null,null,null],total:0,moves:0,movesMax:2,served:false,
  stamped:false,stampT:0,notes:[],stains:[],plates:[],bubble:null,flyers:[],tallyShown:0,tally:0,firstTap:false,intro:0,pulse:{},refuse:{},
  inspect:null,hoverT:0,shakeUntil:0,peaceRing:null,scratch:null,seed:(Math.random()*1e9)|0,history:[],ledgerT:[0,0,0],tilt:0,book:null,end:null,overlayT:0,splat:[],copyNote:null};
const P={}; // per-guest anim: x,y,squash,face override
function gp(id){return P[id]||(P[id]={x:LW/2,y:-200,sq:0,face:null,faceUntil:0,dropT:0,seed:strSeed(id)});}
let drag=null,pointer=[0,0],speed=1,now=0;

const DRAFT1=['derek','nan','kev','clive','pauline','jess'];
function startRun(){S.wi=0;S.tricks=[];S.pros=[];S.movesMax=2;S.history=[];S.seed=(Math.random()*1e9)|0;S.firstTap=false;S.rng=R.mulberry32(S.seed);startWedding(0);}
function startWedding(i){const w=R.WEDDINGS[i];S.wi=i;S.wedding=w;S.course=0;S.ledger=[null,null,null];S.total=0;S.tally=0;S.tallyShown=0;S.stamped=false;S.served=false;
  S.notes=[];S.stains=[];S.plates=[];S.bubble=null;S.flyers=[];S.moves=0;S.book=null;S.end=null;S.tilt=0;S.peaceRing=null;S.scratch=null;S.splat=[];S.ledgerT=[0,0,0];
  const all=[...w.guests,...S.pros.filter(p=>!w.guests.includes(p))];
  let seats=i===0?DRAFT1.slice():['derek',...w.guests.filter(g=>g!=='derek'&&g!=='gaz')].slice(0,w.chairs);
  S.seats=seats;S.bar=all.filter(g=>!seats.includes(g));
  const l=lay();all.forEach((id,k)=>{const p=gp(id);p.x=l.cx+(hsh(k,i,9)-.5)*300;p.y=-120-k*30;p.face=null;});
  S.phase='intro';S.intro=now;S.inspect=S.bar.includes('gaz')?'gaz':S.bar[0]||null;
  au('setMode','seating');au('sfx','pen',.9);}

// positions
function chairAngle(i,n){return -Math.PI/2+i*Math.PI*2/n;}
function chairPos(i){const l=lay(),a=chairAngle(i,S.wedding.chairs);return [l.cx+Math.cos(a)*l.ring,l.cy+Math.sin(a)*l.ring];}
function innerPos(i,rad){const l=lay(),a=chairAngle(i,S.wedding.chairs);const rr=rad||l.r-80;return [l.cx+Math.cos(a)*rr,l.cy+Math.sin(a)*rr];}
function barPos(k){const l=lay();if(l.barRows===1)return [l.bar.x0+70+k*l.barGap,l.bar.y-62];const row=k<6?0:1,c=k%6;return [l.bar.x0+70+c*l.barGap,l.bar.y-62+row*150];}
function targetOf(id){const i=S.seats.indexOf(id);if(i>=0)return chairPos(i);const k=S.bar.indexOf(id);if(k>=0)return barPos(k);return [LW/2,-200];}
function facesNow(){return R.reactions(S.seats);}

// ---------------------------------------------------------------- timing helpers
const sleep=ms=>new Promise(r=>setTimeout(r,ms/speed));
const tw=[];function tween(dur,fn,ease){return new Promise(res=>{tw.push({t0:now,dur:dur/speed,fn,ease:ease||(t=>t),res});});}
const easeOutBack=t=>{const c=1.70158*.35,c3=c+1;return 1+c3*Math.pow(t-1,3)+c*Math.pow(t-1,2);};
const easeOut=t=>1-Math.pow(1-t,3);
function lerp(a,b,t){return a+(b-a)*t;}

// ---------------------------------------------------------------- interaction
function hitGuest(x,y){for(const id of [...S.seats].reverse()){if(!id)continue;const p=gp(id);if(Math.hypot(x-p.x,y-p.y)<46)return id;}
  for(const id of S.bar){const p=gp(id);if(Math.abs(x-p.x)<48&&Math.abs(y-p.y)<52)return id;}return null;}
function nearestChair(x,y){let best=-1,bd=70;for(let i=0;i<S.wedding.chairs;i++){const [cx,cy]=chairPos(i);const d=Math.hypot(x-cx,y-cy);if(d<bd){bd=d;best=i;}}return best;}
function overBar(x,y){const l=lay();return y>l.bar.y-130&&y<l.bar.y+(l.barRows===2?170:60)&&x>l.bar.x0-20&&x<l.bar.x1+20;}
function glassHit(x,y){const l=lay();return Math.hypot(x-l.cx,y-l.cy)<52;}
function muteHit(x,y){const m=mutePos();return Math.hypot(x-m[0],y-m[1])<30;}
function mutePos(){const l=lay();return [l.card.x+l.card.w-50,l.card.y+46];}
function canEdit(){return (S.phase==='seat')||(S.phase==='between');}

cv.addEventListener('pointerdown',e=>{au('init');const [x,y]=toLogical(e.clientX,e.clientY);pointer=[x,y];
  if(muteHit(x,y)){au('toggleMute');return;}
  if(S.phase==='resolve'){speed=4;return;}
  if(S.phase==='book'){bookClick(x,y);return;}
  if(S.phase==='lost'||S.phase==='won'){if(S.end&&S.end.again&&Math.abs(x-S.end.again[0])<170&&Math.abs(y-S.end.again[1])<36&&now-S.overlayT>1200){au('sfx','pen',.4);startRun();}return;}
  if(!canEdit())return;
  if(glassHit(x,y)){tryServe();return;}
  const id=hitGuest(x,y);if(!id)return;
  if(S.phase==='between'&&S.moves<=0){gp(id).wiggle=now;au('sfx','hmph');return;}
  const from=S.seats.indexOf(id)>=0?{chair:S.seats.indexOf(id)}:{bar:true};
  drag={id,from,ox:gp(id).x-x,oy:gp(id).y-y};S.inspect=id;au('sfx','pickup');cv.setPointerCapture(e.pointerId);});
cv.addEventListener('pointermove',e=>{const [x,y]=toLogical(e.clientX,e.clientY);pointer=[x,y];
  if(drag){const p=gp(drag.id);p.x=x+drag.ox;p.y=y+drag.oy;return;}
  if(canEdit()||S.phase==='resolve'){const id=hitGuest(x,y);if(id&&id!==S.inspect){S.inspect=id;if(now-S.hoverT>120){au('sfx','hover');S.hoverT=now;}}}
  cv.style.cursor=(canEdit()&&(hitGuest(x,y)||glassHit(x,y)))||muteHit(x,y)?'pointer':'default';});
cv.addEventListener('pointerup',e=>{if(!drag)return;const [x,y]=toLogical(e.clientX,e.clientY);const d=drag;drag=null;drop(d,x,y);});
function refuse(id,msg){gp(id).wiggle=now;au('sfx','hmph');if(msg)S.copyNote={t:now,msg};}
function drop(d,x,y){const id=d.id,before=facesNow(),pre=S.phase==='seat';const locked=S.wedding.locked||[];
  const ch=nearestChair(x,y);let changed=false;
  if(ch>=0){const occ=S.seats[ch];
    if(d.from.chair!=null){if(ch!==d.from.chair){S.seats[d.from.chair]=occ||null;S.seats[ch]=id;changed=true;}}
    else{ // from bar
      if(occ&&locked.includes(occ)){refuse(id,"It's their day. They stay at the table.");return;}
      S.bar=S.bar.filter(g=>g!==id);if(occ)S.bar.push(occ);S.seats[ch]=id;changed=true;}}
  else if(overBar(x,y)&&d.from.chair!=null){
    if(locked.includes(id)){refuse(id,"It's their day. They stay at the table.");return;}
    if(!pre){refuse(id,'No empty chairs once dinner is served.');return;}
    S.seats[d.from.chair]=null;S.bar.push(id);au('sfx','dropBar');gp(id).dropT=now;return;}
  if(!changed){au('sfx','dropBar');return;}
  if(!pre){S.moves--;au('sfx','swap');}else au('sfx','drop');
  gp(id).dropT=now;
  const after=facesNow();let grin=false,glare=false;after.forEach((f,i)=>{if(f!==before[i]||S.seats[i]===id){if(f==='grin'||f==='smile'||f==='soft')grin=true;if(f==='glare')glare=true;}});
  if(glare){au('sfx','hmph');au('grace','glare');}else if(grin){au('sfx','heh');au('grace','grin');}}
function tryServe(){const empty=[];S.seats.forEach((g,i)=>{if(!g)empty.push(i);});
  if(empty.length){empty.forEach(i=>S.pulse[i]=now);au('sfx','hmph');return;}
  serve();}

// ---------------------------------------------------------------- resolution playback
async function serve(){
  S.phase='resolve';S.firstTap=true;S.served=true;speed=1;S.notes=[];S.peaceRing=null;S.scratch=null;S.copyNote=null;
  au('sfx','glass');au('setMode','resolve');au('resetCourse');
  const res=R.resolveCourse(S.seats.slice(),S.tricks.slice());
  const n=S.wedding.chairs;const base=S.total;
  await sleep(240);
  for(let i=0;i<n;i++){S.plates[i]=now;await sleep(40);}
  let b=(S.wi===0&&S.course===0)?650:520,bankN=0,cur=-1;S.bubble=null;S.glassT=now;
  const setFace=(chair,f,ms)=>{const id=S.seats[chair];if(!id)return;const p=gp(id);p.face=f;p.faceUntil=now+ms/speed;p.sq=now;};
  for(const e of res.events){
    switch(e.type){
      case 'start':{const [x,y]=innerPos(0);S.bubble={x,y,v:e.v,show:e.v,a:chairAngle(0,n),scale:1,born:now};break;}
      case 'lap':if(e.lap>0){const [x,y]=innerPos(0,lay().r*.35);S.notes.push({x,y,label:'again',t:now,rot:-.05,c:C.red});}break;
      case 'go':{const to=e.chair,bub=S.bubble;if(!bub)break;au('pushTempo');au('sfx','tick');
        const dur=.25*b;const x0=bub.x,y0=bub.y,[x1,y1]=innerPos(to);
        if(e.how==='across'){S.across={x0,y0,x1,y1,t:now,dur:dur/speed};await tween(dur,t=>{const k=easeOutBack(t);bub.x=lerp(x0,x1,k);bub.y=lerp(y0,y1,k);});}
        else{let a0=bub.a,a1=chairAngle(to,n);if(e.how==='whisper'){while(a1>a0)a1-=Math.PI*2;S.whisper={a0,a1,t:now};}else{while(a1<a0-1e-6)a1+=Math.PI*2;if(a1-a0>Math.PI*2-1e-6&&e.from===to)a1=a0+Math.PI*2;}
          if(e.from<0||Math.abs(a1-a0)<1e-6){bub.x=x1;bub.y=y1;}else{const l=lay(),rr=l.r-80;await tween(dur,t=>{const k=easeOutBack(t);const a=lerp(a0,a1,k);bub.x=l.cx+Math.cos(a)*rr;bub.y=l.cy+Math.sin(a)*rr;});}}
        bub.a=chairAngle(to,n);cur=to;b=Math.max(110,b*.92);break;}
      case 'effect':{const bub=S.bubble;const id=S.seats[e.chair];const [gx,gy]=chairPos(e.chair);
        const big=(e.op==='mul'&&e.vAfter>=e.vBefore*3&&e.vBefore>0)||e.op==='peace';
        const label=e.op==='peace'?'peace.':e.label;const rot=(hsh(e.chair,S.notes.length,4)-.5)*.2;
        const kk=S.notes.filter(q=>q.chair===e.chair).length,abv=Math.sin(chairAngle(e.chair,n))<-.6;
        const kx=S.notes.filter(q=>q.chair===e.chair).reduce((a,q)=>a+measure(q.label,HAND,24)+14,0);
        if(label&&label!=='+0')S.notes.push({x:gx+40+kx,y:abv?gy+6:gy-34,label:e.copied?label+' (as '+R.GUESTS[e.copied].name+')':label,t:now,rot,c:C.red,chair:e.chair});
        // sound + face
        const g=e.copied||e.guest;
        if(e.op==='zero'){S.scratch={t:now};setFace(e.chair,'glare',900);au('feudSilence');}
        else if(e.op==='peace'){setFace(e.chair,'smile',1500);}
        else if(e.op==='half'){setFace(e.chair,'glazed',800);au('sfx','sigh');bub.scale=.8;}
        else if(e.op==='mul'){setFace(e.chair,g==='jess'?'cry':'laugh',900);au('sfx',g==='jess'?'sob':'guffaw');}
        else if(e.op==='add'){setFace(e.chair,'laugh',700);au('sfx','chuckle');}
        else setFace(e.chair,g==='nan'?'laugh':'grin',600);
        if(g==='brenda'&&e.label==='again')au('sfx','psst');
        if(g==='kev')au('sfx','shout');
        const steps=8,v0=e.vBefore,v1=e.vAfter;
        await tween(.4*b,t=>{const k=Math.floor(t*steps)/steps;bub.show=t>=1?v1:Math.round(v0+(v1-v0)*k);bub.v=v1;});
        bub.show=v1;bub.scale=1;
        if(e.op==='peace'){S.peaceRing={t:now,chair:e.chair};const s=S.seats;['graham','linda'].forEach(n2=>{const i2=s.indexOf(n2);if(i2>=0){const p=gp(n2);p.face='soft';p.faceUntil=now+3000;}});
          await sleep(450);au('sfx','organ');au('sfx','aww');au('keyChange');S.shakeUntil=now+180;bub.punch=now;bub.pAmt=1.6;S.stains.push({chair:e.chair,seed:S.stains.length+7});}
        else if(e.op==='mul'&&!big){await sleep(90);S.shakeUntil=now+90;}
        if(big&&e.op!=='peace'){await sleep(220);S.shakeUntil=now+180;au('sfx','crowdLaugh');S.stains.push({chair:e.chair,seed:S.stains.length+3});}
        break;}
      case 'bank':{bankN++;const bub=S.bubble;const v=e.v,times=e.times||1;
        for(let k=0;k<times;k++){S.flyers.push({x0:bub.x,y0:bub.y,t:now+k*60/speed,dur:.35*b/speed,v});}
        bub.punch=now;bub.pAmt=1.25;{const mine=S.notes.filter(q=>q.chair===e.chair);let nt=mine[mine.length-1];if(!nt||nt.bank!=null){const [gx,gy]=chairPos(e.chair);const abv=Math.sin(chairAngle(e.chair,n))<-.6;const kx=mine.reduce((a,q)=>a+measure(q.label,HAND,24)+14,0);nt={x:gx+40+kx,y:abv?gy+6:gy-34,label:'',t:now,rot:0,c:C.red,chair:e.chair};S.notes.push(nt);}nt.bank=times===2?fmt(v)+'+'+fmt(v):fmt(v);nt.bt=now;}
        au('bank',bankN-1,times);if(times===2)au('sfx','cackle');
        const L=e.L;setTimeout(()=>{S.tally=base+L;S.tallyPunch=now;},(.35*b+60)/speed);
        await sleep(.35*b);break;}
      case 'again':{const [gx,gy]=chairPos(e.chair);au('sfx','gavel');S.notes.push({x:gx+40,y:gy-58,label:'once more',t:now,rot:.05,c:C.red,chair:e.chair});await sleep(.5*b);break;}
      case 'cap':S.copyNote={t:now,msg:'The band starts. Nobody can hear a thing.'};break;
      case 'end':break;
    }
  }
  await sleep(260);
  // course end
  const L=res.L;if(S.bubble){const bx=S.bubble.x,by=S.bubble.y;S.splat=[];for(let i=0;i<7;i++)S.splat.push({x:bx,y:by,a:hsh(i,bankN,2)*Math.PI*2,d:20+hsh(i,2,2)*40,r:2+hsh(i,3,2)*5,t:now});}
  S.bubble=null;S.across=null;S.whisper=null;
  S.ledger[S.course]=L;S.ledgerT[S.course]=now;S.total+=L;S.tally=S.total;au('sfx','pen',.4);au('sfx','clatter');au('tag');
  await sleep(500);
  if(!S.stamped&&S.total>=S.wedding.target){S.stamped=true;S.stampT=now;au('sfx','cork');setTimeout(()=>au('sfx','stamp'),120/speed);setTimeout(()=>au('sfx','applause'),200/speed);await sleep(900);}
  speed=1;S.course++;
  if(S.course<3){S.phase='between';S.moves=S.movesMax;au('setMode','seating');S.plates=[];return;}
  // wedding over
  S.history.push({couple:S.wedding.couple,venue:S.wedding.venue,total:S.total,target:S.wedding.target,passed:S.total>=S.wedding.target});
  if(S.total>=S.wedding.target){au('weddingWon');await sleep(1400);
    if(S.wi>=R.WEDDINGS.length-1){S.phase='won';S.overlayT=now;S.end={};au('setMode','book');}
    else openBook();}
  else{S.phase='lost';S.overlayT=now;S.end={};S.plates=[];au('runLost');au('sfx','smash');}
}

// ---------------------------------------------------------------- the little black book
function openBook(){const taken=[...S.pros,...S.tricks];let offers;
  if(S.wi===0)offers=['fenwick','openbar','sue'];else offers=R.offerBook(taken,S.rng);
  S.book={offers,chosen:-1,t:now,boxes:[]};S.phase='book';S.overlayT=now;au('setMode','book');au('sfx','pen',.8);}
function bookClick(x,y){const B=S.book;if(!B||B.chosen>=0||now-B.t<800)return;
  B.boxes.forEach((bx,k)=>{if(B.chosen>=0)return;if(x>bx[0]&&x<bx[0]+bx[2]&&y>bx[1]&&y<bx[1]+bx[3]){B.chosen=k;B.ct=now;const id=B.offers[k];
    if(R.GUESTS[id])S.pros.push(id);else{S.tricks.push(id);if(id==='pencil')S.movesMax=3;}
    au('sfx','pen',.3);setTimeout(()=>au('sfx','crossout'),200);setTimeout(()=>startWedding(S.wi+1),1500);}});}

// ---------------------------------------------------------------- render
let last=performance.now();
function frame(t){const dt=Math.min(.05,(t-last)/1000);last=t;now=t;BOIL=Math.floor(t/180)%3;
  for(let i=tw.length-1;i>=0;i--){const a=tw[i];const p=Math.min(1,(now-a.t0)/a.dur);a.fn(a.ease(p));if(p>=1){tw.splice(i,1);a.res();}}
  update(dt);draw();requestAnimationFrame(frame);}
function update(dt){if(!S.wedding)return;const k=1-Math.exp(-dt*14);
  const all=[...S.seats.filter(Boolean),...S.bar];
  const introT=(now-S.intro)/1000;
  all.forEach((id,idx)=>{const p=gp(id);if(drag&&drag.id===id)return;
    if(S.phase==='intro'&&introT<1.8+idx*.06)return;
    const [tx,ty]=targetOf(id);const wasFar=Math.hypot(tx-p.x,ty-p.y)>3;p.x+=(tx-p.x)*k;p.y+=(ty-p.y)*k;if(wasFar&&Math.hypot(tx-p.x,ty-p.y)<=3&&!p.landed){p.sq=now;p.landed=true;}if(wasFar&&Math.hypot(tx-p.x,ty-p.y)>3)p.landed=false;});
  if(S.phase==='intro'&&introT>2.4){S.phase=S.course===0?'seat':'between';}
  // tally tick
  if(S.tallyShown<S.tally){const d=S.tally-S.tallyShown;S.tallyShown+=Math.max(1,Math.ceil(d*Math.min(1,dt*9)));if(S.tallyShown>S.tally)S.tallyShown=S.tally;}
  else S.tallyShown=S.tally;}
function fmt(n){return R.formatNum?R.formatNum(n):String(n);}
function draw(){ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle=C.walnut;ctx.fillRect(0,0,W,H);
  if(!S.wedding)return;
  ctx.setTransform(DPR*scale,0,0,DPR*scale,DPR*offX,DPR*offY);
  ctx.translate(LW/2,LH/2);ctx.rotate(CARD_ROT);ctx.translate(-LW/2,-LH/2);
  const l=lay(),cd=l.card;
  // card shadow + card
  ctx.save();ctx.fillStyle='rgba(20,12,8,.22)';deckle(cd.x+6,cd.y+6,cd.w,cd.h);ctx.fill();ctx.restore();
  ctx.save();ctx.fillStyle=C.card;deckle(cd.x,cd.y,cd.w,cd.h);ctx.fill();
  if(!grainPat)grainPat=ctx.createPattern(grain,'repeat');ctx.clip();ctx.globalCompositeOperation='multiply';ctx.globalAlpha=.06;ctx.fillStyle=grainPat;ctx.fillRect(cd.x,cd.y,cd.w,cd.h);
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=.05;ctx.strokeStyle=C.pencil;ctx.lineWidth=1;for(let i=0;i<3;i++){ctx.beginPath();const y=cd.y+cd.h*(.2+i*.3);ctx.moveTo(cd.x,y);ctx.bezierCurveTo(cd.x+cd.w*.3,y+12,cd.x+cd.w*.6,y-10,cd.x+cd.w,y+4);ctx.stroke();}
  ctx.restore();
  const introT=S.phase==='intro'?(now-S.intro)/1000:99;
  // table group (tilts when lost)
  ctx.save();
  if(S.phase==='lost'){const p=Math.min(1,(now-S.overlayT)/700);S.tilt=8*easeOutBack(p)*Math.PI/180;ctx.translate(l.cx,l.cy);ctx.rotate(S.tilt);ctx.translate(-l.cx,-l.cy);}
  const shake=now<S.shakeUntil?3:0;if(shake)ctx.translate((hsh(now|0,1,1)-.5)*2*shake,(hsh(now|0,2,1)-.5)*2*shake);
  drawTable(l,introT);
  drawGuests(l,introT,'seated');
  if(S.phase==='lost')drawCrumbs(l);
  ctx.restore();
  drawBar(l,introT);
  if(l.col)drawColumn(l,introT);else drawHeaderPortrait(l,introT);
  drawGuests(l,introT,'bar');
  drawBubble(l);
  // copy note
  if(S.copyNote&&now-S.copyNote.t<2600){const a=Math.min(1,(2600-(now-S.copyNote.t))/400);text(S.copyNote.msg,l.cx,l.cy+l.ring+(portrait?96:104),HAND,22,C.red,'center',a);}
  // first-time instruction
  if(S.wi===0&&!S.firstTap&&introT>2.2){const a=Math.min(1,(introT-2.2)/.4);text('Drag guests to chairs.',l.cx,l.cy-62,HAND,20,C.pencil,'center',a*.95);text("Tap the glass when you're happy.",l.cx,l.cy+72,HAND,20,C.pencil,'center',a*.95);}
  if(S.wedding.note&&!S.served&&introT>2.2){const ln=wrap(S.wedding.note,HAND,21,l.col?200:600);ln.forEach((t2,k)=>text(t2,l.col?l.cx+l.r+10:l.cx,(l.col?l.cy+l.r-10:l.cy-110)+k*24,HAND,21,C.pencil,l.col?'left':'center',.9,-.04));}
  drawMute();
  if(S.phase==='book')drawBook(l);
  if(S.phase==='lost'||S.phase==='won')drawEnd(l);
  if(drag){const p=gp(drag.id);placeCard(drag.id,p.x,p.y,1.05,C.ink,(hsh(strSeed(drag.id),1,1)-.5)*.1,'neutral',strSeed(drag.id)+Math.floor(now/90)%3,6);}
}
function deckle(x,y,w,h){ctx.beginPath();const seg=40;let first=true;const pt=(px,py)=>{if(first){ctx.moveTo(px,py);first=false;}else ctx.lineTo(px,py);};
  for(let i=0;i<=w/seg;i++)pt(x+i*seg,y+jit(91,0,i)*2.4);for(let i=0;i<=h/seg;i++)pt(x+w+jit(92,0,i)*2.4,y+i*seg);for(let i=0;i<=w/seg;i++)pt(x+w-i*seg,y+h+jit(93,0,i)*2.4);for(let i=0;i<=h/seg;i++)pt(x+jit(94,0,i)*2.4,y+h-i*seg);ctx.closePath();}
function drawTable(l,introT){const n=S.wedding.chairs;const tp=Math.max(0,Math.min(1,(introT-1.0)/.5));
  setPen(C.ink,2.4,0,1,1.4);iCircle(l.cx,l.cy,l.r,strSeed(S.wedding.couple),tp);
  if(tp<1)return;
  // stains
  for(const s of S.stains){const [x,y]=innerPos(s.chair,l.r+8);fillBlob(x,y,20+hsh(s.seed,1,1)*14,s.seed*31,C.red,.14);}
  // chairs
  for(let i=0;i<n;i++){const pop=Math.max(0,Math.min(1,(introT-1.5-i*.06)/.15));if(pop<=0)continue;const a=chairAngle(i,n);
    const [x,y]=[l.cx+Math.cos(a)*(l.r+12),l.cy+Math.sin(a)*(l.r+12)];const tx=-Math.sin(a),ty=Math.cos(a);
    const pul=S.pulse[i]&&now-S.pulse[i]<900&&!S.seats[i];setPen(pul?C.red:C.ink,pul?2.4:2,0,1,1);
    iLine(x-tx*13*pop,y-ty*13*pop,x+tx*13*pop,y+ty*13*pop,i*13+5);
    if(!S.seats[i]){const [cx,cy]=chairPos(i);setPen(pul&&Math.floor(now/150)%2?C.red:C.pencil,1.5,0,.7,1.4,false);iCircle(cx,cy,24,i*7+1);}
    if(i===0){setPen(C.ink,1.6,0,1,.8);const bx=l.cx+46,by=l.cy-l.r+20;iPoly([[bx,by],[bx-11,by-7],[bx-11,by+7]],true,77);iPoly([[bx,by],[bx+11,by-7],[bx+11,by+7]],true,78);}}
  // plates
  S.plates.forEach((t,i)=>{if(!t)return;const p=Math.min(1,(now-t)/120);const [x,y]=innerPos(i,l.r-20);setPen(C.ink,1.5,0,.9*p,1);iEllipse(x,y,18*p,11*p,i*17+3);});
  // glass
  const rock=(S.phase==='intro'&&introT>2.2&&introT<2.6?Math.sin((introT-2.2)*30)*.08:0)+(S.glassT&&now-S.glassT<400?Math.sin((now-S.glassT)/22)*.1*(1-(now-S.glassT)/400):0);
  ctx.save();ctx.translate(l.cx,l.cy+18);ctx.rotate(rock);setPen(C.ink,2,0,1,.9);
  wob([...sampleLine(-17,-46,-15,-26),...sampleArc(0,-26,15,16,Math.PI,0).reverse().reverse()],false,61);
  iArc(0,-28,16,0,Math.PI,62,18);iLine(-17,-46,17,-46,63);iLine(17,-46,16,-28,64);iLine(0,-10,0,14,65);iEllipse(0,16,14,4,66);
  if(S.glassT&&now-S.glassT<700){const q=Math.min(1,(now-S.glassT)/120);setPen(C.red,1.8,0,.9,.6,false);iLine(-24,-50,-34*q-6,-62*q,67);iLine(24,-50,34*q+6,-62*q,68);iLine(-28,-36,-42*q-4,-36,69);iLine(28,-36,42*q+4,-36,70);}
  ctx.restore();
  // across dashed line / whisper arrow
  if(S.across&&now-S.across.t<S.across.dur*3){ctx.save();ctx.setLineDash([8,7]);setPen(C.ink,1.6,0,.8,.6,false);const A=S.across;iLine(A.x0,A.y0,A.x1,A.y1,88);ctx.restore();}
  if(S.whisper&&now-S.whisper.t<900){setPen(C.pencil,1.6,0,.8,1,false);const rr=l.r-70;wob(sampleArc(l.cx,l.cy,rr,rr,S.whisper.a0,S.whisper.a1),false,99);}
  // peace ring
  if(S.peaceRing){const i=S.peaceRing.chair,nn=S.wedding.chairs;const a0=chairAngle(i-1,nn),a1=chairAngle(i+1,nn);const p=Math.min(1,(now-S.peaceRing.t)/500);
    setPen(C.gold,2.2,0,1,1.2,false);wob(sampleArc(l.cx,l.cy,l.r-10,l.r-10,a0-.12,lerp(a0-.12,a1+.12,p)),false,123);
    if(p>=1)[i-1,i,i+1].forEach((c,k)=>{const cc=(c+nn)%nn;const [x,y]=chairPos(cc);iCircle(x,y-4,34,130+k);});}
  // notes (red pencil)
  for(const nt of S.notes){const p=Math.min(1,(now-nt.t)/150);if(nt.label)text(nt.label,nt.x,nt.y,HAND,24,nt.c,'left',.92,nt.rot,p);if(nt.bank!=null){const q=Math.min(1,(now-nt.bt)/150);text(nt.bank,nt.x+2,nt.y+21,HAND,18,C.gold,'left',1,0,q);}}
  // splat
  for(const s of S.splat){const p=Math.min(1,(now-s.t)/220);ctx.save();ctx.fillStyle=C.ink;ctx.globalAlpha=Math.max(0,1-(now-s.t)/1400);ctx.beginPath();ctx.arc(s.x+Math.cos(s.a)*s.d*p,s.y+Math.sin(s.a)*s.d*p,s.r,0,7);ctx.fill();ctx.restore();}}
function drawBar(l,introT){const a=Math.max(0,Math.min(1,(introT-1.6)/.3));if(a<=0)return;
  setPen(C.pencil,1.5,0,.75*a,1.2,false);
  const rows=l.barRows===2&&S.bar.length>6?2:1;for(let r=0;r<rows;r++){const y=l.bar.y+r*150;iLine(l.bar.x0,y,l.bar.x1,y,200+r);iLine(l.bar.x0,y+16,l.bar.x1,y+16,210+r);
    for(let s=0;s<7;s++){const x=l.bar.x0+60+s*(l.bar.x1-l.bar.x0-120)/6;iLine(x,y+16,x-6,y+48,220+s+r*9);iLine(x,y+16,x+6,y+48,230+s+r*9);iLine(x-10,y+16,x+10,y+16,240+s);}}
  text('the bar',l.bar.x1-4,l.bar.y+40,HAND,18,C.pencil,'right',.8*a);}
function drawCrumbs(l){const p=Math.min(1,(now-S.overlayT)/1100);for(let i=0;i<6;i++){const a=hsh(i,9,9)*Math.PI*2,r0=l.r*(.3+hsh(i,8,8)*.5);const x=l.cx+Math.cos(a)*r0+easeOut(p)*(60+i*14),y=l.cy+Math.sin(a)*r0+easeOut(p)*(20+i*6);setPen(C.ink,1.6,0,1,.6,false);iLine(x-7,y-2,x+7,y+2,980+i);}}
function drawGuests(l,introT,which){const faces=facesNow();const n=S.wedding.chairs;
  const dragging=drag?gp(drag.id):null;
  if(which!=='bar')S.seats.forEach((id,i)=>{if(!id||(drag&&drag.id===id))return;const p=gp(id);
    let face=faces[i]||'neutral';if(p.face&&now<p.faceUntil)face=p.face;
    const sq=p.sq?Math.max(0,1-(now-p.sq)/260):0;const sy=1-.15*Math.sin(sq*Math.PI)*(sq>.5?1:-.66);
    const wig=p.wiggle&&now-p.wiggle<300?Math.sin((now-p.wiggle)/30)*4:0;
    let gaze=null;if(dragging){const dx=dragging.x-p.x,dy=dragging.y-p.y,d=Math.hypot(dx,dy)||1;gaze=[dx/d,dy/d];}
    ctx.save();ctx.translate(p.x+wig,p.y);ctx.scale(1/sy,sy);
    pen.v=BOIL;drawGuest(id,0,-4,1,face,C.ink,p.seed+BOIL*0,gaze);pen.v=0;
    ctx.restore();
    const above=Math.sin(chairAngle(i,n))<-.6,look=R.GUESTS[id].look,tall=look==='tophat'||look==='hat'||look==='bun';
    text(R.GUESTS[id].name,p.x,above?p.y-(tall?68:50):p.y+48,HAND,20,C.ink,'center');
    if(S.wedding.locked&&S.wedding.locked.includes(id)){setPen(C.red,1.4,0,.8,1.4,false);iCircle(p.x,p.y+2,40,p.seed+9);}
  });
  if(which!=='seated')S.bar.forEach((id,k)=>{if(drag&&drag.id===id)return;const p=gp(id);const wig=p.wiggle&&now-p.wiggle<300?Math.sin((now-p.wiggle)/30)*4:0;
    placeCard(id,p.x+wig,p.y,1,C.pencil,(hsh(p.seed,k,2)-.5)*.14,'neutral',p.seed);});}
function drawBubble(l){const b=S.bubble;if(!b)return;const str=fmt(b.show);const pk=b.punch?Math.max(0,1-(now-b.punch)/140):0;const sc=b.scale*(1+((b.pAmt||1)-1)*pk);const w=Math.max(100,measure(str,HAND,52)+40)*sc,h=76*sc;
  ctx.save();ctx.fillStyle=C.card;ctx.beginPath();ctx.ellipse(b.x,b.y,w/2,h/2,0,0,7);ctx.fill();ctx.restore();
  setPen(C.ink,2,BOIL,1,1.1);wob(sampleArc(b.x,b.y,w/2,h/2,0,Math.PI*2),true,301);
  {const ca=Math.cos(b.a),sa=Math.sin(b.a),bx0=b.x+ca*w*.42,by0=b.y+sa*h*.42;const px=-sa,py=ca;iPoly([[bx0+px*10,by0+py*10],[b.x+ca*(w*.5+30),b.y+sa*(h*.5+30)],[bx0-px*10,by0-py*10]],false,302);}
  text(str,b.x,b.y+17*sc,HAND,52*sc,C.gold,'center');
  if(S.scratch&&now-S.scratch.t<900){setPen(C.red,2.4,0,.9,1.4,false);const p=Math.min(1,(now-S.scratch.t)/200);const pts=[];for(let i=0;i<=8;i++)pts.push([b.x-w/2+8+i*(w-16)/8,b.y+(i%2?-10:10)]);wob(pts.flatMap((q,i)=>i?sampleLine(pts[i-1][0],pts[i-1][1],q[0],q[1]):[]),false,303,p);}
  // flyers
  const tx=lay().col?lay().col.x+lay().col.w-60:lay().card.x+lay().card.w-110,ty=lay().col?430:180;
  S.flyers=S.flyers.filter(f=>{const p=(now-f.t)/f.dur;if(p<0)return true;if(p>=1)return false;const x=lerp(f.x0,tx,p),y=lerp(f.y0,ty,p)-Math.sin(p*Math.PI)*120;
    text(fmt(f.v),x,y,HAND,24,C.gold,'center',1-p*.3);return true;});}
function drawColumn(l,introT){const x=l.col.x,w=l.col.w;const tp=Math.max(0,Math.min(1,introT/.9));
  setPen(C.ink,1.6,0,1,1);iLine(x-30,70,x-30,830,401);
  const wd=S.wedding;
  text(wd.couple,x,108,FELL,40,C.ink,'left',1,0,tp);
  text(`${wd.venue}. Saturday.`,x,146,FELL,24,C.ink,'left',1,0,tp);
  text(`Wedding ${S.wi+1} of ${R.WEDDINGS.length}`,x,178,HAND,20,C.pencil,'left',1,0,tp);
  text(`Needs ${fmt(wd.target)} laughs`,x,220,HAND,26,C.red,'left',1,-.02,tp);
  // ledger
  const rows=['Starter','Main','Dessert'];
  rows.forEach((r,i)=>{const y=268+i*40;const cur=S.course===i&&S.phase!=='lost';text(r,x,y,FELL,24,C.ink,'left',cur||S.ledger[i]!=null?1:.55);
    ctx.save();ctx.fillStyle=C.pencil;for(let d=x+110;d<x+w-110;d+=9){ctx.beginPath();ctx.arc(d,y-6,1.1,0,7);ctx.fill();}ctx.restore();
    if(S.ledger[i]!=null){const p=Math.min(1,(now-S.ledgerT[i])/400);text(fmt(S.ledger[i]),x+w-10,y,HAND,26,C.ink,'right',1,0,p);}
    });
  setPen(C.ink,1.4,0,1,.8);iLine(x+w-160,392,x+w,392,402);
  text('Laughter',x,440,FELL,24,C.ink,'left');
  const ts=fmt(S.tallyShown),tp2=S.tallyPunch?Math.max(0,1-(now-S.tallyPunch)/160):0,size=Math.min(64,64*Math.min(1,260/Math.max(1,measure(ts,HAND,64))))*(1+.12*tp2);
  text(ts,x+w-10,450,HAND,size,C.gold,'right');
  if(S.stamped)drawStamp(x+w-110,500,Math.min(1,(now-S.stampT)/180));
  // moves
  if(S.phase==='between'){text('Moves',x,522,FELL,22,C.ink,'left',.9);for(let i=0;i<S.movesMax;i++){const tx=x+90+i*34,ty=514;setPen(C.pencil,2,0,1,.8,false);
      iPoly([[tx,ty],[tx+7,ty+8],[tx+20,ty-10]],false,410+i);if(i>=S.moves){setPen(C.red,2,0,.9,.8,false);iLine(tx-4,ty-12,tx+24,ty+12,420+i);}}
    if(S.phase==='between')text('Tap the glass for the '+['Starter','Main','Dessert'][S.course].toLowerCase()+'.',x,556,HAND,18,C.pencil,'left',.9);}
  // tricks
  let ty2=600;S.tricks.forEach((tid,k)=>{const t=R.TRICKS[tid];text(t.name,x+(k%2)*220,ty2+Math.floor(k/2)*28,HAND,19,C.pencil,'left');});
  if(S.tricks.length)ty2+=Math.ceil(S.tricks.length/2)*28+6;
  // inspected card
  const id=S.inspect||(drag&&drag.id);if(id&&R.GUESTS[id])inspectCard(id,x,Math.max(ty2,640),w);}
function drawHeaderPortrait(l,introT){const x=70,w=760,tp=Math.max(0,Math.min(1,introT/.9));const wd=S.wedding;
  text(wd.couple,x,108,FELL,40,C.ink,'left',1,0,tp);text(`${wd.venue}. Wedding ${S.wi+1} of ${R.WEDDINGS.length}`,x,142,FELL,22,C.ink,'left',1,0,tp);
  text(`Needs ${fmt(wd.target)}`,x,184,HAND,26,C.red,'left',1,-.02,tp);
  const led=['S','M','D'].map((k,i)=>`${k} ${S.ledger[i]!=null?fmt(S.ledger[i]):'-'}`).join(' · ')+' / '+fmt(wd.target);text(led,x,222,HAND,22,C.ink,'left');
  const ts=fmt(S.tallyShown);text(ts,x+w,190,HAND,Math.min(60,60*Math.min(1,300/Math.max(1,measure(ts,HAND,60)))),C.gold,'right');
  if(S.stamped)drawStamp(x+w-80,236,Math.min(1,(now-S.stampT)/180));
  if(S.phase==='between'){text('Moves',x,262,FELL,20,C.ink,'left');for(let i=0;i<S.movesMax;i++){const tx=x+80+i*30,ty=255;setPen(C.pencil,2,0,1,.8,false);iPoly([[tx,ty],[tx+6,ty+7],[tx+18,ty-9]],false,410+i);if(i>=S.moves){setPen(C.red,2,0,.9,.8,false);iLine(tx-4,ty-11,tx+22,ty+11,420+i);}}}
  setPen(C.ink,1.4,0,1,1);iLine(x,280,x+w,280,430);
  const id=S.inspect||(drag&&drag.id);if(id&&R.GUESTS[id])inspectCard(id,70,1340,760);
  S.tricks.forEach((tid,k)=>text(R.TRICKS[tid].name,x+k*250,1320,HAND,19,C.pencil,'left'));}
function inspectCard(id,x,y,w){const g=R.GUESTS[id];const h=portrait?190:200;
  ctx.save();ctx.translate(x+w/2,y+h/2);ctx.rotate(.008);ctx.translate(-(x+w/2),-(y+h/2));
  setPen(C.ink,1.8,0,1,1);iPoly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],true,strSeed(id)+500);
  drawGuest(id,x+70,y+82,1.3,'neutral',C.ink,strSeed(id));
  text(g.name,x+150,y+52,FELL,34,C.ink,'left');if(g.role)text(g.role,x+150,y+80,FELL,20,C.pencil,'left');
  const lines=wrapRich(g.text,21,w-170);lines.forEach((ln,i)=>richText(ln,x+150,y+(g.role?114:100)+i*27,21,C.ink,'left'));
  ctx.restore();}
function trickSketch(id,x,y,k){setPen(C.ink,1.8,0,1,1);const s=k;
  if(id==='openbar'){iPoly([[x-18*s,y-30*s],[x+18*s,y-30*s],[x+14*s,y+30*s],[x-14*s,y+30*s]],true,701);iLine(x-17*s,y-14*s,x+17*s,y-14*s,702);iArc(x+20*s,y,10*s,-Math.PI/2,Math.PI/2,703);}
  else if(id==='speeches'){iCircle(x,y-20*s,12*s,711);iLine(x,y-8*s,x,y+30*s,712);iLine(x-14*s,y+30*s,x+14*s,y+30*s,713);for(let i=0;i<3;i++)iArc(x,y-20*s,(20+i*8)*s,-Math.PI*.3,Math.PI*.3,714+i);}
  else if(id==='lazysusan'){iEllipse(x,y,36*s,14*s,721);iEllipse(x,y+6*s,36*s,14*s,722);wob(sampleArc(x,y,24*s,9*s,Math.PI*.2,Math.PI*1.6),false,723);iPoly([[x-24*s,y-4*s],[x-18*s,y-12*s],[x-14*s,y-2*s]],false,724);}
  else if(id==='pencil'){iPoly([[x-34*s,y+22*s],[x+22*s,y-24*s],[x+32*s,y-14*s],[x-24*s,y+32*s]],true,731);iPoly([[x-34*s,y+22*s],[x-40*s,y+38*s],[x-24*s,y+32*s]],false,732);iLine(x+14*s,y-17*s,x+24*s,y-7*s,733);}}
function drawStamp(x,y,p){ctx.save();ctx.translate(x,y);ctx.rotate(-6*Math.PI/180);const s=1+(1-p)*.6;ctx.scale(s,s);ctx.globalAlpha=p;
  setPen(C.gold,3,0,1,1.4);iEllipse(0,0,70,30,777);text('Done.',0,11,FELL,32,C.gold,'center');ctx.restore();}
function drawMute(){const [x,y]=mutePos();const m=AU.isMuted&&AU.isMuted();setPen(C.pencil,1.8,0,.9,.6,false);
  iEllipse(x-6,y+10,7,5,601);iLine(x+1,y+9,x+1,y-14,602);iPoly([[x+1,y-14],[x+12,y-8],[x+10,y-2]],false,603);if(m){setPen(C.red,2,0,.9,.6,false);iLine(x-16,y-16,x+16,y+16,604);}}
function sheet(l,rot,seed,hh){const cd=l.card;const h=hh||(cd.h-(portrait?320:140));const x=cd.x+(portrait?40:160),y=cd.y+(portrait?160:Math.max(70,(cd.h-h)/2)),w=cd.w-(portrait?80:320);
  ctx.save();ctx.translate(x+w/2,y+h/2);ctx.rotate(rot);ctx.translate(-(x+w/2),-(y+h/2));ctx.fillStyle=C.card;ctx.fillRect(x,y,w,h);
  ctx.globalCompositeOperation='multiply';ctx.globalAlpha=.06;ctx.fillStyle=grainPat;ctx.fillRect(x,y,w,h);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  setPen(C.ink,1.6,0,1,1);iPoly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],true,seed);return {x,y,w,h};}
function drawBook(l){const B=S.book;const r=sheet(l,.012,880,portrait?null:520);
  // ruled lines
  ctx.save();ctx.strokeStyle=C.pencil;ctx.globalAlpha=.18;ctx.lineWidth=1;for(let yy=r.y+130;yy<r.y+r.h-20;yy+=34){ctx.beginPath();ctx.moveTo(r.x+20,yy);ctx.lineTo(r.x+r.w-20,yy);ctx.stroke();}ctx.restore();
  text('The Little Black Book',r.x+r.w/2,r.y+66,FELL,44,C.ink,'center');
  text('Some people you invite. Some people you hire.',r.x+r.w/2,r.y+104,FELLI,22,C.ink,'center');
  const cols=portrait?1:3,cw=portrait?r.w-80:(r.w-120)/3,ch=portrait?230:r.h-200;
  B.boxes=[];
  B.offers.forEach((id,k)=>{const bx=portrait?r.x+40:r.x+40+k*(cw+20),by=portrait?r.y+150+k*(ch+20):r.y+160;B.boxes.push([bx,by,cw,ch]);
    const g=R.GUESTS[id],t=R.TRICKS[id];const cx=bx+cw/2;
    if(g){drawGuest(id,portrait?bx+70:cx,portrait?by+90:by+80,1.5,'grin',C.ink,strSeed(id));}
    else{const sx=portrait?bx+70:cx,sy=portrait?by+90:by+80;trickSketch(id,sx,sy,1.4);}
    const tx=portrait?bx+150:cx,align=portrait?'left':'center',ty=portrait?by+56:by+190;
    text(g?g.name:t.name,tx,ty,HAND,34,C.ink,align);text(g?(g.role||'for hire'):'a planner’s trick',tx,ty+28,FELLI,19,C.pencil,align);
    const lines=wrapRich(g?g.text:t.text,21,portrait?cw-160:cw-30);lines.forEach((ln,i)=>richText(ln,tx,ty+64+i*27,21,C.ink,align));
    if(B.chosen>=0&&k!==B.chosen){const p=Math.min(1,(now-B.ct)/450);setPen(C.ink,2.6,0,1,1.6,false);wob(sampleLine(bx+10,by+ch*.25,bx+cw-10,by+ch*.75),false,900+k,p);wob(sampleLine(bx+cw-14,by+ch*.3,bx+14,by+ch*.7),false,910+k,Math.max(0,p*1.4-.4));}
    if(B.chosen===k){setPen(C.ink,2,0,1,1.6,false);iEllipse(cx,by+ch/2,cw/2+6,ch/2-6,920);}});
  if(B.chosen<0)text('Pick one.',r.x+r.w/2,r.y+r.h-26,HAND,22,C.pencil,'center');}
function drawEnd(l){const p=Math.min(1,(now-S.overlayT)/900);if(p<=0)return;
  if(S.phase==='lost'){const wd=S.wedding;const cx=l.col?l.col.x:l.cx,cy=l.col?650:1380;
    const lines=['Table flipped.',`${wd.couple.split(' & ')[0]}'s mum will be on the phone.`];
    if(l.col){text(lines[0],cx,cy,FELL,48,C.red,'left',1,-.03,p);text(lines[1],cx,cy+40,FELLI,22,C.ink,'left',1,0,p);text('Another booking',cx,cy+110,HAND,30,C.ink,'left',p);S.end.again=[cx+100,cy+100];setPen(C.ink,1.6,0,p,1.2,false);iLine(cx,cy+118,cx+200,cy+120,950);}
    else{text(lines[0],cx,cy,FELL,48,C.red,'center',1,-.03,p);text(lines[1],cx,cy+40,FELLI,22,C.ink,'center',1,0,p);text('Another booking',cx,cy+110,HAND,30,C.ink,'center',p);S.end.again=[cx,cy+100];}
    return;}
  const r=sheet(l,-.01,960);text('Second time lucky.',r.x+r.w/2,r.y+80,FELL,52,C.ink,'center',1,0,p);text('Even Derek laughed. Well, he exhaled.',r.x+r.w/2,r.y+118,FELLI,24,C.ink,'center',p);
  S.history.forEach((h,k)=>{const cols=portrait?2:4,cw=(r.w-80)/cols;const bx=r.x+40+(k%cols)*cw,by=r.y+170+Math.floor(k/cols)*230;const rot=(hsh(k,4,4)-.5)*.08;
    ctx.save();ctx.translate(bx+cw/2,by+90);ctx.rotate(rot);setPen(C.ink,1.6,0,1,1);iPoly([[-cw/2+12,-90],[cw/2-12,-90],[cw/2-12,90],[-cw/2+12,90]],true,970+k);
    ctx.fillStyle=C.red;ctx.beginPath();ctx.arc(0,-82,5,0,7);ctx.fill();
    text(h.couple,0,-40,FELL,24,C.ink,'center');text(h.venue,0,-14,FELLI,17,C.pencil,'center');text(fmt(h.total),0,40,HAND,34,C.gold,'center');text('needed '+fmt(h.target),0,70,HAND,17,C.pencil,'center');ctx.restore();});
  text('Another booking',r.x+r.w/2,r.y+r.h-40,HAND,30,C.ink,'center',p);S.end.again=[r.x+r.w/2,r.y+r.h-50];}

// ---------------------------------------------------------------- boot
window.__PC={S,startRun,startWedding,serve,R,get speed(){return speed;}};
(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(()=>{startRun();});
requestAnimationFrame(frame);
})();
