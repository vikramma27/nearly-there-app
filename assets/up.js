{
// The ride up a real flyover: Kathipara in Chennai, from the same map data and drawn with the same heights as in the app.
const box=document.querySelector('.up'),cv=document.getElementById('ride')
if(box&&cv&&window.CanvasRenderingContext2D){
const g=cv.getContext('2d'),still=matchMedia('(prefers-reduced-motion: reduce)').matches,TALL=1.5
const cl=t=>Math.max(0,Math.min(1,t)),span=(p,a,b)=>cl((p-a)/(b-a)),soft=t=>t*t*(3-2*t)
const read=f=>{const p=[];let d=0;for(let i=0;i<f.length;i+=3){if(i)d+=Math.hypot(f[i]-f[i-3],f[i+1]-f[i-2]);p.push({x:f[i],y:f[i+1],z:f[i+2]*TALL,d})}return edge(p)}
// To the right of each bend, so that strips of road hold together.
const edge=p=>{for(let i=0;i<p.length;i++){const a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)],l=Math.hypot(b.x-a.x,b.y-a.y)||1;p[i].rx=(b.y-a.y)/l;p[i].ry=-(b.x-a.x)/l}return p}
const way=read(UP.way),wrong=read(UP.wrong),end=way.at(-1).d,roads=UP.roads.map(r=>({k:r[0],l:r[1],p:read(r[2])}))
const at=(p,d)=>{let a=1,b=p.length-1;while(a<b){const m=a+b>>1;p[m].d<d?a=m+1:b=m}const u=p[a-1],v=p[a],t=cl((d-u.d)/(v.d-u.d||1));return{x:u.x+(v.x-u.x)*t,y:u.y+(v.y-u.y)*t,z:u.z+(v.z-u.z)*t,h:Math.atan2(v.x-u.x,v.y-u.y)}}
const wide=[0,6.2,5.8,5.2,4.4,3.6,3,2.8,2.8],tone=['','#8B83EC','#7A72DB','#6861C4','#534DA8','#454096','#393481','#393481','#393481']
// Colours that sink into the night with distance. Solid ones, so that no seams show between two pieces of road.
const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),sink=rgb('#2B2768'),shades={},shade=(c,f)=>{const n=Math.round(f*16),k=c+n;return shades[k]||(shades[k]='rgb('+rgb(c).map((v,i)=>Math.round(sink[i]+(v-sink[i])*n/16))+')')}
// Where nothing passes above the way, it may be drawn last and is never cut by a ramp that joins it.
for(const q of way)q.free=!roads.some(r=>r.l>0&&r.p.some(o=>o.z>q.z+3&&Math.hypot(o.x-q.x,o.y-q.y)<16))
const cars=[];for(const r of roads)if(r.k<=3){const L=r.p.at(-1).d;for(let k=40;k<L;k+=130)cars.push({p:r.p,L,o:k+Math.random()*60,v:(9+Math.random()*8)*(Math.random()<.5?-1:1)})}
const lamps=[];for(const r of roads)if(r.l>0)for(let d=0;d<r.p.at(-1).d;d+=30){const q=at(r.p,d);for(const s of[-1,1])lamps.push({x:q.x+Math.cos(q.h)*s*7,y:q.y-Math.sin(q.h)*s*7,z:q.z+7})}
let W,H,D,F,X0,Y0,C,sharp=1.75
const size=()=>{D=Math.min(devicePixelRatio||1,sharp);W=cv.clientWidth;H=cv.clientHeight;cv.width=W*D;cv.height=H*D;const big=W>900;F=(big?Math.min(W*.62,H*1.05):W*.95)*D;X0=W*(big?.66:.5)*D;Y0=H*(big?.56:.36)*D}
// From the world into the picture: right, down, far.
const see=(x,y,z)=>{const a=x-C.x,b=y-C.y,f=a*C.sh+b*C.ch,u=C.z-z;return[a*C.ch-b*C.sh,u*C.cp-f*C.sp,f*C.cp+u*C.sp]}
const NEAR=3,FAR=1100
const face=(c,fill,al)=>{const q=[];for(let i=0;i<c.length;i++){const a=c[i],b=c[(i+1)%c.length];if(a[2]>=NEAR)q.push(a);if(a[2]>=NEAR!==b[2]>=NEAR){const t=(NEAR-a[2])/(b[2]-a[2]);q.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,NEAR])}}
  if(q.length<3)return;g.globalAlpha=al;g.fillStyle=fill;g.beginPath();q.forEach((v,i)=>{const x=X0+F*v[0]/v[2],y=Y0+F*v[1]/v[2];i?g.lineTo(x,y):g.moveTo(x,y)});g.closePath();g.fill()}
