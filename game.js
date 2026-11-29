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
  if(!portrait){const r=n===10?200:n===8?205:210,ring=r+(n===10?58:n===8?63:58);const by=n===6?806:n===8?816:826;
    return {cx:560,cy:n===6?400:392,r,ring,card:{x:32,y:32,w:1536,h:836},bar:{x0:110,x1:1010,y:by},barRows:1,barGap:106,barS:n===10?.88:1,col:{x:1090,w:450}};}
  const r=n===6?225:215;return {cx:450,cy:635,r,ring:r+(n===6?56:n===8?62:64),card:{x:32,y:32,w:836,h:1536},bar:{x0:70,x1:830,y:1100},barRows:2,barGap:124,barS:1,col:null};}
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
    case 'lanyard':{iLine(x-r*.62,y+r*1.05,x-r*.05,y+r*1.5,seed+5);iLine(x+r*.62,y+r*1.05,x+r*.05,y+r*1.5,seed+6);
      iPoly([[x-r*.28,y+r*1.5],[x+r*.28,y+r*1.5],[x+r*.28,y+r*1.9],[x-r*.28,y+r*1.9]],true,seed+7);
      ctx.save();ctx.fillStyle=color;for(let i=0;i<9;i++){const a=Math.PI*(.18+i*.08);ctx.beginPath();ctx.arc(x+Math.cos(a)*r*.74+(hsh(seed,i,3)-.5)*1.5,y+Math.sin(a)*r*.74+(hsh(seed,i,4)-.5)*1.5,Math.max(.8,1.05*s),0,7);ctx.fill();}ctx.restore();break;}
    case 'flatcap':wob(sampleArc(x,y-r*.32,r*1.06,r*.72,Math.PI*1.02,Math.PI*1.98),false,seed+5);iLine(x-r*1.06,y-r*.34,x+r*1.5,y-r*.46,seed+6);iLine(x+r*.2,y-r*.9,x+r*.55,y-r*.42,seed+7);break;
    case 'ponytail':{iArc(x,y,r*1.03,Math.PI*1.12,Math.PI*1.9,seed+5);wob([[x+r*.9,y-r*.55],[x+r*1.35,y-r*.5],[x+r*1.6,y-r*.1],[x+r*1.55,y+r*.45],[x+r*1.3,y+r*.85]],false,seed+6);
      wob([[x+r*.92,y-r*.4],[x+r*1.25,y-r*.2],[x+r*1.32,y+r*.3],[x+r*1.3,y+r*.85]],false,seed+7);
      // fascinator feather
      wob(sampleArc(x-r*1.2,y-r*.75,r*.9,r*.7,Math.PI*1.55,Math.PI*1.95),false,seed+8);
      for(let i=0;i<5;i++){const a=Math.PI*(1.6+i*.07),px=x-r*1.2+Math.cos(a)*r*.9,py=y-r*.75+Math.sin(a)*r*.7;iLine(px,py,px-r*.22,py-r*.12,seed+30+i);}
      iCircle(x-r*.38,y-r*.85,r*.13,seed+9);break;}
    case 'crop':{iArc(x,y-r*.02,r*1.06,Math.PI*1.08,Math.PI*1.92,seed+5);for(let i=0;i<4;i++){const a=Math.PI*(1.25+i*.17);iLine(x+Math.cos(a)*r*1.05,y+Math.sin(a)*r*1.05,x+Math.cos(a+.15)*r*.8,y+Math.sin(a+.15)*r*.8,seed+40+i);}
      ctx.save();ctx.fillStyle=color;for(let i=0;i<9;i++){const a=Math.PI*(.18+i*.08);ctx.beginPath();ctx.arc(x+Math.cos(a)*r*1.3,y+r*.15+Math.sin(a)*r*1.1,Math.max(1.4,2.2*s),0,7);ctx.fill();}ctx.restore();break;}
    case 'wine':{const bx=x+r*1.75,by=y+r*1.0;iPoly([[bx-r*.32,by+r*1.0],[bx-r*.32,by-r*.1],[bx-r*.12,by-r*.4],[bx-r*.12,by-r*.95],[bx+r*.12,by-r*.95],[bx+r*.12,by-r*.4],[bx+r*.32,by-r*.1],[bx+r*.32,by+r*1.0]],true,seed+5);
      iPoly([[bx-r*.32,by+r*.15],[bx+r*.32,by+r*.15],[bx+r*.32,by+r*.6],[bx-r*.32,by+r*.6]],true,seed+6);iArc(x+r*1.25,y+r*1.55,r*.5,Math.PI*1.05,Math.PI*1.6,seed+7);
      wob(sampleArc(x,y-r*.1,r*1.1,r*1.05,Math.PI*1.0,Math.PI*2.0),false,seed+8);break;}
    case 'specs':{const sy=y-r*.02;iArc(x-r*.38,sy,r*.25,0,Math.PI,seed+5);iLine(x-r*.63,sy,x-r*.13,sy,seed+6);iArc(x+r*.38,sy,r*.25,0,Math.PI,seed+7);iLine(x+r*.13,sy,x+r*.63,sy,seed+8);
      ctx.save();ctx.fillStyle=color;for(let i=0;i<10;i++){const t=i/9;const px=lerp(x-r*.95,x+r*.95,t),py=sy+r*.15+Math.sin(t*Math.PI)*r*1.45;ctx.beginPath();ctx.arc(px,py,Math.max(.9,1.2*s),0,7);ctx.fill();}ctx.restore();
      iCircle(x,y-r*1.15,r*.3,seed+9);iArc(x,y,r*1.03,Math.PI*1.12,Math.PI*1.88,seed+10);break;}
    case 'beehive':{wob(sampleArc(x,y-r*1.25,r*.82,r*1.0,Math.PI*.92,Math.PI*2.08),false,seed+5);iArc(x,y-r*1.2,r*.55,Math.PI*1.15,Math.PI*1.85,seed+6);iArc(x,y-r*1.55,r*.38,Math.PI*1.2,Math.PI*1.8,seed+7);iLine(x-r*.82,y-r*.85,x+r*.82,y-r*.88,seed+8);break;}
    case 'tufts':for(const sx of [-1,1]){for(let i=0;i<3;i++){const bx=x+sx*r*1.02,by=y-r*.45+i*r*.16;iLine(bx,by,bx+sx*r*.32,by-r*.12+i*r*.05,seed+50+i+(sx>0?5:0));}}break;
    case 'camera':{iLine(x-r*.7,y+r*1.12,x+r*.9,y+r*2.0,seed+5);const cx2=x+r*.95,cy2=y+r*2.05;iPoly([[cx2-r*.45,cy2-r*.28],[cx2+r*.45,cy2-r*.28],[cx2+r*.45,cy2+r*.3],[cx2-r*.45,cy2+r*.3]],true,seed+6);
      iCircle(cx2,cy2+r*.02,r*.17,seed+7);iLine(cx2-r*.3,cy2-r*.28,cx2-r*.18,cy2-r*.42,seed+8);iLine(cx2-r*.18,cy2-r*.42,cx2+r*.05,cy2-r*.42,seed+9);iLine(cx2+r*.05,cy2-r*.42,cx2+r*.1,cy2-r*.28,seed+10);break;}
    case 'earpiece':{iLine(x-r*.62,y+r*.75,x-r*.95,y+r*1.18,seed+5);iLine(x+r*.62,y+r*.75,x+r*.95,y+r*1.18,seed+6);iArc(x,y+r*.55,r*.55,Math.PI*.2,Math.PI*.8,seed+7);
      wob(sampleArc(x+r*1.08,y-r*.02,r*.16,r*.2,-Math.PI*.6,Math.PI*1.1),false,seed+8);wob([[x+r*1.05,y+r*.2],[x+r*1.1,y+r*.7],[x+r*.95,y+r*1.15]],false,seed+9);iArc(x,y-r*.1,r*1.0,Math.PI*1.2,Math.PI*1.8,seed+10);break;}
  }
  // face
  const ex=r*.36,ey=y-r*.05,my=y+r*.42;const gx=gaze?gaze[0]*r*.07:0,gy=gaze?gaze[1]*r*.07:0;
  const shut=look==='tufts';
  const dot=shut?(px,py)=>iArc(px,py-r*.06,r*.14,Math.PI*.15,Math.PI*.85,seed+60+(px>x?1:0)):(px,py)=>{ctx.save();ctx.fillStyle=color;ctx.beginPath();ctx.arc(px+gx,py+gy,Math.max(1.6,2.4*s),0,7);ctx.fill();ctx.restore();};
  setPen(color,w,pen.v,1,.6*s,false);
  if(shut&&(face==='glare'||face==='laugh'||face==='cry'||face==='shock'))face=face==='glare'?'glare':'grin';
  switch(face){
    case 'sulk':{const lid=(px)=>iLine(px-r*.17,ey-r*.02,px+r*.17,ey+r*.04,seed+36+(px>x?1:0));lid(x-ex);lid(x+ex);
      if(!shut){dot(x-ex+0,ey+r*.17);dot(x+ex,ey+r*.17);}
      iArc(x,my+r*.2,r*.17,Math.PI*1.2,Math.PI*1.8,seed+37);iArc(x+r*.02,my+r*.13,r*.08,Math.PI*.1,Math.PI*.9,seed+38);break;}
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
  if(isRinged(id)){const nw=measure(R.GUESTS[id].name,HAND,18*s);const pul=S.ringPulse[id]&&now-S.ringPulse[id]<900&&Math.floor(now/150)%2;
    setPen(C.red,pul?2.6:1.7,0,.9,1.3,false);iEllipse(0,h/2-15*s,nw/2+9,15*s,seedBase+52);}
  if(S.late&&S.late.id===id&&S.late.course===S.course&&!S.late.seated)text('late',-w/2-6,-h/2+4,HAND,22,C.red,'left',.95,-.35);
  ctx.restore();}

// ---------------------------------------------------------------- state
const S={phase:'boot',wi:0,wedding:null,run:null,seats:[],bar:[],guests:[],tricks:[],pros:[],course:0,ledger:[null,null,null],laps:[1,1,1],total:0,moves:0,movesMax:2,served:false,
  stamped:false,stampT:0,notes:[],stains:[],plates:[],bubble:null,flyers:[],tallyShown:0,tally:0,intro:0,pulse:{},ringPulse:{},
  inspect:null,hoverT:0,shakeUntil:0,peaceRing:null,scratch:null,seed:0,history:[],ledgerT:[0,0,0],tilt:0,book:null,end:null,overlayT:0,splat:[],copyNote:null,
  edges:[],discovered:[],discT:{},late:null,fps:[],elines:[],slips:{},slipTick:{},tlabels:[],susan:null,runLog:[],newUnlocks:[],profile:null,
  tn:{q:[],live:[],done:{}},lastInput:0,seatT:0,cur:{h:0,d:1},addr:null,across:null,whisper:null,skipX:null};
const P={}; // per-guest anim: x,y,squash,face override
function gp(id){return P[id]||(P[id]={x:LW/2,y:-200,sq:0,face:null,faceUntil:0,dropT:0,seed:strSeed(id)});}
let drag=null,pointer=[0,0],speed=1,now=0;
const QS=new URLSearchParams(location.search);
const URL_SEED=QS.has('seed')&&/^\d+$/.test(QS.get('seed'))?(+QS.get('seed'))>>>0:null;

// ---------------------------------------------------------------- profile (PCProfile, guarded)
const PF=()=>window.PCProfile||null;
function defProfile(){return {v:2,runs:0,wins:0,bestWedding:0,unlocked:[],notesSeen:[],firstRunDone:false,discoveredEver:0};}
let MEMP=null;
function loadProfile(){let p=null;try{const pf=PF();if(pf&&pf.load)p=pf.load();}catch(e){p=null;}
  if(!p||typeof p!=='object')p=MEMP||defProfile();
  const d=defProfile();for(const k in d)if(p[k]==null)p[k]=d[k];if(!Array.isArray(p.unlocked))p.unlocked=[];if(!Array.isArray(p.notesSeen))p.notesSeen=[];MEMP=p;return p;}
function saveProfile(){MEMP=S.profile;try{const pf=PF();if(pf&&pf.save)pf.save(S.profile);}catch(e){}}
function unlockedSet(){const s=new Set(R.START_UNLOCKED||[]);(S.profile&&S.profile.unlocked||[]).forEach(x=>s.add(x));return [...s];}

// ---------------------------------------------------------------- helpers
const ekey=e=>R.edgeKey?R.edgeKey(e):[e.a,e.b].sort().join('+');
function edgeOf(id){return S.edges.find(e=>e.a===id||e.b===id)||null;}
function isDisc(e){return !!e&&S.discovered.includes(ekey(e));}
function shortName(id){const g=R.GUESTS[id];return g?g.name.replace(/^(Uncle|Aunt|Auntie|Cousin|Little|Rev\.|Mr|Mrs|Grandad|Great-Uncle|Big)\s+/,''):id;}
function relLabel(id){const e=edgeOf(id);if(!e||!isDisc(e))return null;if(!S.guests.includes(e.a)||!S.guests.includes(e.b))return null;const o=e.a===id?e.b:e.a;
  return e.type==='exes'?shortName(o)+"'s ex":e.type==='sweethearts'?'sweet on '+shortName(o):shortName(o)+"'s rival";}
