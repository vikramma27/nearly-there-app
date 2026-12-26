{
const root=document.documentElement
document.getElementById('lang').onclick=()=>{const l=root.dataset.l==='ta'?'en':'ta';root.dataset.l=root.lang=l;try{localStorage.setItem('l',l)}catch(e){}}
const head=document.querySelector('header')
const rel=document.getElementById('release')
if(rel)fetch('assets/release.json').then(r=>r.ok?r.json():null).then(r=>{if(r)rel.textContent=`${r.version} · ${r.mb} MB · ${r.date}`}).catch(()=>{})
// How new the places and roads are. The app fetches the same file.
const fresh=document.getElementById('fresh')
if(fresh)fetch('live.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(j=>{if(!j)return
const say=()=>{const ta=document.documentElement.lang==='ta',d=new Date(j.at).toLocaleString(ta?'ta-IN':'en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}),n=(j.all||j.places).toLocaleString('en-IN')
fresh.textContent=ta?`இப்போது: ${n} இடங்கள், வரைபடம் ${d} நிலவரம்`:`Right now: ${n} places, map as of ${d}`;fresh.hidden=false}
say();new MutationObserver(say).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})}).catch(()=>{})

// Over the bright part, and where no city lies behind the page, the head needs a ground of its own.
const bright=document.querySelector('.says'),below=document.querySelector('.private'),how=document.querySelector('.how'),solid=()=>{const r=bright&&bright.getBoundingClientRect();head.classList.toggle('solid',!r||!document.documentElement.classList.contains('live')||r.top<50&&r.bottom>30||below.getBoundingClientRect().top<20||how&&!how.classList.contains('ride')&&how.getBoundingClientRect().top<20&&how.getBoundingClientRect().bottom>30)};solid();addEventListener('scroll',solid,{passive:true});new MutationObserver(solid).observe(document.documentElement,{attributes:true,attributeFilter:['class']})
// Words come in one after the other.
for(const e of document.querySelectorAll('.screen :is(h1,h2) [lang]')){e.ariaLabel=e.textContent;e.replaceChildren(...e.textContent.split(' ').flatMap((w,i)=>{const o=document.createElement('span'),n=document.createElement('span');o.className='w';n.textContent=w;n.style.setProperty('--i',i);o.append(n);return[o,' ']}))}
// The film can play by itself. Any touch of the page gives it back.
const play=document.querySelector('.play')
if(play){let on=0;const end=()=>{on=0;document.documentElement.classList.remove('playing')};for(const e of['wheel','touchstart','keydown','pointerdown'])addEventListener(e,end,{passive:true})
play.onclick=()=>{const a=document.querySelector('.says').offsetTop-innerHeight*.98,from=scrollY,id=on=performance.now(),long=46000;document.documentElement.classList.add('playing');document.documentElement.style.scrollBehavior='auto'
const go=t=>{if(on!==id)return document.documentElement.style.scrollBehavior='';const u=Math.min(1,(t-id)/long);scrollTo(0,from+(a-from)*(u<.03?u*u/.06:u-.015)/.985);u<1?requestAnimationFrame(go):end()};requestAnimationFrame(go)}}

// Everything below the film also moves with the page.
if(document.querySelector('.film')&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&window.IntersectionObserver){
  document.body.classList.add('moves')
  const $=q=>document.querySelector(q),cl=t=>Math.max(0,Math.min(1,t)),says=$('.says'),how=$('.how'),trace=$('.trace'),own=$('.private'),steps=[...how.querySelectorAll('li')],marks=[...trace.children]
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
    const r=trace.getBoundingClientRect(),q=document.documentElement.classList.contains('live')?cl(part(own)*1.12+.04):cl((H*.72-r.top)/(r.height+H*.12));trace.style.setProperty('--p',Math.min(1,q*1.12));trace.style.setProperty('--gone',cl((q-.9)/.1));marks.forEach((l,i)=>l.classList.toggle('lit',q*1.12>=(i-.05)/(marks.length-1)*.96))
  }
  const room=()=>{for(const s of[says,how])s.classList.toggle('ride',roomy.matches);if(!roomy.matches){he.style.setProperty('--p','94%');kmin.textContent=18}move()}
  roomy.addEventListener('change',room);// On a low screen the privacy part is taller than the window: it holds still only when its end is in view.
  const hold=()=>{const e=own.querySelector('.in');e.style.top=Math.min(0,innerHeight-e.offsetHeight)+'px'};hold();
  addEventListener('resize',()=>{hold();move()});addEventListener('scroll',move,{passive:true});new MutationObserver(()=>{hold();move()}).observe(document.documentElement,{attributes:true,attributeFilter:['class','lang']});room()
  const eye=new IntersectionObserver(l=>{for(const x of l)if(x.isIntersecting){x.target.classList.add(x.target.classList.contains('meet')?'in-view':'seen');eye.unobserve(x.target)}},{threshold:.3})
  for(const e of document.querySelectorAll('.private h2,.get h2,.private .lead,.get .lead,.steps li,.meet'))eye.observe(e)
}
}