const fog=d=>cl(1.15-d/FAR)
const strip=(a,b,w,z,fill,al)=>{const m=see((a.x+b.x)/2,(a.y+b.y)/2,a.z+z);if(m[2]<-40||m[2]>FAR||Math.abs(m[0])>m[2]*2.4+160)return;const f=fog(m[2])*al;if(f<.02)return
  const l=Math.hypot(b.x-a.x,b.y-a.y)||1,ex=al===1?(b.x-a.x)/l*.35:0,ey=al===1?(b.y-a.y)/l*.35:0
  face([see(a.x-a.rx*w-ex,a.y-a.ry*w-ey,a.z+z),see(b.x-b.rx*w+ex,b.y-b.ry*w+ey,b.z+z),see(b.x+b.rx*w+ex,b.y+b.ry*w+ey,b.z+z),see(a.x+a.rx*w-ex,a.y+a.ry*w-ey,a.z+z)],al===1?shade(fill,f):fill,al===1?1:f)}
// One soft band in one piece.
const band=(q,w,z,fill,al)=>{const l=[],r=[];for(const a of q){const u=see(a.x-a.rx*w,a.y-a.ry*w,a.z+z),v=see(a.x+a.rx*w,a.y+a.ry*w,a.z+z);if(u[2]<NEAR||v[2]<NEAR)continue;l.push(u);r.push(v)}if(l.length>1)face([...l,...r.reverse()],fill,al)}
const light=(x,y,z,r,c,al)=>{const v=see(x,y,z);if(v[2]<8||v[2]>FAR)return;const s=F*r/v[2],X=X0+F*v[0]/v[2],Y=Y0+F*v[1]/v[2];if(X<-50||X>W*D+50)return;g.globalAlpha=al*fog(v[2]);g.fillStyle=c;g.beginPath();g.arc(X,Y,Math.max(.7*D,Math.min(s,3.2*D)),0,7);g.fill()}
const route=(p,from,to,col)=>{const o=[];for(let i=1;i<p.length;i++){if(p[i].d<from||p[i-1].d>to)continue;let a=p[i-1],b=p[i];if(a.d<from){const q=at(p,from);a={...a,...q}}o.push([a,b,col])}return o}
let shown=0,want=0,last=performance.now(),run=false,slow=0
const draw=now=>{
  const dt=Math.min(.05,(now-last)/1000);last=now;
  // A weak phone gets a softer picture instead of a jerky one.
  slow=dt>.03?slow+1:Math.max(0,slow-1);if(slow>45&&sharp>1){sharp=1;slow=0;size()}
  shown+=(want-shown)*(still?1:1-Math.exp(-dt*6))
  const p=shown,m=60+(end-160)*soft(span(p,.06,.97))*.98,me=at(way,m),a=at(way,Math.max(0,m-22)),b=at(way,Math.min(end,m+75))
  // It begins high above the junction, comes down behind the rider, and swings out to the side while the road climbs.
  const drop=1-soft(span(p,0,.13)),side=Math.sin(Math.PI*span(p,.42,.74)),yaw=Math.atan2(b.x-a.x,b.y-a.y)+side*.62-drop*.5,tilt=.34+drop*.95+side*.12,back=72+side*46+drop*60,up=34+side*30+drop*470
  C={x:me.x-Math.sin(yaw)*back,y:me.y-Math.cos(yaw)*back,z:me.z+up,sh:Math.sin(yaw),ch:Math.cos(yaw),sp:Math.sin(tilt),cp:Math.cos(tilt)}
  const hor=Y0-F*Math.tan(tilt);g.setTransform(1,0,0,1,0,0);g.globalAlpha=1
  const sky=g.createLinearGradient(0,Math.min(0,hor-H*D*.6),0,Math.max(1,hor));sky.addColorStop(0,'#0F0D2B');sky.addColorStop(.75,'#2A2670');sky.addColorStop(1,'#5A4AA8');g.fillStyle=sky;g.fillRect(0,0,W*D,H*D)
  const gr=g.createLinearGradient(0,hor,0,H*D);gr.addColorStop(0,'#322D7C');gr.addColorStop(.16,'#1F1C52');gr.addColorStop(1,'#141233');g.fillStyle=gr;g.fillRect(0,Math.max(0,hor),W*D,H*D)
  for(const u of[7,6,5,4,3,2,1])for(const r of roads)if(r.k===u&&r.l===0)for(let i=1;i<r.p.length;i++)strip(r.p[i-1],r.p[i],wide[u]+1.1,0,'#25215E',1)
  for(const u of[7,6,5,4,3,2,1])for(const r of roads)if(r.k===u&&r.l===0)for(let i=1;i<r.p.length;i++)strip(r.p[i-1],r.p[i],wide[u],0,tone[u],1)
  for(const u of cars)if(!u.p[0].z){if(!still)u.o=(u.o+u.v*dt+u.L)%u.L;const q=at(u.p,u.o),s=u.v>0?-3:3;light(q.x+Math.cos(q.h)*s,q.y-Math.sin(q.h)*s,1,1.1,u.v>0?'#FFE9B0':'#FF7A63',.95)}
  // Shadows, so that the eye believes the height.
  for(const r of roads)if(r.l>0)for(let i=1;i<r.p.length;i++){const s=q=>({...q,z:0,x:q.x+q.z*.5,y:q.y-q.z*.4});strip(s(r.p[i-1]),s(r.p[i]),wide[r.k]*1.1,.05,'#0B0A22',.55)}
  const glow=span(p,-.01,.05),pulse=still?.8:.7+.3*Math.sin(now/300)
  const mine=route(way,m,Math.min(end,m+760)),near=(1-span(m,UP.fork+140,UP.fork+300))*glow
  // The road that is easily taken by mistake: broken, so that nobody takes it for the way.
  if(near>0)for(let d=4;d<400;d+=15){const q=[at(wrong,d),at(wrong,d+4.5),at(wrong,d+9)].map(e=>({...e,rx:Math.cos(e.h),ry:-Math.sin(e.h)}));band(q,2.5,.2,'#D3E4FF',.92*near*fog(see(q[1].x,q[1].y,0)[2]))}
  const ground=[];for(const[a,b]of mine){if(a.z>=.5||b.z>=.5)break;if(!ground.length)ground.push(a);ground.push(b)}
  band(ground,7.5,.3,'#FFC93C',.2*glow*pulse);band(ground,3.1,.45,'#FFC93C',glow)
  const lay=(a,b)=>{strip(a,b,6.5,.3,'#FFC93C',.16*glow*pulse);strip(a,b,3.1,.45,'#FFC93C',glow===1?1:glow*.99)}
  // Everything above the ground from far to near.
  const high=[];for(const r of roads)if(r.l>0)for(let i=1;i<r.p.length;i++){const a=r.p[i-1],b=r.p[i];high.push([see((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2)[2],a,b,r,i])}
  const top=[];for(const[a,b]of mine)if(a.z>=.5||b.z>=.5){if(b.free&&b.d<m+240)top.push([a,b]);else high.push([see((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2)[2]-9,a,b,null,0])}
  high.sort((a,b)=>b[0]-a[0])
  for(const[d,a,b,r,i]of high){if(d<-20||d>FAR)continue
    if(!r){lay(a,b);continue}
    const w=wide[r.k]*1.12,f=fog(d),deep=q=>Math.max(0,q.z-1.7)
    if(i%3===0&&a.z>3)for(const s of[-.42,.42]){const x=a.x+a.rx*w*s,y=a.y+a.ry*w*s,t=.95;face([see(x-a.rx*t,y-a.ry*t,0),see(x-a.rx*t,y-a.ry*t,a.z-1.6),see(x+a.rx*t,y+a.ry*t,a.z-1.6),see(x+a.rx*t,y+a.ry*t,0)],shade('#4A4498',f),1)}
    for(const s of[-1,1])face([see(a.x+a.rx*w*s,a.y+a.ry*w*s,deep(a)),see(b.x+b.rx*w*s,b.y+b.ry*w*s,deep(b)),see(b.x+b.rx*w*s,b.y+b.ry*w*s,b.z+.9),see(a.x+a.rx*w*s,a.y+a.ry*w*s,a.z+.9)],shade('#5A52B4',f),1)
    strip(a,b,w,0,'#D9D5FF',1);strip(a,b,w-.55,.05,r.l>1?'#A7A0FA':'#978FF2',1)}
  for(const[a,b]of top.reverse())lay(a,b)
  for(const l of lamps)light(l.x,l.y,l.z,.75,'#FFE3A0',.9)
  // The rider.
  const s=Math.sin(me.h),c=Math.cos(me.h),pt=(r,f,z,k)=>see(me.x+(c*r+s*f)*k,me.y+(-s*r+c*f)*k,me.z+z)
  const v=see(me.x,me.y,me.z+1);if(v[2]>NEAR){const X=X0+F*v[0]/v[2],Y=Y0+F*v[1]/v[2],R=F*15/v[2],q=g.createRadialGradient(X,Y,0,X,Y,R);q.addColorStop(0,'#FFC93C66');q.addColorStop(1,'#FFC93C00');g.globalAlpha=1;g.fillStyle=q;g.beginPath();g.arc(X,Y,R,0,7);g.fill()}
  const k=1+drop*2.2;for(const[z,e,f]of[[1.2,1.32,'#FFFFFF'],[1.5,1,'#E8452C']])face([pt(0,9.5*e,z,k),pt(6.2*e,-6.5*e,z,k),pt(0,-3.2*e,z,k),pt(-6.2*e,-6.5*e,z,k)],f,1)
  g.globalAlpha=1;tell(m);if(run)requestAnimationFrame(draw)
}
const sign=box.querySelector('.sign'),far=document.getElementById('far');let told=''
const tell=m=>{const gap=UP.fork-m,t=gap>18?`${Math.max(10,gap>=250?Math.round(gap/50)*50:Math.round(gap/10)*10)} m`:'';if(t!==told)far.textContent=told=t;sign.classList.toggle('on',shown>.13&&m<UP.fork+60);sign.classList.toggle('now',gap<=40)}
const lines=[...box.querySelectorAll('.line')],wrist=box.querySelector('.wrist')
const scroll=()=>{const r=box.getBoundingClientRect();want=cl(-r.top/(r.height-innerHeight));for(const l of lines)l.classList.toggle('now',want>=+l.dataset.from&&want<+l.dataset.to);if(wrist)wrist.classList.toggle('on',want>.7)}
size();scroll();shown=want
addEventListener('scroll',scroll,{passive:true});addEventListener('resize',()=>{size();scroll();if(!run)draw(performance.now())})
new IntersectionObserver(e=>{const on=e[0].isIntersecting;if(on&&!run){run=!still;last=performance.now();draw(last)}else if(!on)run=false}).observe(box)
if(still)addEventListener('scroll',()=>draw(performance.now()),{passive:true})
draw(performance.now())
}
}