function twistAt(c){const w=S.wedding;return w&&c>=0&&c<3&&w.courses&&w.courses[c]?w.courses[c].twist:null;}
function twistText(t,c){return String(t.text||(R.TWISTS&&R.TWISTS[t.id]&&R.TWISTS[t.id].text)||'').replace('{name}',t.guest&&R.GUESTS[t.guest]?R.GUESTS[t.guest].name:'Someone').replace('{course}',(R.COURSE_NAMES||['Starter','Main','Pudding'])[c]||'');}
function twistNow(){return S.course<3?twistAt(S.course):null;}
function geoNow(){const n=S.wedding?S.wedding.chairs:6;return R.courseGeom?R.courseGeom(twistNow(),n):{h:0,d:1,dancing:[],phones:false};}
function ringedNow(){const w=S.wedding;if(!w)return [];const c=Math.min(2,S.course);let r=R.ringedFor?R.ringedFor(w,c):(w.ringed||[]).slice();return r.filter(id=>S.guests.includes(id));}
function isRinged(id){return ringedNow().includes(id);}
function canBarId(id){if(!isRinged(id))return true;return R.canBar(id,{seats:S.seats,ringed:ringedNow()});}
function firstName(){return S.wedding?S.wedding.couple.split(' & ')[0]:'';}
function isDancing(i){const t=twistNow();return !!(t&&t.id==='dancing'&&t.chairs&&t.chairs.includes(i)&&S.phase!=='intro');}

// ---------------------------------------------------------------- run / wedding
function startRun(seed){S.profile=QS.has('fresh')&&!S.freshDone?(S.freshDone=true,defProfile()):loadProfile();
  if(seed==null)seed=URL_SEED!=null&&!S.usedUrlSeed?URL_SEED:(Math.random()*4294967296)>>>0;S.usedUrlSeed=true;S.seed=seed>>>0;
  S.run=R.newRun(S.seed,{unlocked:unlockedSet(),firstRunDone:!!S.profile.firstRunDone});
  S.edges=S.run.edges;S.discovered=[];S.discT={};S.wi=0;S.tricks=[];S.pros=[];S.movesMax=(R.TUNE&&R.TUNE.moves)||2;S.history=[];S.runLog=[];S.newUnlocks=[];S.addr=null;
  S.tn={q:[],live:[],done:{}};startWedding(0);}
function autoDraft(w){const n=w.chairs,seats=Array(n).fill(null);const ring=ringedNow();const good=S.guests.filter(g=>!ring.includes(g)&&w.guests.includes(g));
  const order=[...ring,...good].slice(0,n);const slots=[...Array(n).keys()].sort((a,b)=>hsh(S.seed,a,w.idx+11)-hsh(S.seed,b,w.idx+11));order.forEach((g,k)=>seats[slots[k]]=g);return seats;}
function startWedding(i){const w=S.run.weddings[i];S.wi=i;S.wedding=w;S.course=0;S.ledger=[null,null,null];S.laps=[1,1,1];S.total=0;S.tally=0;S.tallyShown=0;S.stamped=false;S.served=false;
  S.notes=[];S.stains=[];S.plates=[];S.bubble=null;S.flyers=[];S.moves=0;S.book=null;S.end=null;S.tilt=0;S.peaceRing=null;S.scratch=null;S.splat=[];S.ledgerT=[0,0,0];
  S.fps=[];S.elines=[];S.tlabels=[];S.susan=null;S.slipTick={};S.pulse={};S.ringPulse={};S.tn.live=[];S.tn.q=[];
  S.guests=R.guestsFor?R.guestsFor(w,0,S.pros):[...w.guests,...S.pros.filter(p=>!w.guests.includes(p))];
  S.late=null;(w.courses||[]).forEach((c,k)=>{if(c.twist&&c.twist.id==='late'&&k>0)S.late={id:c.twist.guest,course:k,arrived:false,seated:false};});
  let seats=w.draft?w.draft.slice():autoDraft(w);while(seats.length<w.chairs)seats.push(null);
  S.seats=seats;S.bar=S.guests.filter(g=>!seats.includes(g));
  const l=lay();S.guests.forEach((id,k)=>{const p=gp(id);p.x=l.cx+(hsh(k,i,9)-.5)*300;p.y=-120-k*30;p.face=null;});
  if(S.late){const p=gp(S.late.id);p.y=-300;}
  // Gossip: this wedding's falling-outs written in at the start
  if(S.tricks.includes('gossip')&&R.gossipKeys){R.gossipKeys(S.run,i).forEach((k,j)=>{if(!S.discovered.includes(k)){S.discovered.push(k);S.discT[k]=now+2600+j*500;setTimeout(()=>au('sfx','pen',.5),(2600+j*500));}});}
  S.phase='intro';S.intro=now;S.inspect=S.bar.includes('gaz')?'gaz':S.bar[0]||null;
  au('setMode','seating');au('sfx','pen',.9);}
function arriveLate(){const L=S.late;if(!L||L.arrived)return;L.arrived=true;if(!S.guests.includes(L.id))S.guests.push(L.id);if(!S.bar.includes(L.id))S.bar.push(L.id);
  const p=gp(L.id);const [bx]=barPos(S.bar.indexOf(L.id));p.x=bx;p.y=-140;p.landed=false;au('sfx','late');
  setTimeout(()=>{noteWant('n6',()=>{const q=gp(L.id);return [q.x,q.y+36];},{kind:'arrow'});},900);}

// positions
function chairAngle(i,n){return -Math.PI/2+i*Math.PI*2/n;}
function chairPos(i){const l=lay(),a=chairAngle(i,S.wedding.chairs);return [l.cx+Math.cos(a)*l.ring,l.cy+Math.sin(a)*l.ring];}
function innerPos(i,rad){const l=lay(),a=chairAngle(i,S.wedding.chairs);const rr=rad||l.r-80;return [l.cx+Math.cos(a)*rr,l.cy+Math.sin(a)*rr];}
function barPos(k){const l=lay();if(l.barRows===1){const cnt=S.bar.length;const xs=[];for(let x=l.bar.x0+60;x<=l.bar.x1-40;x+=l.barGap)xs.push(x);const free=xs.filter(x=>Math.abs(x-l.cx)>95);
    if(cnt<=free.length)return [free[k]||free[free.length-1],l.bar.y-62];const gap=cnt>8?Math.min(l.barGap,(l.bar.x1-l.bar.x0-120)/(cnt-1)):l.barGap;return [l.bar.x0+60+k*gap,l.bar.y-62];}
  const row=k<6?0:1,c=k%6;return [l.bar.x0+70+c*l.barGap,l.bar.y-62+row*150];}
function barScale(){const l=lay();return S.bar.length>8&&l.barRows===1?Math.min(l.barS,.84):l.barS;}
function targetOf(id){const i=S.seats.indexOf(id);if(i>=0)return chairPos(i);const k=S.bar.indexOf(id);if(k>=0)return barPos(k);return [LW/2,-200];}
let faceCache={key:'',f:[]};
function facesNow(){const key=S.seats.join(',')+'|'+S.course+'|'+S.edges.length;if(faceCache.key!==key){faceCache={key,f:R.reactions({seats:S.seats,edges:S.edges,twist:twistNow()})||[]};}return faceCache.f;}
function namePos(i){const id=S.seats[i];const p=gp(id),n=S.wedding.chairs;const above=Math.sin(chairAngle(i,n))<-.6,look=R.GUESTS[id].look,tall=look==='tophat'||look==='hat'||look==='bun'||look==='beehive'||look==='ponytail';
  return {x:p.x,y:above?p.y-(tall?70:52):p.y+62,above};}

// ---------------------------------------------------------------- timing helpers
const sleep=ms=>new Promise(r=>setTimeout(r,ms/speed));
const tw=[];function tween(dur,fn,ease){return new Promise(res=>{tw.push({t0:now,dur:dur/speed,fn,ease:ease||(t=>t),res});});}
const easeOutBack=t=>{const c=1.70158*.35,c3=c+1;return 1+c3*Math.pow(t-1,3)+c*Math.pow(t-1,2);};
const easeOut=t=>1-Math.pow(1-t,3);
const easeInOut=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
function lerp(a,b,t){return a+(b-a)*t;}

// ---------------------------------------------------------------- red-pencil notes (tutorial, D)
const NOTES={n1:'Drag a card to a chair. Watch the faces.',n2:'Happy? Tap the glass.',n3:'One story. Round it goes. Everyone does their bit.',
  n4:"Only works if it's built up first. Order matters.",n5:'Two swaps between courses. Make them count.',n6:"Ringed means seated. Somewhere he can't do much.",
  n7:'First or last. Never in the middle.',n8:'Pudding goes the other way. Rethink.',n9:'Those two have history.',n10:"Written down. Won't forget that.",
  n11:'Some people you invite. Some you hire.',n12:'{c} insists.'};
const NOTE_LIVE={n3:1,n4:1,n7:1,n9:1,n10:1,n11:1,n12:1}; // shown at once (the moment is the lesson)
function seenNote(id){return !!(S.profile&&S.profile.notesSeen.includes(id));}
function markSeen(id){if(S.profile&&!S.profile.notesSeen.includes(id)){S.profile.notesSeen.push(id);saveProfile();}}
function noteWant(id,anchor,o){o=o||{};const T=S.tn;if(seenNote(id)||T.done[id]||T.q.some(q=>q.id===id)||T.live.some(q=>q.id===id))return;
  const q={id,anchor,kind:o.kind||'arrow',ctx:o.ctx||'table',wi:S.wi,side:o.side,rr:o.rr||40,text:NOTES[id].replace('{c}',firstName()),strikeAfter:o.strikeAfter,at:o.at};
  if(NOTE_LIVE[id])showNote(q);else T.q.push(q);}
const DONE_FLAG={n1:1,n2:1,n5:1,n6:1,n9:1};
function noteDone(id){const T=S.tn;if(DONE_FLAG[id])T.done[id]=true;const k=T.q.findIndex(q=>q.id===id);if(k>=0){T.q.splice(k,1);markSeen(id);}
  T.live.forEach(q=>{if(q.id===id&&!q.struck)q.struck=now;});}
function noteSlots(q){ // place the text block in a margin, away from other notes
  const l=lay();const ln=wrap(q.text,HAND,21,portrait?740:170);const h=ln.length*24;q.lines=ln;
  let A;try{A=q.anchor();}catch(e){A=null;}if(!A)A=[l.cx,l.cy];const ax=Array.isArray(A[0])?A[0][0]:A[0],ay=Array.isArray(A[0])?A[0][1]:A[1];
  if(q.at){q.x=q.at[0];q.y=q.at[1];q.align=q.at[2]||'left';return;}
  if(portrait){q.x=72;q.y=1272;q.align='left';q.h=h;return;}
  const side=q.side||(ax>790?'R':'L');const x=side==='L'?52:884;const others=S.tn.live.filter(o=>o!==q&&o.ctx===q.ctx&&o.side2===side&&o.wi===S.wi);
  let best=null;for(let k=0;k<40;k++){for(const sg of [1,-1]){const y=Math.max(70,Math.min((side==='L'?(S.bar.length?660:740):700)-h,ay-h/2+sg*k*14));
    if(others.every(o=>y+h+14<o.y-20||y-20>o.y+o.h+14-0)){best=y;break;}}if(best!=null)break;}
  q.x=x;q.y=(best!=null?best:70)+20;q.h=h;q.side2=side;q.align='left';}
function showNote(q){q.t=now;noteSlots(q);S.tn.live.push(q);markSeen(q.id);au('sfx','pen',.35);
  if(q.strikeAfter)setTimeout(()=>{if(!q.struck)q.struck=now;},q.strikeAfter);}
function updateNotes(){const T=S.tn;
  if(portrait)T.live=T.live.filter(q=>!q.struck||now-q.struck<1800);
  if(!T.q.length)return;if(T.live.some(q=>!q.struck&&q.wi===S.wi))return;
  if(!(S.phase==='seat'||S.phase==='between'||S.phase==='book'))return;if(now-S.lastInput<1500)return;
  const q=T.q.shift();if(q.wi!==S.wi&&q.ctx!=='book'){return;}showNote(q);}
function drawNotes(ctxName){for(const q of S.tn.live){if(q.ctx!==ctxName)continue;if(q.ctx==='table'&&q.wi!==S.wi)continue;
  const el=now-q.t,lines=q.lines||[q.text];const per=420;const done=lines.length*per;
  const a=q.struck?.6:1;
  lines.forEach((ln,k)=>{const p=Math.max(0,Math.min(1,(el-k*per)/per));if(p<=0)return;text(ln,q.x,q.y+k*24,HAND,21,C.red,q.align,a,-.012,p);});
  // the mark: arrow / ring / underline
  if(!q.struck&&el>done*.6){const p=Math.min(1,(el-done*.6)/350);let A;try{A=q.anchor();}catch(e){A=null;}
    if(A){setPen(C.red,1.7,0,.9,1.2,false);
      if(q.kind==='ring'){iCircle(A[0],A[1],q.rr,strSeed(q.id),p);}
      else if(q.kind==='under'){wob(sampleLine(A[0]-44,A[1],A[0]+44,A[1]+2),false,strSeed(q.id),p);}
      else{const two=Array.isArray(A[0]);const from=two?A[0]:null,to=two?A[1]:A;
        let sx,sy;if(from){sx=from[0];sy=from[1];}else{const w0=Math.max(...lines.map(s=>measure(s,HAND,21)));sx=q.x+(to[0]<q.x?-8:Math.min(w0,170)+8);sy=q.y+((q.h||24)/2)-14;
          if(q.at){sx=q.x+(q.align==='right'?-w0-10:w0+10);}if(portrait){sx=Math.min(q.x+w0/2,to[0]+200);sy=q.y-24;}}
        const ang=Math.atan2(to[1]-sy,to[0]-sx),len=Math.hypot(to[0]-sx,to[1]-sy)-14;if(len>10){const ex=sx+Math.cos(ang)*len,ey=sy+Math.sin(ang)*len;
          const mx=(sx+ex)/2-Math.sin(ang)*len*.12,my=(sy+ey)/2+Math.cos(ang)*len*.12;const pts=[];for(let i=0;i<=24;i++){const t=i/24;pts.push([(1-t)*(1-t)*sx+2*(1-t)*t*mx+t*t*ex,(1-t)*(1-t)*sy+2*(1-t)*t*my+t*t*ey]);}
          wob(pts,false,strSeed(q.id),p);if(p>=1){const ha=Math.atan2(ey-pts[21][1],ex-pts[21][0]);iLine(ex,ey,ex-Math.cos(ha-.5)*12,ey-Math.sin(ha-.5)*12,strSeed(q.id)+1);iLine(ex,ey,ex-Math.cos(ha+.5)*12,ey-Math.sin(ha+.5)*12,strSeed(q.id)+2);}}}}}
  if(q.struck){const p=Math.min(1,(now-q.struck)/260);setPen(C.red,1.8,0,.85,1.4,false);lines.forEach((ln,k)=>{const w0=measure(ln,HAND,21);const x0=q.align==='right'?q.x-w0:q.align==='center'?q.x-w0/2:q.x;wob(sampleLine(x0-4,q.y+k*24-7,x0+w0+4,q.y+k*24-8),false,strSeed(q.id)+k+5,p);});}}}

