{
const root=document.documentElement
document.getElementById('lang').onclick=()=>{const l=root.dataset.l==='ta'?'en':'ta';root.dataset.l=root.lang=l;try{localStorage.setItem('l',l)}catch(e){}}
const head=document.querySelector('header')
const rel=document.getElementById('release')
if(rel)fetch('assets/release.json').then(r=>r.ok?r.json():null).then(r=>{if(r)rel.textContent=`${r.version} · ${r.mb} MB · ${r.date}`}).catch(()=>{})
// How new the places and roads are. The app fetches the same file.
const fresh=document.getElementById('fresh')
if(fresh)fetch('live.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(j=>{if(!j)return
const say=()=>{const ta=document.documentElement.lang==='ta',d=new Date(j.at).toLocaleString(ta?'ta-IN':'en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}),n=j.places.toLocaleString('en-IN')
fresh.textContent=ta?`இப்போது: ${n} இடங்கள், வரைபடம் ${d} நிலவரம்`:`Right now: ${n} places, map as of ${d}`;fresh.hidden=false}
say();new MutationObserver(say).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})}).catch(()=>{})

const film=document.querySelector('.film'),cv=document.getElementById('map')
if(film&&cv&&window.CanvasRenderingContext2D){
const g=cv.getContext('2d'),still=matchMedia('(prefers-reduced-motion: reduce)').matches
const S=SCENE,lines=[...film.querySelectorAll('.line')],hint=document.querySelector('.hint'),credit=document.querySelector('.credit')
const paths=S.roads.map(l=>{const p=new Path2D;for(const s of l){let x=s[0],y=s[1];p.moveTo(x,y);for(let i=2;i<s.length;i+=2)p.lineTo(x+=s[i],y+=s[i+1])}return p})
const way=f=>{const p=[];let d=0;for(let i=0;i<f.length;i+=2){if(i)d+=Math.hypot(f[i]-f[i-2],f[i+1]-f[i-1]);p.push([f[i],f[i+1],d])}return{p,d}}
const A=way(S.a),B=way(S.b),P=S.place.at
// Small lights that run along the big roads, so that the city breathes.
const cars=[];for(const l of S.roads.slice(0,3))for(const s of l){const f=[s[0],s[1]];for(let i=2;i<s.length;i+=2)f.push(f.at(-2)+s[i],f.at(-1)+s[i+1]);const w=way(f);if(w.d>220)for(let k=0;k<w.d;k+=520)cars.push({w,o:Math.random()*w.d,v:(26+Math.random()*30)*(Math.random()<.5?-1:1)})}
const at=(w,d)=>{const p=w.p;let a=0,b=p.length-1;while(a<b){const m=a+b>>1;p[m][2]<d?a=m+1:b=m}if(!a)return p[0];const u=p[a-1],v=p[a],t=(d-u[2])/(v[2]-u[2]||1);return[u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t]}
let W,H,D
const size=()=>{D=Math.min(devicePixelRatio||1,1.75);W=cv.clientWidth;H=cv.clientHeight;cv.width=W*D;cv.height=H*D}
// A camera that shows these points in the free part of the picture, above or beside the words.
const fit=(pts,pad)=>{const wide=W>900,box=wide?[W*.46,H*.13,W*.95,H*.87]:[W*.1,H*.13,W*.9,H*.56];const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);const x1=Math.min(...xs),x2=Math.max(...xs),y1=Math.min(...ys),y2=Math.max(...ys);const s=Math.min((box[2]-box[0])/(x2-x1+pad),(box[3]-box[1])/(y2-y1+pad));return{s,x:(x1+x2)/2-((box[0]+box[2])/2-W/2)/s,y:(y1+y2)/2-((box[1]+box[3])/2-H/2)/s}}
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,cl=t=>Math.max(0,Math.min(1,t)),span=(p,a,b)=>cl((p-a)/(b-a))
const cam=p=>{const a=[S.a[0],S.a[1]],b=[S.b[0],S.b[1]];const k=[[0,fit([a,P],900)],[.17,fit([a,b],620)],[.36,fit([a,b],620)],[.44,fit([S.mid],1300)],[.53,fit([S.mid],1300)],[.62,fit([a,b],560)],[.76,fit([a,b],560)],[.9,fit([P],760)],[1,fit([P],680)]];let i=1;while(i<k.length-1&&p>k[i][0])i++;const[p0,u]=k[i-1],[p1,v]=k[i],t=ease(span(p,p0,p1));const s=Math.exp(Math.log(u.s)*(1-t)+Math.log(v.s)*t);return{s,x:u.x+(v.x-u.x)*t,y:u.y+(v.y-u.y)*t}}
let shown=0,want=0,born=performance.now(),last=born,run=false
const dot=(x,y,r,c,glow)=>{if(glow){const q=g.createRadialGradient(x,y,0,x,y,glow);q.addColorStop(0,c+'99');q.addColorStop(1,c+'00');g.fillStyle=q;g.beginPath();g.arc(x,y,glow,0,7);g.fill()}g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,7);g.fill()}
const draw=now=>{
  const dt=Math.min(.05,(now-last)/1000);last=now
  shown+=(want-shown)*(still?1:1-Math.exp(-dt*7))
  const p=shown,intro=still?1:ease(cl((now-born)/2600)),c=cam(p);c.s*=1+.35*(1-intro)
  g.setTransform(1,0,0,1,0,0);g.fillStyle='#17153B';g.fillRect(0,0,cv.width,cv.height)
  g.setTransform(c.s*D,0,0,c.s*D,(W/2-c.x*c.s)*D,(H/2-c.y*c.s)*D)
  const k=1/c.s;g.lineJoin=g.lineCap='round'
  const look=[['#8E86F0',2.6,.95],['#7C74DE',2.2,.9],['#6A63C8',1.7,.85],['#524CA6',1.2,.8],['#3D3885',.9,.75]]
  for(let i=4;i>=0;i--){g.strokeStyle=look[i][0];g.globalAlpha=look[i][2]*intro;g.lineWidth=look[i][1]*k*Math.max(1,Math.min(1.7,c.s*3));g.stroke(paths[i])}
  g.globalAlpha=intro
  for(const u of cars){if(!still)u.o=(u.o+u.v*dt+u.w.d)%u.w.d;const q=at(u.w,u.o);g.fillStyle=u.v>0?'#FFE9B0':'#FF8E79';g.globalAlpha=.8*intro;g.beginPath();g.arc(q[0],q[1],1.5*k*Math.max(1,c.s*2.6),0,7);g.fill()}
  g.globalAlpha=1
  const go=ease(span(p,.56,.88)),people=span(p,.14,.2)
  const trail=(w,col)=>{const e=w.d*go;if(e<=0)return;for(const[lw,al]of[[15,.16],[8,.3],[4,1]]){g.beginPath();g.moveTo(w.p[0][0],w.p[0][1]);for(const q of w.p){if(q[2]>e)break;g.lineTo(q[0],q[1])}const t=at(w,e);g.lineTo(t[0],t[1]);g.strokeStyle=col;g.globalAlpha=al;g.lineWidth=lw*k;g.stroke()}g.globalAlpha=1}
  trail(B,'#E8452C');trail(A,'#FFC93C')
  if(p>.36&&p<.56){const t=span(p,.37,.43)*(1-span(p,.53,.56)),[x,y]=S.mid;g.globalAlpha=t;g.strokeStyle='#fff';g.lineWidth=2*k;g.setLineDash([9*k,8*k]);g.beginPath();g.moveTo(S.a[0],S.a[1]);g.lineTo(S.b[0],S.b[1]);g.stroke();g.setLineDash([]);g.lineWidth=3.5*k;g.beginPath();g.arc(x,y,17*k,0,7);g.moveTo(x-30*k,y);g.lineTo(x+30*k,y);g.moveTo(x,y-30*k);g.lineTo(x,y+30*k);g.stroke();g.globalAlpha=1}
  const end=span(p,.5,.58);if(end>0){const beat=still?0:Math.sin(now/420),r=(13+beat*1.5)*k,done=span(p,.86,.92);for(let i=0;i<3&&done>0&&!still;i++){const t=(now/2600+i/3)%1;g.strokeStyle='#4FD39B';g.globalAlpha=(1-t)*done;g.lineWidth=3*k;g.beginPath();g.arc(P[0],P[1],(20+t*150)*k,0,7);g.stroke()}g.globalAlpha=end;dot(P[0],P[1],r*1.45,'#FFFFFF');dot(P[0],P[1],r,'#1F9D6B',90*k);g.globalAlpha=1}
  if(people>0){g.globalAlpha=people;const h=(w,col,ink,n,dx)=>{let[x,y]=at(w,w.d*go);x+=dx*22*k*span(p,.84,.9);const r=17*k;dot(x,y,r*1.18,'#FFFFFF');dot(x,y,r,col,70*k);g.fillStyle=ink;g.font=`700 ${19*k}px Anek,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(n,x,y+1.5*k)};const ta=root.dataset.l==='ta';h(B,'#E8452C','#fff',ta?'க':'K',1);h(A,'#FFC93C','#17153B',ta?'மீ':'M',-1);g.globalAlpha=1}
  // The place where they meet opens up and becomes the next page.
  const iris=span(p,.945,1);if(iris>0){const x=(P[0]-c.x)*c.s+W/2,y=(P[1]-c.y)*c.s+H/2;g.setTransform(D,0,0,D,0,0);g.fillStyle='#FFC93C';g.beginPath();g.arc(x,y,Math.pow(iris,2.2)*Math.hypot(W,H)*1.05,0,7);g.fill()}
  if(run)requestAnimationFrame(draw)
}
const scroll=()=>{const r=film.getBoundingClientRect();want=cl(-r.top/(r.height-innerHeight));for(const l of lines)l.classList.toggle('now',want>=+l.dataset.from&&want<+l.dataset.to);hint.style.opacity=want>.02?0:1;credit.style.opacity=want>.95?0:'';film.classList.toggle('opens',want>.955);head.classList.toggle('solid',r.bottom<80);if(still)draw(performance.now())}
size();scroll();shown=want
addEventListener('scroll',scroll,{passive:true});addEventListener('resize',()=>{size();scroll();if(!run)draw(performance.now())})
const seen=new IntersectionObserver(e=>{const on=e[0].isIntersecting&&!still;if(on&&!run){run=true;last=performance.now();requestAnimationFrame(draw)}else if(!on)run=false});seen.observe(film)
draw(performance.now())
for(const[i,v]of[['ta',S.ta],['tb',S.tb],['ta2',S.ta],['tb2',S.tb]]){const e=document.getElementById(i);if(e)e.textContent=v}
}else if(head)head.classList.add('solid')

// Everything below the film also moves with the page.
if(film&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&window.IntersectionObserver){
  document.body.classList.add('live')
  const $=q=>document.querySelector(q),cl=t=>Math.max(0,Math.min(1,t)),says=$('.says'),how=$('.how'),trace=$('.trace'),steps=[...how.querySelectorAll('li')],marks=[...trace.children]
  // Too low a window has no room for a page that holds still.
  const roomy=matchMedia('(min-height: 560px)')
  const dots=document.createElement('div');dots.className='dots';dots.ariaHidden='true';dots.append(...steps.map(()=>document.createElement('i')));how.querySelector('ol').after(dots)
  const he=says.querySelector('.he'),kmin=document.getElementById('kmin')
  const move=()=>{
    const H=innerHeight,part=e=>{const r=e.getBoundingClientRect();return cl(-r.top/(r.height-H))}
    if(roomy.matches){
      const a=part(says),t=cl((a-.22)/.34),e=t<.5?2*t*t:1-(2-2*t)**2/2;he.style.setProperty('--p',26+68*e+'%');kmin.textContent=Math.round(5+13*e);says.classList.toggle('told',a>.5)
      const b=part(how)*3,n=Math.min(2,Math.floor(b)),u=b-n;steps.forEach((l,i)=>{l.classList.toggle('on',i===n);const w=i===n?u:i<n?1:0;l.style.setProperty('--r',(20-40*w).toFixed(2));l.style.setProperty('--y',(26-52*w).toFixed(1));dots.children[i].style.setProperty('--f',i<n?1:i===n?u.toFixed(3):0)})
    }
    const r=trace.getBoundingClientRect(),q=cl((H*.72-r.top)/(r.height+H*.12));trace.style.setProperty('--p',Math.min(1,q*1.12));trace.style.setProperty('--gone',cl((q-.9)/.1));marks.forEach((l,i)=>l.classList.toggle('lit',q*1.12>=(i-.05)/(marks.length-1)*.96))
  }
  const room=()=>{for(const s of[says,how])s.classList.toggle('ride',roomy.matches);if(!roomy.matches){he.style.setProperty('--p','94%');kmin.textContent=18}move()}
  roomy.addEventListener('change',room);addEventListener('resize',move);addEventListener('scroll',move,{passive:true});room()
  const eye=new IntersectionObserver(l=>{for(const x of l)if(x.isIntersecting){x.target.classList.add(x.target.classList.contains('meet')?'in-view':'seen');eye.unobserve(x.target)}},{threshold:.3})
  for(const e of document.querySelectorAll('.private h2,.get h2,.private .lead,.get .lead,.steps li,.meet'))eye.observe(e)
}
}