// ---------------------------------------------------------------- interaction
function hitGuest(x,y){for(const id of [...S.seats].reverse()){if(!id)continue;const p=gp(id);if(Math.hypot(x-p.x,y-p.y)<46)return id;}
  for(const id of S.bar){const p=gp(id);if(Math.abs(x-p.x)<48&&Math.abs(y-p.y)<52)return id;}return null;}
function nearestChair(x,y){let best=-1,bd=70;for(let i=0;i<S.wedding.chairs;i++){const [cx,cy]=chairPos(i);const d=Math.hypot(x-cx,y-cy);if(d<bd){bd=d;best=i;}}return best;}
function overBar(x,y){const l=lay();return y>l.bar.y-130&&y<l.bar.y+(l.barRows===2?170:60)&&x>l.bar.x0-20&&x<l.bar.x1+20;}
function glassHit(x,y){const l=lay();return Math.hypot(x-l.cx,y-l.cy)<52;}
function muteHit(x,y){const m=mutePos();return Math.hypot(x-m[0],y-m[1])<30;}
function mutePos(){const l=lay();return [l.card.x+l.card.w-50,l.card.y+46];}
function canEdit(){return (S.phase==='seat')||(S.phase==='between');}
function lateFree(id){return !!(S.late&&S.late.id===id&&S.late.arrived&&!S.late.seated&&S.bar.includes(id));}

cv.addEventListener('pointerdown',e=>{au('init');const [x,y]=toLogical(e.clientX,e.clientY);pointer=[x,y];S.lastInput=now;
  if(muteHit(x,y)){au('toggleMute');return;}
  if(S.phase==='resolve'){speed=4;return;}
  if(S.phase==='book'){bookClick(x,y);return;}
  if(S.phase==='address'){if(S.addr&&S.addr.again&&Math.abs(x-S.addr.again[0])<170&&Math.abs(y-S.addr.again[1])<36&&now-S.overlayT>900){au('sfx','pen',.4);startRun();}return;}
  if(S.phase==='lost'||S.phase==='won'){if(S.end&&S.end.again&&Math.abs(x-S.end.again[0])<170&&Math.abs(y-S.end.again[1])<36&&now-S.overlayT>1200){au('sfx','pen',.4);openAddress();}return;}
  if(!canEdit())return;
  if(glassHit(x,y)){tryServe();return;}
  const id=hitGuest(x,y);if(!id)return;
  if(S.phase==='between'&&S.moves<=0&&!lateFree(id)){gp(id).wiggle=now;au('sfx','hmph');return;}
  const from=S.seats.indexOf(id)>=0?{chair:S.seats.indexOf(id)}:{bar:true};
  drag={id,from,ox:gp(id).x-x,oy:gp(id).y-y};S.inspect=id;au('sfx','pickup');try{cv.setPointerCapture(e.pointerId);}catch(_){} });
cv.addEventListener('pointermove',e=>{const [x,y]=toLogical(e.clientX,e.clientY);pointer=[x,y];
  if(drag){S.lastInput=now;const p=gp(drag.id);p.x=x+drag.ox;p.y=y+drag.oy;return;}
  if(canEdit()||S.phase==='resolve'){const id=hitGuest(x,y);if(id&&id!==S.inspect){S.inspect=id;if(now-S.hoverT>120){au('sfx','hover');S.hoverT=now;}}}
  cv.style.cursor=(canEdit()&&(hitGuest(x,y)||glassHit(x,y)))||muteHit(x,y)?'pointer':'default';});
cv.addEventListener('pointerup',e=>{S.lastInput=now;if(!drag)return;const [x,y]=toLogical(e.clientX,e.clientY);const d=drag;drag=null;drop(d,x,y);});
function refuse(id,msg){gp(id).wiggle=now;au('sfx','hmph');if(msg)S.copyNote={t:now,msg};}
function refuseRing(id){gp(id).wiggle=now;S.ringPulse[id]=now;au('sfx','hmph');
  if(seenNote('n12'))S.copyNote={t:now,msg:firstName()+' insists.'};
  noteWant('n12',()=>{const i=S.seats.indexOf(id);if(i>=0){const np=namePos(i);return [np.x,np.y-6];}const p=gp(id);return [p.x,p.y+38];},{kind:'arrow',strikeAfter:2000});}
function drop(d,x,y){const id=d.id,before=facesNow().slice(),pre=S.phase==='seat';
  const ch=nearestChair(x,y);let changed=false;const free=lateFree(id)&&d.from.bar;
  if(ch>=0){const occ=S.seats[ch];
    if(d.from.chair!=null){if(ch===d.from.chair){return;}S.seats[d.from.chair]=occ||null;S.seats[ch]=id;changed=true;}
    else{ // from bar
      if(occ&&!canBarId(occ)){refuseRing(occ);return;}
      if(!pre&&!free&&S.moves<=0){refuse(id);return;}
      S.bar=S.bar.filter(g=>g!==id);if(occ)S.bar.push(occ);S.seats[ch]=id;changed=true;}}
  else if(overBar(x,y)&&d.from.chair!=null){
    if(!canBarId(id)){refuseRing(id);return;}
    if(!pre){refuse(id,'No empty chairs once dinner is served.');return;}
    S.seats[d.from.chair]=null;S.bar.push(id);au('sfx','dropBar');gp(id).dropT=now;return;}
  if(!changed){au('sfx','dropBar');return;}
  if(free){S.late.seated=true;au('sfx','drop');noteDone('n6');}
  else if(!pre){S.moves--;au('sfx','swap');noteDone('n5');}else au('sfx','drop');
  if(S.late&&S.late.id===id&&S.seats.includes(id))S.late.seated=true;
  noteDone('n1');if(!S.tn.done.n2)noteWant('n2',()=>{const l=lay();return [l.cx-30,l.cy-10];},{kind:'arrow'});
  gp(id).dropT=now;
  const after=facesNow();let grin=false,glare=false;after.forEach((f,i)=>{if(f!==before[i]||S.seats[i]===id){if(f==='grin'||f==='smile'||f==='soft')grin=true;if(f==='glare'||f==='sulk')glare=true;
      if((f==='glare'||f==='sulk')&&f!==before[i]){const g=S.seats[i],e=edgeOf(g);if(e&&!isDisc(e)){const o=e.a===g?e.b:e.a;const j=S.seats.indexOf(o);
        if(j>=0)noteWant('n9',()=>{const a=gp(g),b=gp(o);return [(a.x+b.x)/2,(a.y+b.y)/2];},{kind:'arrow'});}}}});
  if(glare){au('sfx',after.includes('sulk')&&!before.includes('sulk')?'sulk':'hmph');au('grace','glare');}else if(grin){au('sfx','heh');au('grace','grin');}}
function tryServe(){const cs=R.canServe({seats:S.seats,guests:S.guests,ringed:ringedNow(),twist:twistNow()});
  if(!cs.ok){cs.empty.forEach(i=>S.pulse[i]=now);cs.unseatedRinged.forEach(id=>S.ringPulse[id]=now);au('sfx','hmph');return false;}
  noteDone('n2');noteDone('n8');serve();return true;}

// ---------------------------------------------------------------- resolution playback
function liftSlip(id){S.slips[id]=now;S.slipTick[id]=true;au('sfx','trick');}
function addTLabel(label,x,y,rot){S.tlabels.push({label,x,y,t:now,rot:rot||-.04});}
function noteSpot(chair){const n=S.wedding.chairs;const [gx,gy]=chairPos(chair);const sn=Math.sin(chairAngle(chair,n)),abv=sn<-.6;if(sn<-.97){const mine=S.notes.filter(q=>q.chair===chair);return [gx+44+mine.reduce((a,q)=>a+noteW(q)+14,0),gy-24];}const mine=S.notes.filter(q=>q.chair===chair);
  const kx=mine.reduce((a,q)=>a+noteW(q)+14,0);return [gx+40+kx,abv?gy+6:gy-34];}
function noteW(q){let w=measure(q.label||'',HAND,24);(q.bonus||[]).forEach(b=>w+=measure(' '+b.t,HAND,24));return w;}
async function serve(){
  if(S.phase==='resolve')return;
  S.phase='resolve';S.served=true;speed=1;S.notes=[];S.peaceRing=null;S.scratch=null;S.copyNote=null;S.fps=[];S.elines=[];S.tlabels=[];S.susan=null;S.slipTick={};S.skipX=null;
  au('sfx','glass');au('setMode','resolve');au('resetCourse');
  const twist=twistNow();const course=S.course;
  const res=R.resolveCourse({seats:S.seats.slice(),tricks:S.tricks.slice(),edges:S.edges,twist,discovered:S.discovered.slice()});
  const n=S.wedding.chairs;const base=S.total;const l=lay();
  await sleep(240);
  for(let i=0;i<n;i++){S.plates[i]=now;await sleep(40);}
  let b=(S.wi===0&&S.course===0)?650:520,bankN=0,cur=-1,firstGo=true;S.bubble=null;S.glassT=now;
  const setFace=(chair,f,ms)=>{const id=S.seats[chair];if(!id)return;const p=gp(id);p.face=f;p.faceUntil=now+ms/speed;p.sq=now;};
  const newBubble=(chair,v)=>{const [x,y]=innerPos(chair);S.bubble={x,y,v,show:v,a:chairAngle(chair,n),scale:1,born:now};cur=chair;};
  const pop=()=>{const bb=S.bubble;if(!bb)return;for(let i=0;i<7;i++)S.splat.push({x:bb.x,y:bb.y,a:hsh(i,bankN+S.splat.length,2)*Math.PI*2,d:20+hsh(i,2,2)*40,r:2+hsh(i,3,2)*5,t:now});S.bubble=null;};
  for(const e of res.events){
    switch(e.type){
      case 'start':{S.cur={h:e.h,d:e.d};newBubble(e.h,e.v);break;}
      case 'footprint':{S.fps.push(Object.assign({t:now},e));au('sfx',e.src==='ron'?'snore':e.src==='neil'?'shutter':'tut');
        if(e.cancelled)setTimeout(()=>au('sfx','pen',.3),300/speed);await sleep(e.cancelled?560:420);break;}
      case 'trick':{liftSlip(e.id);
        if(e.id==='lazysusan'){S.susan={t:now,dur:1100/speed,turns:(S.susan?S.susan.turns:0)};addTLabel(e.note||'Lazy Susan',l.cx,l.cy+(portrait?96:88),0);au('sfx','susan');}
        else if(e.id==='speeches1'){const bb=S.bubble;if(bb)addTLabel(e.note||'Speeches First',bb.x+(bb.x<l.cx?60:-60),bb.y+(bb.y<l.cy?62:-54),-.05);}
        else if(e.chair!=null){const [x,y]=noteSpot(e.chair);addTLabel(e.note||(R.TRICKS[e.id]||{}).name||e.id,x,y-26);}
        await sleep(.45*b);break;}
      case 'lap':{if(!(e.lap>0))break;pop();await sleep(220);S.notes=[];S.laps[course]=e.lap+1;const h=S.cur.h;newBubble(h,e.v);S.bubble.punch=now;S.bubble.pAmt=1.3;
        if(e.by==='fenwick'){const [x,y]=innerPos(h,l.r*.36);addTLabel('from the top',x-50,y+8,-.05);}
        au('sfx','pen',.3);await sleep(.6*b);break;}
      case 'go':{const to=e.chair,bub=S.bubble;if(!bub)break;au('pushTempo');au('sfx','tick');
        if(firstGo){firstGo=false;noteWant('n3',()=>S.bubble?[S.bubble.x,S.bubble.y]:innerPos(S.cur.h),{kind:'ring',rr:66});}
        const dur=.25*b;const x0=bub.x,y0=bub.y,[x1,y1]=innerPos(to);const rr=l.r-80;
        if(e.how==='across'){S.across={x0,y0,x1,y1,t:now,dur:dur/speed};await tween(dur,t=>{const k=easeOutBack(t);bub.x=lerp(x0,x1,k);bub.y=lerp(y0,y1,k);});}
        else if(e.how==='normal'&&e.from!=null&&e.from>=0&&cur!==e.from&&cur>=0){await tween(dur,t=>{const k=easeOutBack(t);bub.x=lerp(x0,x1,k);bub.y=lerp(y0,y1,k);});}
        else{const dir=e.how==='whisper'?-S.cur.d:S.cur.d;let a0=bub.a,a1=chairAngle(to,n);
          if(dir>0){while(a1<a0-1e-6)a1+=Math.PI*2;}else{while(a1>a0+1e-6)a1-=Math.PI*2;}
          if(e.how==='susan'&&Math.abs(a1-a0)<1e-6)a1=a0+dir*Math.PI*2;
          if(e.how==='whisper')S.whisper={a0,a1,t:now};
          if(e.from==null||e.from<0||Math.abs(a1-a0)<1e-6){bub.x=x1;bub.y=y1;}
          else{const dd=e.how==='susan'?Math.max(dur*2.6,1000):dur;if(e.how==='susan'&&S.susan){S.susan.t=now;S.susan.dur=dd/speed;}
            await tween(dd,t=>{const k=e.how==='susan'?easeInOut(t):easeOutBack(t);const a=lerp(a0,a1,k);bub.x=l.cx+Math.cos(a)*rr;bub.y=l.cy+Math.sin(a)*rr;});
            if(e.how==='susan'&&S.susan)S.susan.turns++;}}
        bub.a=chairAngle(to,n);cur=to;b=Math.max(110,b*.93);break;}
      case 'skip':{const bub=S.bubble;if(e.why==='phones'){S.skipX={t:now,chair:e.chair,why:'phones'};au('sfx','hmph');}
        else{S.skipX={t:now,chair:e.chair,why:'dancing'};if(bub){const [x1,y1]=innerPos(e.chair);const x0=bub.x,y0=bub.y;await tween(.18*b,t=>{bub.x=lerp(x0,x1,t);bub.y=lerp(y0,y1,t);});bub.a=chairAngle(e.chair,n);cur=e.chair;}}
        await sleep(.3*b);break;}
      case 'effect':{const bub=S.bubble;if(!bub)break;
        const big=(e.op==='mul'&&e.vAfter>=e.vBefore*3&&e.vBefore>0)||e.op==='peace';
        let label=e.op==='peace'?'peace.':e.label||'';const rot=(hsh(e.chair,S.notes.length,4)-.5)*.2;
        if(e.copied&&R.GUESTS[e.copied])label=(label?label+' ':'')+'(as '+shortName(e.copied)+')';
        const bon=(e.bonus||[]).map(q=>({t:'+'+q.amt,src:q.src}));
        if(bon.some(q=>q.src==='openbar'))liftSlip('openbar');
        if((label&&label!=='+0')||bon.length){const [x,y]=noteSpot(e.chair);S.notes.push({x,y,label,bonus:bon,t:now,rot,c:C.red,chair:e.chair});}
        const g=e.copied||e.guest;
        if(e.op==='zero'){S.scratch={t:now};setFace(e.chair,'glare',900);au('feudSilence');}
        else if(e.op==='peace'){setFace(e.chair,'smile',1500);}
        else if(e.op==='half'){setFace(e.chair,'glazed',800);au('sfx','sigh');bub.scale=.8;if(e.guest==='derek')noteWant('n7',()=>{const i=S.seats.indexOf('derek');return i>=0?chairPos(i):null;},{kind:'arrow'});}
        else if(e.op==='mul'){setFace(e.chair,g==='jess'?'cry':'laugh',900);au('sfx',g==='jess'?'sob':'guffaw');}
        else if(e.op==='add'){setFace(e.chair,'laugh',700);au('sfx','chuckle');
          if((g==='jess'&&e.vBefore<20)||g==='clive')noteWant('n4',()=>{const i=S.seats.indexOf(e.guest);if(i<0)return null;const np=namePos(i);return [np.x,np.y+6];},{kind:'under'});}
        else if(e.op==='muted'){setFace(e.chair,'glazed',900);}
        else if(e.op==='sulk'){setFace(e.chair,'sulk',900);au('sfx','sulk');}
        else if(e.op==='behave'){setFace(e.chair,'smile',800);au('sfx','tut');}
        else if(e.op==='heard'){setFace(e.chair,'neutral',600);}
        else setFace(e.chair,g==='nan'?'laugh':'grin',600);
        if(g==='brenda'&&e.op!=='muted')au('sfx','psst');
        if(g==='kev'&&e.op!=='muted')au('sfx','shout');
        const steps=8,v0=e.vBefore!=null?e.vBefore:bub.v,v1=e.vAfter!=null?e.vAfter:bub.v;
        await tween(.4*b,t=>{const k=Math.floor(t*steps)/steps;bub.show=t>=1?v1:Math.round(v0+(v1-v0)*k);bub.v=v1;});
        bub.show=v1;bub.scale=1;
        if(e.op==='peace'){S.peaceRing={t:now,chair:e.chair};
          await sleep(450);au('sfx','organ');au('sfx','aww');au('keyChange');S.shakeUntil=now+180;bub.punch=now;bub.pAmt=1.6;S.stains.push({chair:e.chair,seed:S.stains.length+7});}
        else if(e.op==='mul'&&!big){await sleep(90);S.shakeUntil=now+90;}
        if(big&&e.op!=='peace'){await sleep(220);S.shakeUntil=now+180;au('sfx','crowdLaugh');S.stains.push({chair:e.chair,seed:S.stains.length+3});}
        break;}
      case 'edge':{const [ca,cb]=e.chairs||[S.seats.indexOf(e.a),S.seats.indexOf(e.b)];const key=ekey(e);const fresh=!S.discovered.includes(key);
        if(e.kind==='peace'){const ga=S.seats[ca],gb=S.seats[cb];[ga,gb].forEach(x=>{if(x){const p=gp(x);p.face='soft';p.faceUntil=now+3000;}});}
        else{const word=e.kind;if(!S.elines.some(q=>(q.a===ca&&q.b===cb)||(q.a===cb&&q.b===ca)))S.elines.push({a:ca,b:cb,word,t:now,res:e.result});
          const f=e.result==='zero'||e.result==='half'?'glare':e.result==='sulk'?'sulk':e.result==='double'?'soft':e.result==='plus5'?'grin':null;if(f){setFace(ca,f,1100);setFace(cb,f,1100);}
          if(e.result==='plus5'||e.result==='half'){const [x,y]=noteSpot(ca);S.notes.push({x,y,label:e.result==='plus5'?'+5 showing off':'½ words',bonus:[],t:now,rot:-.05,c:C.red,chair:ca});}}
        noteDone('n9');
        if(fresh){S.discovered.push(key);S.discT[key]=now+300;au('sfx','reveal');
          const gid=e.a;noteWant('n10',()=>{const i=S.seats.indexOf(gid);if(i<0)return null;const np=namePos(i),rl=relLabel(gid)||'';const lw=measure(rl,HAND,16);return np.above?[np.x+measure(R.GUESTS[gid].name,HAND,20)/2+(isRinged(gid)?16:8)+lw/2,np.y+6]:[np.x,np.y+25];},{kind:'under',strikeAfter:3000});}
        else au('sfx','pen',.25);
        await sleep((fresh?.9:.5)*b);break;}
      case 'bank':{bankN++;const bub=S.bubble;if(!bub)break;const v=e.v,times=e.times||1;
        if(!e.hushed)for(let k=0;k<times;k++){S.flyers.push({x0:bub.x,y0:bub.y,t:now+k*60/speed,dur:.35*b/speed,v});}
        bub.punch=now;bub.pAmt=e.hushed?1.05:1.25;{const mine=S.notes.filter(q=>q.chair===e.chair);let nt=mine[mine.length-1];
          if(!nt||nt.bank!=null){const [x,y]=noteSpot(e.chair);nt={x,y,label:'',bonus:[],t:now,rot:0,c:C.red,chair:e.chair};S.notes.push(nt);}
          nt.bank=e.hushed?'0':Array(Math.min(times,3)).fill(fmt(v)).join('+');nt.hushed=!!e.hushed;nt.bt=now;}
        if(!e.hushed){au('bank',bankN-1,times);if(times>=2)au('sfx','cackle');}else au('sfx','tut');
        const L=e.L;setTimeout(()=>{S.tally=base+L;S.tallyPunch=now;},(.35*b+60)/speed);
        await sleep(.35*b);break;}
      case 'again':{const [gx,gy]=chairPos(e.chair);au('sfx','gavel');S.notes.push({x:gx+40,y:gy-58,label:'order, order',bonus:[],t:now,rot:.05,c:C.red,chair:-1});await sleep(.6*b);break;}
      case 'cap':S.copyNote={t:now,msg:'The band starts. Nobody can hear a thing.'};break;
      case 'end':break;
    }
  }
  await sleep(260);
  // course end
  const L=res.L;pop();
  S.across=null;S.whisper=null;S.skipX=null;
  (res.discovered||[]).forEach(k=>{if(!S.discovered.includes(k)){S.discovered.push(k);S.discT[k]=now;}});
  S.ledger[course]=L;S.ledgerT[course]=now;S.total+=L;S.tally=S.total;au('sfx','pen',.4);au('sfx','clatter');au('tag');
  ['n3','n4','n7'].forEach(id=>S.tn.live.forEach(q=>{if(q.id===id&&!q.struck)q.struck=now;}));
  const entry={w:S.wi,course,events:res.events,seats:S.seats.slice(),passed:null,ringed:ringedNow(),twist};S.runLog.push(entry);
  await sleep(500);
  if(!S.stamped&&S.total>=S.wedding.target){S.stamped=true;S.stampT=now;au('sfx','cork');setTimeout(()=>au('sfx','stamp'),120/speed);setTimeout(()=>au('sfx','applause'),200/speed);await sleep(900);}
  speed=1;S.course++;S.fps=[];S.elines=[];S.susan=null;S.tlabels=[];
  if(S.course<3){S.phase='between';S.moves=S.movesMax;au('setMode','seating');S.plates=[];S.guests=R.guestsFor?R.guestsFor(S.wedding,S.course,S.pros):S.guests;
    if(S.late&&S.late.course===S.course)arriveLate();
    if(course===0)noteWant('n5',()=>{const c=lay().col;return c?[c.x+124,524]:[700,223];},{kind:'ring',rr:portrait?40:46,side:'R'});
    const t2=twistAt(S.course);if(S.course===2&&t2&&t2.id==='reverse')noteWant('n8',()=>{const c=lay().col;return c?[c.x+200,ROWY[2]+26]:[200,252];},{kind:'arrow',side:'R'});
    faceCache.key='';return;}
  // wedding over
  const passed=S.total>=S.wedding.target;entry.passed=passed;
  S.history.push({couple:S.wedding.couple,venue:S.wedding.venue,total:S.total,target:S.wedding.target,passed});
  doUnlocks(null);
  if(passed){au('weddingWon');await sleep(1400);
    if(S.wi>=S.run.weddings.length-1){S.phase='won';S.overlayT=now;S.end={};au('setMode','book');endRun(true);}
    else openBook();}
  else{S.phase='lost';S.inspect=null;S.overlayT=now;S.end={};S.plates=[];au('runLost');au('sfx','smash');endRun(false);}
}
function doUnlocks(end){let ids=[];try{ids=R.checkUnlocks({unlocked:unlockedSet()},S.runLog,end||undefined)||[];}catch(e){console.warn('unlocks',e);}
  ids.forEach(id=>{if(!S.profile.unlocked.includes(id))S.profile.unlocked.push(id);if(!S.newUnlocks.some(u=>u.id===id))S.newUnlocks.push({id,t:now});});if(ids.length)saveProfile();return ids;}
function endRun(won){const p=S.profile;p.runs=(p.runs||0)+1;if(won)p.wins=(p.wins||0)+1;p.bestWedding=Math.max(p.bestWedding||0,S.wi+(won?1:0));p.firstRunDone=true;
  p.discoveredEver=(p.discoveredEver||0)+S.discovered.length;saveProfile();doUnlocks({over:true,won});}
function openAddress(){S.phase='address';S.overlayT=now;S.addr={t:now,again:null,penned:{}};au('setMode','book');au('sfx','pen',.6);}

// ---------------------------------------------------------------- the little black book
function openBook(){const taken=[...S.pros,...S.tricks];let offers=R.offerBook(S.run,S.wi,taken,unlockedSet())||[];
  S.book={offers,chosen:-1,t:now,boxes:[]};S.phase='book';S.overlayT=now;au('setMode','book');au('sfx','pen',.8);
  setTimeout(()=>noteWant('n11',()=>S.book&&S.book.hdr?S.book.hdr:null,{kind:'arrow',ctx:'book',at:S.book&&S.book.noteAt}),900);}
function bookClick(x,y){const B=S.book;if(!B||B.chosen>=0||now-B.t<800)return;
  B.boxes.forEach((bx,k)=>{if(B.chosen>=0)return;if(x>bx[0]&&x<bx[0]+bx[2]&&y>bx[1]&&y<bx[1]+bx[3]){B.chosen=k;B.ct=now;const id=B.offers[k];
    if(R.GUESTS[id])S.pros.push(id);else{S.tricks.push(id);if(id==='pencil')S.movesMax=((R.TUNE&&R.TUNE.moves)||2)+1;}
    S.tn.live.forEach(q=>{if(q.id==='n11'&&!q.struck)q.struck=now;});
    au('sfx','pen',.3);setTimeout(()=>au('sfx','crossout'),200);setTimeout(()=>startWedding(S.wi+1),1500);}});}

// ---------------------------------------------------------------- render
let last=performance.now();
function frame(t){const dt=Math.min(.05,(t-last)/1000);last=t;now=t;BOIL=Math.floor(t/180)%3;
  for(let i=tw.length-1;i>=0;i--){const a=tw[i];const p=Math.min(1,(now-a.t0)/a.dur);a.fn(a.ease(p));if(p>=1){tw.splice(i,1);a.res();}}
  try{update(dt);draw();}catch(e){console.error(e);if(!frame.err){frame.err=1;setTimeout(()=>{throw e;});}}
  requestAnimationFrame(frame);}
function update(dt){if(!S.wedding)return;const k=1-Math.exp(-dt*14);
  const all=[...S.seats.filter(Boolean),...S.bar];
  const introT=(now-S.intro)/1000;
  all.forEach((id,idx)=>{const p=gp(id);if(drag&&drag.id===id)return;
    if(S.phase==='intro'&&introT<1.8+idx*.06)return;
    const [tx,ty]=targetOf(id);const kk=(S.late&&S.late.id===id&&!S.late.seated&&p.y<ty-40)?1-Math.exp(-dt*6):k;
    const wasFar=Math.hypot(tx-p.x,ty-p.y)>3;p.x+=(tx-p.x)*kk;p.y+=(ty-p.y)*kk;if(wasFar&&Math.hypot(tx-p.x,ty-p.y)<=3&&!p.landed){p.sq=now;p.landed=true;}if(wasFar&&Math.hypot(tx-p.x,ty-p.y)>3)p.landed=false;});
  if(S.phase==='intro'&&introT>2.4){S.phase=S.course===0?'seat':'between';S.seatT=now;S.lastInput=Math.min(S.lastInput,now-200);
    if(S.bar.length)noteWant('n1',()=>{const id=S.bar[0];if(!id)return null;const p=gp(id);let ch=0,bd=1e9;for(let i=0;i<S.wedding.chairs;i++){const c=chairPos(i);const d=Math.hypot(c[0]-p.x,c[1]-p.y);if(d<bd){bd=d;ch=i;}}const c=chairPos(ch);return [[p.x,p.y-56],[c[0],c[1]+30]];},{kind:'arrow'});}
  if(S.phase==='seat'&&S.seatT&&now-S.seatT>8000&&!S.served)noteWant('n2',()=>{const l=lay();return [l.cx-30,l.cy-10];},{kind:'arrow'});
  updateNotes();
  if(S.tallyShown<S.tally){const d=S.tally-S.tallyShown;S.tallyShown+=Math.max(1,Math.ceil(d*Math.min(1,dt*9)));if(S.tallyShown>S.tally)S.tallyShown=S.tally;}
  else S.tallyShown=S.tally;}
function fmt(n){return R.formatNum?R.formatNum(n):String(n);}
function draw(){ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle=C.walnut;ctx.fillRect(0,0,W,H);
  if(!S.wedding)return;
  ctx.setTransform(DPR*scale,0,0,DPR*scale,DPR*offX,DPR*offY);
  ctx.translate(LW/2,LH/2);ctx.rotate(CARD_ROT);ctx.translate(-LW/2,-LH/2);
  const l=lay(),cd=l.card;
  ctx.save();ctx.fillStyle='rgba(20,12,8,.22)';deckle(cd.x+6,cd.y+6,cd.w,cd.h);ctx.fill();ctx.restore();
  ctx.save();ctx.fillStyle=C.card;deckle(cd.x,cd.y,cd.w,cd.h);ctx.fill();
  if(!grainPat)grainPat=ctx.createPattern(grain,'repeat');ctx.clip();ctx.globalCompositeOperation='multiply';ctx.globalAlpha=.06;ctx.fillStyle=grainPat;ctx.fillRect(cd.x,cd.y,cd.w,cd.h);
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=.05;ctx.strokeStyle=C.pencil;ctx.lineWidth=1;for(let i=0;i<3;i++){ctx.beginPath();const y=cd.y+cd.h*(.2+i*.3);ctx.moveTo(cd.x,y);ctx.bezierCurveTo(cd.x+cd.w*.3,y+12,cd.x+cd.w*.6,y-10,cd.x+cd.w,y+4);ctx.stroke();}
  ctx.restore();
  const introT=S.phase==='intro'?(now-S.intro)/1000:99;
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
  if(S.copyNote&&now-S.copyNote.t<2600){const a=Math.min(1,(2600-(now-S.copyNote.t))/400);text(S.copyNote.msg,l.cx,l.cy+40,HAND,22,C.red,'center',a);}
  if(S.wedding.intro&&!S.served&&introT>2.2&&S.phase!=='book'){const p=Math.min(1,(introT-2.2)/.6);const ln=wrap(S.wedding.intro,HAND,20,2*(l.r-90));ln.forEach((t2,k)=>text(t2,l.cx,l.cy+78+k*23,HAND,20,C.pencil,'center',.9,0,p));}
  drawNotes('table');
  drawMute();
  if(S.phase==='book')drawBook(l);
  if(S.phase==='lost'||S.phase==='won')drawEnd(l);
  if(S.phase==='address')drawAddress(l);
  if(drag){const p=gp(drag.id);placeCard(drag.id,p.x,p.y,1.05,C.ink,(hsh(strSeed(drag.id),1,1)-.5)*.1,'neutral',strSeed(drag.id)+Math.floor(now/90)%3,6);}
}
function deckle(x,y,w,h){ctx.beginPath();const seg=40;let first=true;const pt=(px,py)=>{if(first){ctx.moveTo(px,py);first=false;}else ctx.lineTo(px,py);};
  for(let i=0;i<=w/seg;i++)pt(x+i*seg,y+jit(91,0,i)*2.4);for(let i=0;i<=h/seg;i++)pt(x+w+jit(92,0,i)*2.4,y+i*seg);for(let i=0;i<=w/seg;i++)pt(x+w-i*seg,y+h+jit(93,0,i)*2.4);for(let i=0;i<=h/seg;i++)pt(x+jit(94,0,i)*2.4,y+h-i*seg);ctx.closePath();}
function bowAt(l,i,n){const a=chairAngle(i,n),rr=l.r-22;const bx0=l.cx+Math.cos(a)*rr,by0=l.cy+Math.sin(a)*rr;const tx=-Math.sin(a),ty=Math.cos(a);return [bx0+tx*46,by0+ty*46];}
function drawBow(x,y,seed){iPoly([[x,y],[x-11,y-7],[x-11,y+7]],true,seed);iPoly([[x,y],[x+11,y-7],[x+11,y+7]],true,seed+1);}
function drawTable(l,introT){const n=S.wedding.chairs;const tp=Math.max(0,Math.min(1,(introT-1.0)/.5));
  setPen(C.ink,2.4,0,1,1.4);iCircle(l.cx,l.cy,l.r,strSeed(S.wedding.couple),tp);
  if(tp<1)return;
  const tw0=S.phase==='intro'?null:twistNow(),live=!!tw0;
  for(const s of S.stains){const [x,y]=innerPos(s.chair,l.r+8);fillBlob(x,y,20+hsh(s.seed,1,1)*14,s.seed*31,C.red,.14);}
  for(let i=0;i<n;i++){const pop=Math.max(0,Math.min(1,(introT-1.5-i*.06)/.15));if(pop<=0)continue;const a=chairAngle(i,n);
    const [x,y]=[l.cx+Math.cos(a)*(l.r+12),l.cy+Math.sin(a)*(l.r+12)];const tx=-Math.sin(a),ty=Math.cos(a);
    const pul=S.pulse[i]&&now-S.pulse[i]<900&&!S.seats[i];setPen(pul?C.red:C.ink,pul?2.4:2,0,1,1);
    iLine(x-tx*13*pop,y-ty*13*pop,x+tx*13*pop,y+ty*13*pop,i*13+5);
    if(!S.seats[i]){const [cx,cy]=chairPos(i);setPen(pul&&Math.floor(now/150)%2?C.red:C.pencil,1.5,0,.7,1.4,false);iCircle(cx,cy,24,i*7+1);}}
  // the bow marks the Head
  const h=live&&tw0.id==='speeches'?n/2:0;
  {const [bx,by]=bowAt(l,0,n);setPen(C.ink,1.6,0,1,.8);drawBow(bx,by,77);
    if(h!==0){setPen(C.red,2,0,.9,1.2,false);const pts=[];for(let k=0;k<=7;k++)pts.push([bx-16+k*4.6,by+(k%2?-9:9)]);wob(pts.flatMap((q,k)=>k?sampleLine(pts[k-1][0],pts[k-1][1],q[0],q[1]):[]),false,79);
      const [hx,hy]=bowAt(l,h,n);setPen(C.ink,1.6,0,1,.8);drawBow(hx,hy,81);}}
  if(live)drawTwist(l,tw0,n);
  S.plates.forEach((t,i)=>{if(!t)return;const p=Math.min(1,(now-t)/120);const [x,y]=innerPos(i,l.r-20);setPen(C.ink,1.5,0,.9*p,1);iEllipse(x,y,18*p,11*p,i*17+3);});
  // footprints (red-pencil hatches)
  for(const f of S.fps)drawFootprint(l,f,n);
  // relationship reveal lines
  for(const e of S.elines){if(e.a<0||e.b<0)continue;const p=Math.min(1,(now-e.t)/420);const [x0,y0]=innerPos(e.a,l.r-40),[x1,y1]=innerPos(e.b,l.r-40);
    setPen(C.red,2,0,.9,1.3,false);wob(sampleLine(x0,y0,x1,y1),false,strSeed(e.word)+e.a*7+e.b,p);
    if(p>=1){const mid=Math.hypot((x0+x1)/2-l.cx,(y0+y1)/2-l.cy)<80?.27:.5;const mx=lerp(x0,x1,mid),my=lerp(y0,y1,mid),ang=Math.atan2(y1-y0,x1-x0);let rot=ang;if(rot>Math.PI/2)rot-=Math.PI;if(rot<-Math.PI/2)rot+=Math.PI;
      const nx=-Math.sin(rot)*12,ny=Math.cos(rot)*12;text(e.word,mx-nx,my-ny,HAND,20,C.red,'center',.95,rot,Math.min(1,(now-e.t-420)/200));}}
  // lazy susan turntable round the glass
  if(S.susan){const p=Math.min(1,(now-S.susan.t)/Math.max(1,S.susan.dur));const rot=(S.susan.turns+easeInOut(p))*Math.PI*2;setPen(C.pencil,1.6,0,.9,1,false);
    iCircle(l.cx,l.cy+8,64,551);iCircle(l.cx,l.cy+8,58,552);for(let k=0;k<3;k++){const a=rot+k*Math.PI*2/3;iLine(l.cx+Math.cos(a)*58,l.cy+8+Math.sin(a)*58,l.cx+Math.cos(a)*48,l.cy+8+Math.sin(a)*48,553+k);}}
  // glass
  const rock=(S.phase==='intro'&&introT>2.2&&introT<2.6?Math.sin((introT-2.2)*30)*.08:0)+(S.glassT&&now-S.glassT<400?Math.sin((now-S.glassT)/22)*.1*(1-(now-S.glassT)/400):0);
  ctx.save();ctx.translate(l.cx,l.cy+18);ctx.rotate(rock);setPen(C.ink,2,0,1,.9);
  wob([...sampleLine(-17,-46,-15,-26),...sampleArc(0,-26,15,16,Math.PI,0)],false,61);
  iArc(0,-28,16,0,Math.PI,62,18);iLine(-17,-46,17,-46,63);iLine(17,-46,16,-28,64);iLine(0,-10,0,14,65);iEllipse(0,16,14,4,66);
  if(S.glassT&&now-S.glassT<700){const q=Math.min(1,(now-S.glassT)/120);setPen(C.red,1.8,0,.9,.6,false);iLine(-24,-50,-34*q-6,-62*q,67);iLine(24,-50,34*q+6,-62*q,68);iLine(-28,-36,-42*q-4,-36,69);iLine(28,-36,42*q+4,-36,70);}
  ctx.restore();
  if(S.across&&now-S.across.t<S.across.dur*3){ctx.save();ctx.setLineDash([8,7]);setPen(C.ink,1.6,0,.8,.6,false);const A=S.across;iLine(A.x0,A.y0,A.x1,A.y1,88);ctx.restore();}
  if(S.whisper&&now-S.whisper.t<900){setPen(C.pencil,1.6,0,.8,1,false);const rr=l.r-70;wob(sampleArc(l.cx,l.cy,rr,rr,S.whisper.a0,S.whisper.a1),false,99);}
  if(S.skipX&&now-S.skipX.t<1400&&S.skipX.why==='phones'){const [x,y]=innerPos(S.skipX.chair,l.r-60);setPen(C.red,2.2,0,.9,1,false);iLine(x-12,y-12,x+12,y+12,91);iLine(x+12,y-12,x-12,y+12,92);}
  if(S.peaceRing){const i=S.peaceRing.chair,nn=S.wedding.chairs;const a0=chairAngle(i-1,nn),a1=chairAngle(i+1,nn);const p=Math.min(1,(now-S.peaceRing.t)/500);
    setPen(C.gold,2.2,0,1,1.2,false);wob(sampleArc(l.cx,l.cy,l.r-10,l.r-10,a0-.12,lerp(a0-.12,a1+.12,p)),false,123);
    if(p>=1)[i-1,i,i+1].forEach((c,k)=>{const cc=(c+nn)%nn;const [x,y]=chairPos(cc);iCircle(x,y-4,34,130+k);});}
  for(const t of S.tlabels){const p=Math.min(1,(now-t.t)/300);text(t.label,t.x,t.y,HAND,22,C.red,'center',.95,t.rot,p);}
  for(const nt of S.notes){const p=Math.min(1,(now-nt.t)/150);let x=nt.x;
    if(nt.label){text(nt.label,x,nt.y,HAND,24,nt.c,'left',.92,nt.rot,p);x+=measure(nt.label,HAND,24);}
    (nt.bonus||[]).forEach((bq,k)=>{const s=(x>nt.x?' ':'')+bq.t;text(s,x,nt.y,HAND,24,nt.c,'left',.92,nt.rot,p);const w0=measure(s,HAND,24),ws=measure(' ',HAND,24);
      if(p>=1){setPen(C.red,1.5,0,.9,.8,false);iLine(x+(x>nt.x?ws:0),nt.y+5,x+w0,nt.y+6,700+k);}
      if(bq.src==='mags')text('Mags',x+w0/2+4,nt.y+20,HAND,14,C.red,'center',.9);x+=w0;});
    if(nt.bank!=null){const q=Math.min(1,(now-nt.bt)/150);text(nt.bank,nt.x+2,nt.y+21,HAND,18,nt.hushed?C.pencil:C.gold,'left',1,0,q);}}
  for(const s of S.splat){const p=Math.min(1,(now-s.t)/220);if(now-s.t>1400)continue;ctx.save();ctx.fillStyle=C.ink;ctx.globalAlpha=Math.max(0,1-(now-s.t)/1400);ctx.beginPath();ctx.arc(s.x+Math.cos(s.a)*s.d*p,s.y+Math.sin(s.a)*s.d*p,s.r,0,7);ctx.fill();ctx.restore();}
  S.splat=S.splat.filter(s=>now-s.t<1400);}
function drawTwist(l,t,n){setPen(C.red,1.8,0,.9,1.2,false);
  if(t.id==='reverse'){const rr=l.r-46,a0=-Math.PI*.38,a1=-Math.PI*.92;wob(sampleArc(l.cx,l.cy,rr,rr,a0,a1),false,501);
    const ex=l.cx+Math.cos(a1)*rr,ey=l.cy+Math.sin(a1)*rr,ha=Math.atan2(-Math.cos(a1),Math.sin(a1));iLine(ex,ey,ex-Math.cos(ha-.5)*14,ey-Math.sin(ha-.5)*14,502);iLine(ex,ey,ex-Math.cos(ha+.5)*14,ey-Math.sin(ha+.5)*14,503);
    const ma=(a0+a1)/2;text('other way',l.cx+Math.cos(ma)*(rr-24),l.cy+Math.sin(ma)*(rr-24),HAND,18,C.red,'center',.9,ma+Math.PI/2);}
  else if(t.id==='dancing'&&t.chairs){t.chairs.forEach((i,k)=>{const [x,y]=chairPos(i);setPen(C.red,2.2,0,.85,1.4,false);iLine(x-30,y-30,x+30,y+30,510+k*3);iLine(x+30,y-30,x-30,y+30,511+k*3);
    const a=chairAngle(i,n);const lx=l.cx+Math.cos(a)*(l.r-66),ly=l.cy+Math.sin(a)*(l.r-66);text('dancing',lx,ly+6,HAND,19,C.red,'center',.95,(hsh(i,1,1)-.5)*.3);});}
  else if(t.id==='phones'){const ki=S.seats.indexOf('kev');const i=ki>=0?ki:1;const j=(i+n/2)%n;const [x0,y0]=innerPos(i,l.r-30),[x1,y1]=innerPos(j,l.r-30);
    ctx.save();ctx.setLineDash([9,8]);setPen(C.red,1.6,0,.8,.8,false);iLine(x0,y0,x1,y1,520);ctx.restore();
    const mx=lerp(x0,x1,.3),my=lerp(y0,y1,.3);setPen(C.red,2,0,.9,1,false);iLine(mx-12,my-12,mx+12,my+12,521);iLine(mx+12,my-12,mx-12,my+12,522);
    {let ang=Math.atan2(y1-y0,x1-x0);if(ang>Math.PI/2)ang-=Math.PI;if(ang<-Math.PI/2)ang+=Math.PI;const px=lerp(x0,x1,.74)+Math.sin(ang)*16,py=lerp(y0,y1,.74)-Math.cos(ang)*16;text('phones out',px,py,HAND,19,C.red,'center',.95,ang);}}}
function drawFootprint(l,f,n){const by=typeof f.by==='string'?S.seats.indexOf(f.by):f.by;if(by<0)return;const p=Math.min(1,(now-f.t)/320);
  const [x0,y0]=innerPos(by,l.r-34),[x1,y1]=innerPos(f.chair,l.r-34);const ang=Math.atan2(y1-y0,x1-x0),len=Math.hypot(x1-x0,y1-y0);
  setPen(C.red,1.7,0,.88,1,false);const seed=600+by*11+f.chair;let label='',lx,ly;
  if(f.src==='neil'){ctx.save();ctx.setLineDash([7,6]);wob(sampleLine(x0,y0,lerp(x0,x1,.88),lerp(y0,y1,.88)),false,seed,p);ctx.restore();label='posing';lx=lerp(x0,x1,.62);ly=lerp(y0,y1,.62)-12;}
  else if(f.src==='ron'){const sx=lerp(x0,x1,.15),sy=lerp(y0,y1,.15),ex=lerp(x0,x1,.85),ey=lerp(y0,y1,.85);wob(sampleLine(sx,sy,ex,ey),false,seed,p);
    if(p>=1){iLine(ex,ey,ex-Math.cos(ang-.5)*11,ey-Math.sin(ang-.5)*11,seed+1);iLine(ex,ey,ex-Math.cos(ang+.5)*11,ey-Math.sin(ang+.5)*11,seed+2);}
    // a little hatch along it
    for(let k=1;k<4;k++){const t=.25+k*.15;if(t>p*.9)break;const hx=lerp(x0,x1,t),hy=lerp(y0,y1,t);iLine(hx-Math.sin(ang)*5,hy+Math.cos(ang)*5,hx+Math.sin(ang)*5,hy-Math.cos(ang)*5,seed+3+k);}
    label='asleep';{const mx=lerp(x0,x1,.5),my=lerp(y0,y1,.5),d=Math.hypot(l.cx-mx,l.cy-my)||1;lx=mx+(l.cx-mx)/d*26;ly=my+(l.cy-my)/d*26+6;}}
  else{ // val: two tiny ticks between her and the hushed neighbour
    const mx=lerp(x0,x1,.55),my=lerp(y0,y1,.55);for(let k=0;k<2;k++){if(p<.4+k*.3)break;const ox=Math.cos(ang)*(k*8-4),oy=Math.sin(ang)*(k*8-4);
      iLine(mx+ox-Math.sin(ang)*7,my+oy+Math.cos(ang)*7,mx+ox+Math.sin(ang)*7,my+oy-Math.cos(ang)*7,seed+k);}
    label=f.chair===((by+1)%n)?'tut':'';const [vx,vy]=innerPos(by,l.r-70);lx=vx;ly=vy+6;}
  if(label&&p>=1)text(label,lx,ly,HAND,19,C.red,'center',.95,-.06);
  if(f.cancelled&&now-f.t>380){const q=Math.min(1,(now-f.t-380)/200);const mx=lerp(x0,x1,.5),my=lerp(y0,y1,.5);setPen(C.red,2.2,0,.9,1,false);
    wob(sampleLine(mx-Math.cos(ang)*18-Math.sin(ang)*12,my-Math.sin(ang)*18+Math.cos(ang)*12,mx+Math.cos(ang)*18+Math.sin(ang)*12,my+Math.sin(ang)*18-Math.cos(ang)*12),false,seed+9,q);
    if(q>=1&&label)text('behaving',mx,my+26,HAND,16,C.red,'center',.9,-.04);}}
function drawBar(l,introT){const a=Math.max(0,Math.min(1,(introT-1.6)/.3));if(a<=0)return;
  setPen(C.pencil,1.5,0,.75*a,1.2,false);
  const rows=l.barRows===2&&S.bar.length>6?2:1;const sh=l.bar.y>815?28:48;for(let r=0;r<rows;r++){const y=l.bar.y+r*150;iLine(l.bar.x0,y,l.bar.x1,y,200+r);iLine(l.bar.x0,y+12,l.bar.x1,y+12,210+r);
    for(let s=0;s<7;s++){const x=l.bar.x0+60+s*(l.bar.x1-l.bar.x0-120)/6;iLine(x,y+12,x-5,y+12+sh,220+s+r*9);iLine(x,y+12,x+5,y+12+sh,230+s+r*9);iLine(x-10,y+12,x+10,y+12,240+s);}}
  text('the bar',l.bar.x0+2,l.bar.y+(sh>30?40:34),HAND,17,C.pencil,'left',.8*a);}
function drawCrumbs(l){const p=Math.min(1,(now-S.overlayT)/1100);for(let i=0;i<6;i++){const a=hsh(i,9,9)*Math.PI*2,r0=l.r*(.3+hsh(i,8,8)*.5);const x=l.cx+Math.cos(a)*r0+easeOut(p)*(60+i*14),y=l.cy+Math.sin(a)*r0+easeOut(p)*(20+i*6);setPen(C.ink,1.6,0,1,.6,false);iLine(x-7,y-2,x+7,y+2,980+i);}}
function labelAlpha(id){const e=edgeOf(id);if(!e)return 0;const t=S.discT[ekey(e)];return t==null?1:Math.max(0,Math.min(1,(now-t)/400));}
function drawGuests(l,introT,which){const faces=facesNow();const n=S.wedding.chairs;
  const dragging=drag?gp(drag.id):null;
  if(which!=='bar')S.seats.forEach((id,i)=>{if(!id||(drag&&drag.id===id))return;const p=gp(id);
    let face=faces[i]||'neutral';if(p.face&&now<p.faceUntil)face=p.face;
    const sq=p.sq?Math.max(0,1-(now-p.sq)/260):0;const sy=1-.15*Math.sin(sq*Math.PI)*(sq>.5?1:-.66);
    const wig=p.wiggle&&now-p.wiggle<300?Math.sin((now-p.wiggle)/30)*4:0;
    let gaze=null;if(dragging){const dx=dragging.x-p.x,dy=dragging.y-p.y,d=Math.hypot(dx,dy)||1;gaze=[dx/d,dy/d];}
    const col=isDancing(i)?C.pencil:C.ink;
    ctx.save();ctx.translate(p.x+wig,p.y);ctx.scale(1/sy,sy);
    pen.v=BOIL;drawGuest(id,0,-4,1,face,col,p.seed,gaze);pen.v=0;
    ctx.restore();
    const np=namePos(i);const nm=R.GUESTS[id].name;
    text(nm,np.x+wig,np.y,HAND,20,col,'center');
    if(isRinged(id)){const nw=measure(nm,HAND,20);const pul=S.ringPulse[id]&&now-S.ringPulse[id]<900&&Math.floor(now/150)%2;setPen(C.red,pul?2.6:1.6,0,.88,1.3,false);iEllipse(np.x+wig,np.y-7,nw/2+10,15,p.seed+9);}
    const rl=relLabel(id);if(rl){const a=labelAlpha(id);if(a>0){if(np.above)text(rl,np.x+measure(nm,HAND,20)/2+(isRinged(id)?16:8),np.y,HAND,16,C.red,'left',.95,0,a);else text(rl,np.x,np.y+19,HAND,16,C.red,'center',.95,0,a);}}
  });
  if(which!=='seated'){const bs=barScale();S.bar.forEach((id,k)=>{if(drag&&drag.id===id)return;const p=gp(id);const wig=p.wiggle&&now-p.wiggle<300?Math.sin((now-p.wiggle)/30)*4:0;
    placeCard(id,p.x+wig,p.y,bs,C.pencil,(hsh(p.seed,k,2)-.5)*.14,'neutral',p.seed);
    const rl=relLabel(id);if(rl){const a=labelAlpha(id);if(a>0)text(rl,p.x,p.y+50*bs+16,HAND,15,C.red,'center',.95,0,a);}});}}
function drawBubble(l){const b=S.bubble;if(!b)return;const str=fmt(b.show);const pk=b.punch?Math.max(0,1-(now-b.punch)/140):0;const born=Math.min(1,(now-b.born)/160);const sc=b.scale*(1+((b.pAmt||1)-1)*pk)*(.6+.4*easeOutBack(born));const w=Math.max(100,measure(str,HAND,52)+40)*sc,h=76*sc;
  ctx.save();ctx.fillStyle=C.card;ctx.beginPath();ctx.ellipse(b.x,b.y,w/2,h/2,0,0,7);ctx.fill();ctx.restore();
  setPen(C.ink,2,BOIL,1,1.1);wob(sampleArc(b.x,b.y,w/2,h/2,0,Math.PI*2),true,301);
  {const ca=Math.cos(b.a),sa=Math.sin(b.a),bx0=b.x+ca*w*.42,by0=b.y+sa*h*.42;const px=-sa,py=ca;iPoly([[bx0+px*10,by0+py*10],[b.x+ca*(w*.5+30),b.y+sa*(h*.5+30)],[bx0-px*10,by0-py*10]],false,302);}
  text(str,b.x,b.y+17*sc,HAND,52*sc,C.gold,'center');
  if(S.scratch&&now-S.scratch.t<900){setPen(C.red,2.4,0,.9,1.4,false);const p=Math.min(1,(now-S.scratch.t)/200);const pts=[];for(let i=0;i<=8;i++)pts.push([b.x-w/2+8+i*(w-16)/8,b.y+(i%2?-10:10)]);wob(pts.flatMap((q,i)=>i?sampleLine(pts[i-1][0],pts[i-1][1],q[0],q[1]):[]),false,303,p);}
  const tx=lay().col?lay().col.x+lay().col.w-60:lay().card.x+lay().card.w-110,ty=lay().col?420:180;
  S.flyers=S.flyers.filter(f=>{const p=(now-f.t)/f.dur;if(p<0)return true;if(p>=1)return false;const x=lerp(f.x0,tx,p),y=lerp(f.y0,ty,p)-Math.sin(p*Math.PI)*120;
    text(fmt(f.v),x,y,HAND,24,C.gold,'center',1-p*.3);return true;});}
const ROWY=[256,310,364];
function drawColumn(l,introT){const x=l.col.x,w=l.col.w;const tp=Math.max(0,Math.min(1,introT/.9));
  setPen(C.ink,1.6,0,1,1);iLine(x-30,70,x-30,830,401);
  const wd=S.wedding;
  const cs=Math.min(40,40*Math.min(1,(w-60)/Math.max(1,measure(wd.couple,FELL,40))));
  text(wd.couple,x,104,FELL,cs,C.ink,'left',1,0,tp);
  text(`${wd.venue}. Saturday.`,x,140,FELL,22,C.ink,'left',1,0,tp);
  text(`Wedding ${S.wi+1} of ${S.run.weddings.length}`,x,170,HAND,19,C.pencil,'left',1,0,tp);
  text(`Booking no. ${S.run.booking||S.seed}`,x+w,170,HAND,17,C.pencil,'right',.9,0,tp);
  text(`Needs ${fmt(wd.target)} laughs`,x,210,HAND,26,C.red,'left',1,-.02,tp);
  // ledger, with the menu's twists
  const rows=R.COURSE_NAMES||['Starter','Main','Pudding'];
  rows.forEach((r,i)=>{const y=ROWY[i];const cur=S.course===i&&S.phase!=='lost'&&S.phase!=='won';text(r,x,y,FELL,24,C.ink,'left',cur||S.ledger[i]!=null?1:.55,0,tp);
    const rw=measure(r,FELL,24);
    if(S.laps[i]>1)text(S.laps[i]===2?'ii':'iii',x+rw+8,y,HAND,20,C.red,'left',.95);
    if(cur&&S.course<3){setPen(C.red,1.6,0,.9,1,false);iLine(x-2,y+5,x+rw+2,y+6,430+i);}
    ctx.save();ctx.fillStyle=C.pencil;for(let d=x+130;d<x+w-110;d+=9){ctx.beginPath();ctx.arc(d,y-6,1.1,0,7);ctx.fill();}ctx.restore();
    if(S.ledger[i]!=null){const p=Math.min(1,(now-S.ledgerT[i])/400);text(fmt(S.ledger[i]),x+w-10,y,HAND,26,C.ink,'right',1,0,p);}
    const t=twistAt(i);const line=t?twistText(t,i):'As drafted.';
    text(line,x+12,y+24,HAND,17,t?C.pencil:C.pencil,'left',t?.95:.6,0,tp);
    if(S.ledger[i]!=null&&t){const lw=measure(line,HAND,17);setPen(C.pencil,1.4,0,.85,1,false);iLine(x+8,y+18,x+16+lw,y+19,440+i);}
  });
  setPen(C.ink,1.4,0,1,.8);iLine(x+w-160,398,x+w,398,402);
  text('Laughter',x,442,FELL,24,C.ink,'left');
  const ts=fmt(S.tallyShown),tp2=S.tallyPunch?Math.max(0,1-(now-S.tallyPunch)/160):0,size=Math.min(60,60*Math.min(1,260/Math.max(1,measure(ts,HAND,60))))*(1+.12*tp2);
  text(ts,x+w-10,448,HAND,size,C.gold,'right');
  if(S.stamped)drawStamp(x+w-110,494,Math.min(1,(now-S.stampT)/180));
  if(S.phase==='between'){text('Moves',x,532,FELL,22,C.ink,'left',.9);for(let i=0;i<S.movesMax;i++){const tx=x+90+i*34,ty=524;const extra=i>=((R.TUNE&&R.TUNE.moves)||2);setPen(extra?C.red:C.pencil,2,0,1,.8,false);
      iPoly([[tx,ty],[tx+7,ty+8],[tx+20,ty-10]],false,410+i);if(i>=S.moves){setPen(C.red,2,0,.9,.8,false);iLine(tx-4,ty-12,tx+24,ty+12,420+i);}}
    text('Tap the glass for the '+rows[S.course].toLowerCase()+'.',x,562,HAND,18,C.pencil,'left',.9);}
  drawSlips(x,584,150);
  const id=S.inspect||(drag&&drag.id);if(id&&R.GUESTS[id])inspectCard(id,x,632,w);}
function drawSlips(x,y,step){S.tricks.forEach((tid,k)=>{const t=R.TRICKS[tid];if(!t)return;const lift=S.slips[tid]&&now-S.slips[tid]<900?6*Math.sin(Math.min(1,(now-S.slips[tid])/900)*Math.PI):0;
  const sx=x+k*step,sy=y-lift,sw=step-12,sh=30;ctx.save();ctx.translate(sx+sw/2,sy+sh/2);ctx.rotate((hsh(k,3,3)-.5)*.05);ctx.translate(-(sx+sw/2),-(sy+sh/2));
  ctx.fillStyle=C.card;ctx.fillRect(sx,sy,sw,sh);setPen(C.pencil,1.4,0,.9,.8,false);iPoly([[sx,sy],[sx+sw,sy],[sx+sw,sy+sh],[sx,sy+sh]],true,450+k);
  text(t.name,sx+10,sy+21,HAND,17,C.ink,'left',.9);
  if(S.slipTick[tid]){setPen(C.red,2,0,.95,.8,false);const tx=sx+sw-22,ty=sy+15;iPoly([[tx,ty],[tx+5,ty+6],[tx+14,ty-8]],false,460+k);}
  ctx.restore();});}
function drawHeaderPortrait(l,introT){const x=70,w=760,tp=Math.max(0,Math.min(1,introT/.9));const wd=S.wedding;
  text(wd.couple,x,104,FELL,38,C.ink,'left',1,0,tp);text(`${wd.venue}. Wedding ${S.wi+1} of ${S.run.weddings.length}`,x,138,FELL,22,C.ink,'left',1,0,tp);
  text(`Booking no. ${S.run.booking||S.seed}`,x,164,HAND,16,C.pencil,'left',.9,0,tp);
  text(`Needs ${fmt(wd.target)}`,x,196,HAND,26,C.red,'left',1,-.02,tp);
  const rows=['S','M','P'];let lx=x;rows.forEach((k,i)=>{const s=`${k} ${S.ledger[i]!=null?fmt(S.ledger[i]):'-'}${S.laps[i]>1?(S.laps[i]===2?' ii':' iii'):''}`;text(s,lx,230,HAND,22,C.ink,'left');const sw=measure(s,HAND,22);
    if(S.course===i&&S.course<3){setPen(C.red,1.5,0,.9,1,false);iLine(lx,235,lx+sw,236,430+i);}lx+=sw+12;if(i<2){text('·',lx-8,230,HAND,22,C.pencil,'left');lx+=6;}});
  text('/ '+fmt(wd.target),lx+4,230,HAND,22,C.pencil,'left');
  const tn=twistNow();if(tn)text(twistText(tn,S.course),x,258,HAND,18,C.pencil,'left',.95);else{const nx=twistAt(S.course+1);if(nx&&S.course<2)text('Next: '+twistText(nx,S.course+1),x,258,HAND,17,C.pencil,'left',.7);}
  const ts=fmt(S.tallyShown);text(ts,x+w,190,HAND,Math.min(60,60*Math.min(1,300/Math.max(1,measure(ts,HAND,60)))),C.gold,'right');
  if(S.stamped)drawStamp(x+w-80,236,Math.min(1,(now-S.stampT)/180));
  if(S.phase==='between'){text('Moves',x+520,230,FELL,20,C.ink,'left');for(let i=0;i<S.movesMax;i++){const tx=x+600+i*30,ty=223;const extra=i>=((R.TUNE&&R.TUNE.moves)||2);setPen(extra?C.red:C.pencil,2,0,1,.8,false);iPoly([[tx,ty],[tx+6,ty+7],[tx+18,ty-9]],false,410+i);if(i>=S.moves){setPen(C.red,2,0,.9,.8,false);iLine(tx-4,ty-11,tx+22,ty+11,420+i);}}}
  setPen(C.ink,1.4,0,1,1);iLine(x,276,x+w,276,430);
  drawSlips(x,1300,190);
  const id=S.inspect||(drag&&drag.id);if(id&&R.GUESTS[id])inspectCard(id,70,1345,760);}
function inspectCard(id,x,y,w){const g=R.GUESTS[id];const h=portrait?190:196;
  ctx.save();ctx.translate(x+w/2,y+h/2);ctx.rotate(.008);ctx.translate(-(x+w/2),-(y+h/2));
  setPen(C.ink,1.8,0,1,1);iPoly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],true,strSeed(id)+500);
  drawGuest(id,x+70,y+84,1.3,'neutral',C.ink,strSeed(id));
  const ns=Math.min(34,34*Math.min(1,(w-170)/Math.max(1,measure(g.name,FELL,34))));
  text(g.name,x+150,y+50,FELL,ns,C.ink,'left');let ry=y+76;if(g.role){text(g.role,x+150,ry,FELL,19,C.pencil,'left');}
  if(isRinged(id)){const rw=g.role?measure(g.role,FELL,19)+14:0;text('ringed',x+150+rw,ry,HAND,19,C.red,'left',.95);}
  const lines=wrapRich(g.text,20,w-170);lines.forEach((ln,i)=>richText(ln,x+150,y+106+i*26,20,C.ink,'left'));
  const rl=relLabel(id);if(rl)text(rl,x+150,y+h-12,HAND,18,C.red,'left',.95);
  ctx.restore();}
function trickSketch(id,x,y,k){setPen(C.ink,1.8,0,1,1);const s=k;
  if(id==='openbar'){iPoly([[x-18*s,y-30*s],[x+18*s,y-30*s],[x+14*s,y+30*s],[x-14*s,y+30*s]],true,701);iLine(x-17*s,y-14*s,x+17*s,y-14*s,702);iArc(x+20*s,y,10*s,-Math.PI/2,Math.PI/2,703);}
  else if(id==='speeches1'||id==='speeches'){iCircle(x,y-20*s,12*s,711);iLine(x,y-8*s,x,y+30*s,712);iLine(x-14*s,y+30*s,x+14*s,y+30*s,713);for(let i=0;i<3;i++)iArc(x,y-20*s,(20+i*8)*s,-Math.PI*.3,Math.PI*.3,714+i);}
  else if(id==='lazysusan'){iEllipse(x,y,36*s,14*s,721);iEllipse(x,y+6*s,36*s,14*s,722);wob(sampleArc(x,y,24*s,9*s,Math.PI*.2,Math.PI*1.6),false,723);iPoly([[x-24*s,y-4*s],[x-18*s,y-12*s],[x-14*s,y-2*s]],false,724);}
  else if(id==='pencil'){iPoly([[x-34*s,y+22*s],[x+22*s,y-24*s],[x+32*s,y-14*s],[x-24*s,y+32*s]],true,731);iPoly([[x-34*s,y+22*s],[x-40*s,y+38*s],[x-24*s,y+32*s]],false,732);iLine(x+14*s,y-17*s,x+24*s,y-7*s,733);}
  else if(id==='gossip'){iCircle(x-20*s,y-6*s,13*s,741);iCircle(x+20*s,y-6*s,13*s,742);iArc(x-20*s,y+26*s,20*s,Math.PI*1.1,Math.PI*1.9,743);iArc(x+20*s,y+26*s,20*s,Math.PI*1.1,Math.PI*1.9,744);
    iArc(x,y-34*s,14*s,Math.PI*1.1,Math.PI*1.9,745);iLine(x-6*s,y-26*s,x-12*s,y-18*s,746);}}
function drawStamp(x,y,p){ctx.save();ctx.translate(x,y);ctx.rotate(-6*Math.PI/180);const s=1+(1-p)*.6;ctx.scale(s,s);ctx.globalAlpha=p;
  setPen(C.gold,3,0,1,1.4);iEllipse(0,0,70,30,777);text('Done.',0,11,FELL,32,C.gold,'center');ctx.restore();}
function drawMute(){const [x,y]=mutePos();const m=AU.isMuted&&AU.isMuted();setPen(C.pencil,1.8,0,.9,.6,false);
  iEllipse(x-6,y+10,7,5,601);iLine(x+1,y+9,x+1,y-14,602);iPoly([[x+1,y-14],[x+12,y-8],[x+10,y-2]],false,603);if(m){setPen(C.red,2,0,.9,.6,false);iLine(x-16,y-16,x+16,y+16,604);}}
function sheet(l,rot,seed,hh){const cd=l.card;const h=hh||(cd.h-(portrait?320:140));const x=cd.x+(portrait?40:160),y=cd.y+(portrait?160:Math.max(70,(cd.h-h)/2)),w=cd.w-(portrait?80:320);
  ctx.save();ctx.translate(x+w/2,y+h/2);ctx.rotate(rot);ctx.translate(-(x+w/2),-(y+h/2));ctx.fillStyle=C.card;ctx.fillRect(x,y,w,h);
  ctx.globalCompositeOperation='multiply';ctx.globalAlpha=.06;ctx.fillStyle=grainPat;ctx.fillRect(x,y,w,h);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  setPen(C.ink,1.6,0,1,1);iPoly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],true,seed);return {x,y,w,h};}
function drawBook(l){const B=S.book;const r=sheet(l,.012,880,portrait?null:560);
  ctx.save();ctx.strokeStyle=C.pencil;ctx.globalAlpha=.18;ctx.lineWidth=1;for(let yy=r.y+130;yy<r.y+r.h-20;yy+=34){ctx.beginPath();ctx.moveTo(r.x+20,yy);ctx.lineTo(r.x+r.w-20,yy);ctx.stroke();}ctx.restore();
  text('The Little Black Book',r.x+r.w/2,r.y+66,FELL,44,C.ink,'center');
  text('Some people you invite. Some people you hire.',r.x+r.w/2,r.y+104,FELLI,22,C.ink,'center');
  B.hdr=[r.x+r.w/2+(portrait?0:250),r.y+92];B.noteAt=portrait?[r.x+40,r.y+r.h-70,'left']:[r.x+r.w-30,r.y+36,'right'];
  const cw=portrait?r.w-80:(r.w-120)/3,ch=portrait?230:r.h-220;
  B.boxes=[];
  B.offers.forEach((id,k)=>{const bx=portrait?r.x+40:r.x+40+k*(cw+20),by=portrait?r.y+150+k*(ch+20):r.y+150;B.boxes.push([bx,by,cw,ch]);
    const g=R.GUESTS[id],t=R.TRICKS[id];const cx=bx+cw/2;
    if(g){drawGuest(id,portrait?bx+70:cx,portrait?by+90:by+80,1.5,'grin',C.ink,strSeed(id));}
    else{const sx=portrait?bx+70:cx,sy=portrait?by+90:by+80;trickSketch(id,sx,sy,1.4);}
    const tx=portrait?bx+150:cx,align=portrait?'left':'center',ty=portrait?by+56:by+190;
    text(g?g.name:t.name,tx,ty,HAND,34,C.ink,align);text(g?(g.role||'for hire'):'a planner’s trick',tx,ty+28,FELLI,19,C.pencil,align);
    const lines=wrapRich(g?g.text:t.text,21,portrait?cw-160:cw-30);lines.forEach((ln,i)=>richText(ln,tx,ty+64+i*27,21,C.ink,align));
    if(B.chosen>=0&&k!==B.chosen){const p=Math.min(1,(now-B.ct)/450);setPen(C.ink,2.6,0,1,1.6,false);wob(sampleLine(bx+10,by+ch*.25,bx+cw-10,by+ch*.75),false,900+k,p);wob(sampleLine(bx+cw-14,by+ch*.3,bx+14,by+ch*.7),false,910+k,Math.max(0,p*1.4-.4));}
    if(B.chosen===k){setPen(C.ink,2,0,1,1.6,false);iEllipse(cx,by+ch/2,cw/2+6,ch/2-6,920);}});
  if(!B.offers.length)text('Nobody free this week.',r.x+r.w/2,r.y+260,HAND,26,C.pencil,'center');
  if(B.chosen<0)text(B.offers.length?'Pick one.':'',r.x+r.w/2,r.y+r.h-26,HAND,22,C.pencil,'center');
  const fresh=S.newUnlocks.filter(u=>u.w==null||u.w===S.wi);if(S.newUnlocks.length){const names=S.newUnlocks.map(u=>(R.GUESTS[u.id]||R.TRICKS[u.id]||{name:u.id}).name).join(', ');
    text('New in the address book: '+names+'.',r.x+30,r.y+r.h-26,HAND,19,C.red,'left',.95,-.01,Math.min(1,(now-B.t-600)/700));}
  drawNotes('book');
  if(!B.offers.length&&B.chosen<0&&now-B.t>1600){B.chosen=0;setTimeout(()=>startWedding(S.wi+1),400);}}
function drawEnd(l){const p=Math.min(1,(now-S.overlayT)/900);if(p<=0)return;
  if(S.phase==='lost'){const wd=S.wedding;const cx=l.col?l.col.x:l.cx,cy=l.col?650:1380;
    const lines=['Table flipped.',`${firstName()}'s mum will be on the phone.`];
    if(l.col){
      text(lines[0],cx,cy,FELL,48,C.red,'left',1,-.03,p);text(lines[1],cx,cy+40,FELLI,22,C.ink,'left',1,0,p);text('Turn the page',cx,cy+110,HAND,30,C.ink,'left',p);S.end.again=[cx+100,cy+100];setPen(C.ink,1.6,0,p,1.2,false);iLine(cx,cy+118,cx+180,cy+120,950);}
    else{text(lines[0],cx,cy,FELL,48,C.red,'center',1,-.03,p);text(lines[1],cx,cy+40,FELLI,22,C.ink,'center',1,0,p);text('Turn the page',cx,cy+110,HAND,30,C.ink,'center',p);S.end.again=[cx,cy+100];}
    return;}
  const r=sheet(l,-.01,960);text('Second time lucky.',r.x+r.w/2,r.y+80,FELL,52,C.ink,'center',1,0,p);text('Even Derek laughed. Well, he exhaled.',r.x+r.w/2,r.y+118,FELLI,24,C.ink,'center',p);
  S.history.forEach((h,k)=>{const cols=portrait?2:4,cw=(r.w-80)/cols;const bx=r.x+40+(k%cols)*cw,by=r.y+170+Math.floor(k/cols)*230;const rot=(hsh(k,4,4)-.5)*.08;
    ctx.save();ctx.translate(bx+cw/2,by+90);ctx.rotate(rot);setPen(C.ink,1.6,0,1,1);iPoly([[-cw/2+12,-90],[cw/2-12,-90],[cw/2-12,90],[-cw/2+12,90]],true,970+k);
    ctx.fillStyle=C.red;ctx.beginPath();ctx.arc(0,-82,5,0,7);ctx.fill();
    text(h.couple,0,-40,FELL,24,C.ink,'center');text(h.venue,0,-14,FELLI,17,C.pencil,'center');text(fmt(h.total),0,40,HAND,34,C.gold,'center');text('needed '+fmt(h.target),0,70,HAND,17,C.pencil,'center');ctx.restore();});
  text('Turn the page',r.x+r.w/2,r.y+r.h-40,HAND,30,C.ink,'center',p);S.end.again=[r.x+r.w/2,r.y+r.h-50];}
// ---------------------------------------------------------------- address book (run end)
function tallyMarks(x,y,n,seed){setPen(C.ink,1.8,0,1,1,false);for(let i=0;i<n;i++){const g=Math.floor(i/5),k=i%5,gx=x+g*44;
  if(k<4)iLine(gx+k*8,y-12,gx+k*8+1,y+12,seed+i);else iLine(gx-4,y+8,gx+30,y-8,seed+i);}}
function drawAddress(l){const A=S.addr;{const cd=l.card;ctx.save();ctx.fillStyle=C.card;deckle(cd.x,cd.y,cd.w,cd.h);ctx.fill();ctx.clip();ctx.globalCompositeOperation='multiply';ctx.globalAlpha=.06;ctx.fillStyle=grainPat;ctx.fillRect(cd.x,cd.y,cd.w,cd.h);ctx.restore();}const r=sheet(l,.006,1010,portrait?1300:null);const p=Math.min(1,(now-S.overlayT)/700);
  // ruled notebook page
  ctx.save();ctx.strokeStyle=C.pencil;ctx.globalAlpha=.16;ctx.lineWidth=1;for(let yy=r.y+120;yy<r.y+r.h-14;yy+=32){ctx.beginPath();ctx.moveTo(r.x+14,yy);ctx.lineTo(r.x+r.w-14,yy);ctx.stroke();}ctx.restore();
  setPen(C.red,1.2,0,.5,.8,false);iLine(r.x+56,r.y+10,r.x+56,r.y+r.h-10,1011);
  text('Address book',r.x+76,r.y+62,FELL,44,C.ink,'left',1,0,p);
  text('Who will come, and who might.',r.x+78,r.y+94,FELLI,20,C.pencil,'left',1,0,p);
  // tallies in the corner
  const pr=S.profile||defProfile();const tx=r.x+r.w-(portrait?260:300);
  text('Runs',tx,r.y+46,HAND,20,C.ink,'left');tallyMarks(tx+64,r.y+40,Math.min(pr.runs||0,25),1020);
  text('Wins',tx,r.y+84,HAND,20,C.ink,'left');tallyMarks(tx+64,r.y+78,Math.min(pr.wins||0,25),1060);
  const unl=new Set(unlockedSet());const fresh=S.newUnlocks.map(u=>u.id);
  const ids=Object.keys(R.GUESTS).concat(Object.keys(R.TRICKS).filter(t=>(R.ALL_UNLOCKABLE||[]).includes(t)&&!(R.START_UNLOCKED||[]).includes(t)));
  const cols=portrait?2:3,cw=(r.w-100)/cols,rowH=portrait?44:Math.min(46,(r.h-200)/Math.ceil(ids.length/cols));
  let fi=0;
  ids.forEach((id,k)=>{const c=Math.floor(k/Math.ceil(ids.length/cols)),row=k%Math.ceil(ids.length/cols);const x=r.x+76+c*cw,y=r.y+150+row*rowH;
    const g=R.GUESTS[id]||R.TRICKS[id];const name=g.name;const isNew=fresh.includes(id);
    if(unl.has(id)&&!isNew){text(name,x,y,HAND,22,C.ink,'left');if(g.role)text(g.role,x+measure(name,HAND,22)+8,y,HAND,15,C.pencil,'left',.9);else if(R.TRICKS[id])text('a trick',x+measure(name,HAND,22)+8,y,HAND,15,C.pencil,'left',.9);}
    else if(isNew){const d=900+fi*900;fi++;const q=Math.max(0,Math.min(1,(now-S.overlayT-d)/700));if(q>0&&!A.penned[id]){A.penned[id]=1;au('sfx','pen',.7);}
      text(name,x,y,HAND,22,C.ink,'left',1,-.01,q);if(q>=1)text('new',x+measure(name,HAND,22)+8,y,HAND,15,C.red,'left',.95,-.06);}
    else{ctx.save();ctx.font=fontOf(HAND,22);ctx.strokeStyle=C.pencil;ctx.globalAlpha=.8;ctx.lineWidth=.8;ctx.strokeText(name,x,y);ctx.restore();
      const cond=(R.UNLOCKS&&R.UNLOCKS[id])||'';const cl=wrap(cond,HAND,14,cw-24);cl.slice(0,2).forEach((s,j)=>text(s,x,y+15+j*14,HAND,14,C.pencil,'left',.95));}});
  text('Another booking',r.x+r.w/2,r.y+r.h-28,HAND,30,C.ink,'center',p);setPen(C.ink,1.6,0,p,1.2,false);iLine(r.x+r.w/2-100,r.y+r.h-20,r.x+r.w/2+100,r.y+r.h-18,1090);A.again=[r.x+r.w/2,r.y+r.h-38];}

// ---------------------------------------------------------------- dev / test hooks
function devState(st){S.profile=S.profile||loadProfile();S.seed=st.seed>>>0;S.run={seed:S.seed,booking:String(S.seed),weddings:[st.wedding],edges:st.edges||[]};
  S.edges=S.run.edges;S.tricks=(st.tricks||[]).slice();S.pros=(st.pros||[]).slice();S.history=[];S.runLog=[];S.newUnlocks=[];S.discovered=(st.discovered||[]).slice();S.discT={};
  startWedding(0);S.course=st.course||0;S.guests=R.guestsFor?R.guestsFor(st.wedding,S.course,S.pros):st.wedding.guests.slice();
  st.seats.forEach(id=>{if(id&&!S.guests.includes(id))S.guests.push(id);});(st.bar||[]).forEach(id=>{if(!S.guests.includes(id))S.guests.push(id);});
  S.seats=st.seats.slice();S.bar=S.guests.filter(g=>!S.seats.includes(g));S.movesMax=st.movesMax||2;S.moves=S.movesMax;
  if(S.late&&S.late.course<=S.course){S.late.arrived=true;S.late.seated=S.seats.includes(S.late.id);}
  S.phase='intro';S.intro=now-(st.phase==='intro'?0:2600);faceCache.key='';}
function dropTo(id,where){const from=S.seats.indexOf(id)>=0?{chair:S.seats.indexOf(id)}:{bar:true};let x,y;if(where==='bar'){const l=lay();x=(l.bar.x0+l.bar.x1)/2;y=l.bar.y-40;}else{[x,y]=chairPos(where);}drop({id,from},x,y);}
function bookPick(k){const B=S.book;if(!B||!B.boxes[k])return false;const bx=B.boxes[k];B.t=Math.min(B.t,now-900);bookClick(bx[0]+bx[2]/2,bx[1]+bx[3]/2);return true;}
window.__PC={S,R,bookPick,startRun,startWedding,serve,tryServe,devState,dropTo,openAddress,openBook,arriveLate,
  get run(){return S.run;},get seed(){return S.seed;},get speed(){return speed;},set speed(v){speed=v;},get notes(){return S.tn;},get profile(){return S.profile;}};

// ---------------------------------------------------------------- boot
(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(()=>{if(!S.run)startRun();});
requestAnimationFrame(frame);
})();
