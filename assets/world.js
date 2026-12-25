{
// One long camera flight over the real Chennai at night. Roads, heights, buildings, coast and both routes are OpenStreetMap data, made by tools/site/world.py.
// Drawn with WebGL 2 and nothing else. Without it, or when someone asked for less motion, the page shows still pictures instead.
const root=document.documentElement,cv=document.getElementById('world'),film=document.querySelector('.film'),up=document.querySelector('.up')
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches||location.search==='?still'
const gl=!calm&&window.DecompressionStream&&cv.getContext('webgl2',{antialias:false,alpha:false,depth:false,powerPreference:'high-performance'})
const cl=(t,a=0,b=1)=>Math.max(a,Math.min(b,t)),span=(p,a,b)=>cl((p-a)/(b-a)),soft=t=>t*t*(3-2*t),ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,mix=(a,b,t)=>a+(b-a)*t,rad=Math.PI/180
const lin=h=>[1,3,5].map(i=>Math.pow(parseInt(h.slice(i,i+2),16)/255,2.2)),v3=h=>`vec3(${lin(h).map(v=>v.toFixed(5))})`
const TALL=1.5

// ---- Shaders
const HEAD=`#version 300 es
precision highp float;precision highp int;
uniform mat4 V;uniform vec3 E;uniform float T,fogD,dusk,power,R,ring,ringA,dim;uniform vec2 epi,goal;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*37.);}
const vec3 DUSK=${v3('#3A1F52')};const vec3 MOON=vec3(.8703,.4060,.2790);
vec3 sky(vec3 d){float h=max(d.z,0.);vec2 w=normalize(d.xy+1e-6);
  float west=max(dot(w,vec2(-.985,-.17)),0.);west=pow(west,2.2)*dusk;
  vec3 c=mix(${v3('#5146A6')}*.75,${v3('#262163')},1.-exp(-h*9.));c=mix(c,${v3('#0B0A22')},1.-exp(-h*3.2));
  vec3 s=mix(${v3('#FFB347')}*.85,${v3('#E8452C')}*.62,smoothstep(0.,.07,h));s=mix(s,${v3('#6A2A7C')}*.8,smoothstep(.05,.2,h));s=mix(s,${v3('#1B1850')},smoothstep(.16,.46,h));
  c=mix(c,s,west);float m=max(dot(d,MOON),0.);c+=${v3('#B9B4FF')}*(pow(m,60.)*.18+pow(m,700.)*.35)*(1.-dusk*.8);return c*(1.-.5*dim);}
float fog(vec3 p){return 1.-exp(-pow(distance(p,E)/fogD,1.6));}
vec3 haze(vec3 p){return sky(vec3(normalize(p.xy-E.xy+vec2(.01,.02)),0.))*(1.-.62*dusk)+DUSK*dusk;}
float lit(vec2 p){return smoothstep(0.,1500.,R-distance(p,epi));}
float front(vec2 p){float q=(R-distance(p,epi)-500.)/650.;return exp(-q*q);}
float wave(vec2 p){float q=(distance(p,goal)-ring)/(60.+ring*.09);return exp(-q*q)*ringA;}
`
const FULL=`#version 300 es
out vec2 n;void main(){n=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(n,0.,1.);}`
const GROUND=HEAD+`in vec2 n;out vec4 o;uniform sampler2D water,glow;uniform vec3 RT,UP,FW;uniform vec2 sh;uniform float F;
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 d=normalize(FW+RT*(n.x-sh.x)+UP*(n.y-sh.y));
  if(d.z>-.0006){vec3 c=sky(d);
    vec2 a=vec2(atan(d.y,d.x)*90.,asin(clamp(d.z,-1.,1.))*90.),i=floor(a),f=fract(a)-.5;float s=h2(i+7.);
    if(s>.86){vec2 q=f-(vec2(h2(i+3.),h2(i+11.))-.5)*.7;float tw=.6+.4*sin(T*(1.+3.*h2(i))+s*90.);c+=vec3(.75,.78,1.)*smoothstep(.09,.0,length(q))*tw*(s-.86)*9.*smoothstep(.03,.22,d.z)*(1.-dusk*.5);}
    float m=distance(d,MOON);c=mix(c,vec3(1.5,1.42,1.2)*(.82+.18*vn(d.yz*90.)),smoothstep(.0245,.0228,m)*(1.-dusk));o=vec4(c,1.);return;}
  float far=-E.z/d.z;vec3 p=E+d*far;vec2 uv=vec2(p.x+20000.,20000.-p.y)/40000.;
  vec3 air=sky(vec3(normalize(d.xy+1e-5),0.))*(1.-.62*dusk)+DUSK*dusk;if(far>fogD*5.){o=vec4(air,1.);return;}
  float px=max(far/F/sqrt(max(-d.z,.012)),.3);
  float k=clamp(texture(water,uv).r*2.-1.,-.985,.985),wd=k*160./(1.-abs(k)),wet=smoothstep(-px,px,wd)*step(-19900.,p.x);
  float on=lit(p.xy),in_=step(abs(p.x),19900.)*step(abs(p.y),19900.);
  float den=texture(glow,uv).r*in_;
  vec3 land=${v3('#100E2C')}+mix(${v3('#4A3FA0')},${v3('#FFB45E')},.35)*den*den*(.4+.5*dusk)*on*power;
  // Houses far away are single lights. The finer the picture, the more of them.
  float lod=log2(max(px*3.2/42.,1.)),l0=floor(lod);for(int i=0;i<2;i++){float s=42.*exp2(l0+float(i)),w=i==0?1.-fract(lod):fract(lod);vec2 g=p.xy/s,c=floor(g);float r=h2(c+float(i)*17.);
    vec2 q=fract(g)-.5-(vec2(h2(c+5.),h2(c+9.))-.5)*.5;land+=mix(${v3('#FFC56E')},${v3('#C9C4FF')},step(.8,h2(c+2.)))*smoothstep(.22,.02,length(q))*step(1.-den*.8,r)*w*2.1*smoothstep(.6,5.,px)*on*power*(1.+dusk)*(.75+.25*sin(T*2.*r+r*60.));}
  land+=(${v3('#8E86F0')}*front(p.xy)*.22*(.3+den))+${v3('#38E09A')}*wave(p.xy)*.35;
  vec3 c=land*(1.-.75*dim);
  if(wet>.001){float a=1./(1.+far*.00022);vec2 q=p.xy;vec2 g=vec2(vn(q*.011+vec2(T*.22,T*.05))-vn(q*.011+vec2(3.3,T*.2)),vn(q*.013+vec2(9.,-T*.2))-vn(q*.012+vec2(T*.17,5.)));
    g+=.6*vec2(vn(q*.05+T*.5)-.5,vn(q*.047-T*.45+4.)-.5)*a;vec3 N=normalize(vec3(g*(.05+.1*a),1.));vec3 r=reflect(d,N);r.z=abs(r.z)+.004;r=normalize(r);
    float F=.05+.95*pow(1.-max(-dot(d,N),0.),4.);vec3 s=sky(r)*(.35+F)+${v3('#0E1240')}*.55;
    // The moon lays a street of light on the water.
    vec2 mw=normalize(MOON.xy);float across=clamp(dot(d.xy,vec2(-mw.y,mw.x))/max(dot(d.xy,mw),.05),-9.,9.);vec2 qs=vec2(dot(q,vec2(-mw.y,mw.x))*.55,dot(q,mw));float sp=smoothstep(.66,.98,vn(qs*.045+vec2(T*.6,-T*.5))*.62+vn(qs*.13-T*.9)*.46);
    s+=vec3(1.,.93,.75)*sp*exp(-across*across*26.)*step(0.,dot(d.xy,mw))*1.6*(1.-dusk);
    s+=${v3('#FF8A4A')}*sp*exp(-pow(dot(normalize(d.xy+1e-5),vec2(-.17,.985)),2.)*9.)*step(d.x,0.)*dusk*.8;
    float w=sin(wd*.045-T*.9+vn(q*.004)*7.);s+=${v3('#A7A0FA')}*(smoothstep(.93,1.,w)*exp(-wd*.004)*.22+exp(-wd*.03)*.22)*on;
    c=mix(c,s*(1.-.6*dim),wet);}
  float f=1.-exp(-pow(far/fogD,1.6));o=vec4(mix(c,air,f),1.);}`
// Strips of road. Every piece is one instance: from, to, how far along, what kind.
const ROADV=HEAD+`layout(location=0) in vec2 q;layout(location=1) in vec3 a;layout(location=2) in vec3 b;layout(location=3) in vec2 i;
uniform float F,lift,wide,least,high;out float s,d,pw,w0;out vec3 P;flat out vec2 dir;flat out float kind,seed;
void main(){kind=mod(i.y,16.);seed=i.y;vec3 A=vec3(a.xy,a.z*${TALL.toFixed(1)}+lift),B=vec3(b.xy,b.z*${TALL.toFixed(1)}+lift);vec2 D=B.xy-A.xy;float L=max(length(D),.01);dir=D/L;
  vec3 m=mix(A,B,q.x);float z=max((V*vec4(m,1.)).w,1.);float ppm=F/z;w0=wide>0.?wide:kind<1.?9.5:kind<2.?9.:kind<3.?7.5:kind<4.?6.5:kind<5.?5.5:3.6;
  float w=max(w0,least/ppm);pw=w*ppm;float ex=(q.x*2.-1.)*min(w*.45,L*.5+2.);P=m+vec3(dir*ex+vec2(-dir.y,dir.x)*q.y*w,0.);s=q.y;d=i.x+q.x*L+ex;w0/=w;gl_Position=V*vec4(P,1.);}`
const ROADF=HEAD+`in float s,d,pw,w0;in vec3 P;flat in vec2 dir;flat in float kind,seed;out vec4 o;uniform float high;
void main(){float k=kind,near=smoothstep(2.2,8.,pw),on=lit(P.xy);
  vec3 tone=k<1.?${v3('#A79FFF')}:k<2.?${v3('#988FFB')}:k<3.?${v3('#7F77E6')}:k<4.?${v3('#655DCB')}:k<5.?${v3('#4F48A8')}:${v3('#3C3688')};
  float r=abs(s),aa=fwidth(s)*1.2,edge=1.-smoothstep(1.-aa,1.,r);
  vec3 far=tone*(k<3.?2.1:1.35)*mix(.62,1.,w0);
  float line=smoothstep(.80,.86,r)*(1.-smoothstep(.93,.98,r)),mid=(1.-smoothstep(.03,.06,r))*step(.5,fract(d/9.))*step(k,4.5);
  vec3 close=mix(${v3('#2A2668')},${v3('#393386')},high)+tone*line*1.15+${v3('#D9D5FF')}*mid*.4;
  // Pools of light under the lamps.
  float lamp=fract(d/34.)-.5;close+=${v3('#FFB45E')}*exp(-lamp*lamp*26.)*.12*step(k,4.5);
  vec3 c=mix(far,close,near);
  // Traffic keeps to the left. Lights are white towards the eye and red away from it.
  if(k<4.5){float one=step(16.,mod(seed,32.)),way=one>.5?1.:sign(s),L=k<1.5?95.:k<2.5?130.:k<3.5?210.:380.,v=(k<1.5?52.:k<2.5?42.:32.);
    float x=d*way-v*T+h1(seed)*900.,id=floor(x/L),j=h1(id+seed*.13+way*3.);float u=x-id*L-j*L*.6-L*.35;
    float fw=fwidth(d),len=max(mix(46.,11.,near),fw*5.);float streak=pow(smoothstep(-len,0.,u),1.6)*(1.-smoothstep(0.,max(1.6,fw),u))*step(j,.8);
    float lane=mix(1.,exp(-pow((r-.37)*17.,2.))+exp(-pow((r-.55)*17.,2.)),near),face=smoothstep(-.25,.25,dot(dir*way,normalize(E.xy-P.xy)));
    float keep=1.-smoothstep(.12,.42,fw/L);c+=mix(${v3('#FF3A22')}*1.7,${v3('#FFE9B8')}*2.3,face)*lane*(streak*keep*mix(1.,1.6,near)+(1.-keep)*.05);}
  c=(c*on+${v3('#B9B3FF')}*front(P.xy)*1.5+${v3('#38E09A')}*wave(P.xy)*2.6)*power*(1.-.86*dim);
  float f=fog(P),al=edge*max(smoothstep(0.,.25,on+front(P.xy)),0.);al*=k>4.5?mix(.55,.95,near):1.;al*=1.-smoothstep(17500.,19800.,max(abs(P.x),abs(P.y)));
  o=vec4(mix(c,haze(P),f)*al,al);}`
// The light that somebody leaves behind on the way.
const TRAILF=HEAD+`in float s,d,pw,w0;in vec3 P;flat in vec2 dir;flat in float kind,seed;out vec4 o;uniform vec3 ink;uniform vec2 part;uniform float al,dash,halo;
void main(){float r=abs(s),in_=smoothstep(part.x-1.,part.x+1.,d)*(1.-smoothstep(part.y-1.,part.y+1.,d));if(dash>0.)in_*=1.-smoothstep(.56,.6,fract(d/dash));
  if(halo>0.){float g=pow(max(1.-r,0.),2.2);o=vec4(ink*g*halo*in_*al*(1.-.6*fog(P)),0.);return;}
  float e=1.-smoothstep(1.-fwidth(s)*1.3,1.,r);float head=exp(-max(part.y-d,0.)/420.);vec3 c=ink*(1.25+head*1.6)+vec3(1.)*(1.-smoothstep(.0,.55,r))*(.16+head*.5);float a=e*in_*al;o=vec4(mix(c,haze(P),fog(P)*.55)*a,a);}`
const HOUSEV=HEAD+`layout(location=0) in vec3 c;layout(location=1) in vec2 at;layout(location=2) in vec4 z;layout(location=3) in float a;uniform float unit;out vec3 l,P;flat out vec3 S;flat out float id;
void main(){vec2 half_=z.xy*.5;float an=a*1.5707963,co=cos(an),si=sin(an);vec2 p=at*unit;id=h2(p);float rise=smoothstep(-300.,900.,R-distance(p,epi));S=vec3(half_,max(z.z,3.5)*1.7*(.85+.3*id)*rise);l=vec3(c.xy*half_,c.z*S.z);
  P=vec3(p+vec2(l.x*co-l.y*si,l.x*si+l.y*co),l.z);gl_Position=V*vec4(P,1.);}`
const HOUSEF=HEAD+`in vec3 l,P;flat in vec3 S;flat in float id;out vec4 o;uniform float goalA;
void main(){vec3 N=normalize(cross(dFdx(P),dFdy(P))+vec3(0.,0.,1e-9));float top=smoothstep(.5,.8,abs(N.z)),on=lit(P.xy);
  bool xw=S.x-abs(l.x)<S.y-abs(l.y);float u=xw?l.y+S.y:l.x+S.x;
  vec3 side=mix(${v3('#120F31')},${v3('#4B4099')},exp(-P.z/7.)*.85)+${v3('#FF9A4A')}*exp(-P.z/4.)*.05;side*=.8+.35*abs(N.x);
  vec2 g=vec2(u/3.3,P.z/5.2),ce=floor(g),f=fract(g);float fw=max(fwidth(g.x),fwidth(g.y)),h=h2(ce+vec2(id*91.,xw?17.:3.)+floor(P.xy/900.));
  float win=smoothstep(.16,.22,f.x)*(1.-smoothstep(.78,.84,f.x))*smoothstep(.25,.32,f.y)*(1.-smoothstep(.74,.8,f.y));float share=.1+.24*id;
  float w=mix(win*step(h,share),share*.32,smoothstep(.35,.9,fw));side+=mix(${v3('#FFC05A')},${v3('#FFE9C9')},step(.7,fract(h*37.)))*w*1.25;
  vec3 roof=mix(${v3('#1D1A48')},${v3('#2C2768')},id);float e=min(S.x-abs(l.x),S.y-abs(l.y)),ep=max(fwidth(e),.02);
  roof+=${v3('#8E86F0')}*(1.-smoothstep(0.,max(.35,ep*1.2),e))*.55*smoothstep(1.6,.25,ep);
  vec3 c=mix(side,roof,top);float up_=1.-smoothstep(0.,max(.5,fwidth(l.z)*1.2),S.z-l.z);c+=${v3('#8E86F0')}*up_*(1.-top)*.3;
  float near=smoothstep(300.,120.,distance(P.xy,goal))*goalA;c=mix(c,${v3('#1F9D6B')}*(.35+.9*w+.7*up_+(.25+.8*(1.-smoothstep(0.,max(.6,ep*1.5),e)))*top),near*.85);
  c=c*(.25+.75*on)*power*(1.-.8*dim)+${v3('#8E86F0')}*front(P.xy)*.35+${v3('#38E09A')}*wave(P.xy)*.55;o=vec4(mix(c,haze(P),fog(P)),1.);}`
const SOLIDV=HEAD+`layout(location=0) in vec4 a;out vec3 P;out float s;void main(){P=a.xyz;s=a.w;gl_Position=V*vec4(P,1.);}`
const SOLIDF=HEAD+`in vec3 P;in float s;out vec4 o;void main(){vec3 c=mix(${v3('#211D55')},${v3('#7A72DB')},s)*(.4+.6*lit(P.xy))*power*(1.-.8*dim);o=vec4(mix(c,haze(P),fog(P)),1.);}`
// Glow, columns of light, rings.
const SPARKV=HEAD+`uniform vec4 at;uniform vec3 RT,UP;uniform float mode;out vec2 q;void main(){q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec3 p=at.xyz;
  if(mode<.5)p+=(RT*q.x+UP*q.y)*at.w;else if(mode<1.5){vec3 r=normalize(vec3(RT.xy,0.));p+=r*q.x*at.w+vec3(0.,0.,(q.y*.5+.5)*at.w*42.);}else p+=vec3(q*at.w,0.);gl_Position=V*vec4(p,1.);}`
const SPARKF=HEAD+`in vec2 q;out vec4 o;uniform vec3 ink;uniform float al,mode;void main(){float r=length(q),g;if(mode<.5)g=pow(max(1.-r,0.),2.4);else if(mode<1.5){float y=q.y*.5+.5;g=(exp(-q.x*q.x*22.)+.35*exp(-q.x*q.x*5.))*pow(1.-y,1.7)*(1.-smoothstep(.8,1.,abs(q.x)));}
  else{g=exp(-pow((r-.93)*30.,2.))+.16*smoothstep(.3,.93,r)*step(r,.93);}o=vec4(ink*g*al,0.);}`
// Fireworks. Real ones fall, slow down and go out.
const FIREV=HEAD+`uniform float F,big;out vec3 c;void main(){float i=float(gl_VertexID),s=floor(i/150.),j=mod(i,150.),t=mod(T-s*.47,4.2)-.2,n=floor((T-s*.47)/4.2);float z=h1(s+n*9.)*2.-1.;
  vec3 o=vec3(goal,0.)+vec3((h1(s*3.+n)-.5)*620.,(h1(s*5.+n)-.5)*620.,300.+260.*h1(s*7.+n));float a=h1(j+s*31.)*6.2832,y=h1(j*1.7+s*11.)*2.-1.,r=sqrt(1.-y*y);vec3 v=vec3(r*cos(a),r*sin(a),y)*(120.+46.*h1(j*2.3));
  float e=max(t,0.);vec3 p=o+v*(1.-exp(-1.25*e))/1.25*2.1-vec3(0.,0.,5.5*e*e);float f=exp(-e*1.15)*step(0.,t);if(j<9.&&t<0.){p=o;}
  float k=mod(s,4.);c=(k<1.?${v3('#FFC93C')}:k<2.?${v3('#FF6A4D')}:k<3.?${v3('#4FE3A4')}:vec3(1.,.95,.85))*f*(5.+4.*h1(j+T*8.)*step(.8,e))*big;gl_Position=V*vec4(p,1.);gl_PointSize=clamp(F*6.5/gl_Position.w,2.,14.)*step(.002,f);}`
const FIREF=`#version 300 es
precision highp float;in vec3 c;out vec4 o;void main(){float r=length(gl_PointCoord-.5)*2.;o=vec4(c*smoothstep(1.,.1,r),0.);}`
const POST=`#version 300 es
precision highp float;in vec2 n;out vec4 o;uniform sampler2D a,b;uniform vec2 px;uniform float mode,T,black;
void main(){vec2 u=n*.5+.5;
  if(mode<.5){vec3 c=texture(a,u+px*vec2(-1,-1)).rgb+texture(a,u+px*vec2(1,-1)).rgb+texture(a,u+px*vec2(-1,1)).rgb+texture(a,u+px).rgb;c*=.25;float m=max(c.r,max(c.g,c.b));if(!(m>=0.&&m<900.)){c=vec3(0.);m=0.;}o=vec4(c*smoothstep(.25,1.1,m)*min(1.,3./max(m,.001)),1.);}
  else if(mode<1.5){vec3 c=texture(a,u).rgb*4.+texture(a,u+px*vec2(-1,-1)).rgb+texture(a,u+px*vec2(1,-1)).rgb+texture(a,u+px*vec2(-1,1)).rgb+texture(a,u+px).rgb;o=vec4(c/8.,1.);}
  else if(mode<2.5){vec3 c=(texture(a,u+px*vec2(-1,-1)).rgb+texture(a,u+px*vec2(1,-1)).rgb+texture(a,u+px*vec2(-1,1)).rgb+texture(a,u+px).rgb)*2.+texture(a,u+px*vec2(-2,0)).rgb+texture(a,u+px*vec2(2,0)).rgb+texture(a,u+px*vec2(0,-2)).rgb+texture(a,u+px*vec2(0,2)).rgb;o=vec4(c/12.*.72,1.);}
  else{vec3 c=texture(a,u).rgb;if(!(c.r+c.g+c.b<9000.))c=vec3(.02,.02,.06);c+=texture(b,u).rgb*.34;c=c*(1.+c*.12)/(1.+c*.62)*1.28;float v=dot(n,n);c*=1.-.2*smoothstep(.5,2.,v);c=pow(max(c,0.),vec3(1./2.2));
    float g=fract(sin(dot(gl_FragCoord.xy+fract(T)*61.,vec2(12.9898,78.233)))*43758.5453);c+=(g-.5)*.022;o=vec4(c*(1.-black),1.);}}`

const build=(v,f)=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);gl.attachShader(p,h);p.src=(p.src||[]).concat(h)}gl.linkProgram(p);return p}
const ready=p=>{if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(p.src.map(h=>gl.getShaderInfoLog(h)).join()+gl.getProgramInfoLog(p));p.u={};for(let i=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i--;){const n=gl.getActiveUniform(p,i).name;p.u[n]=gl.getUniformLocation(p,n)}return p}
const picture=async(src,unit)=>{const i=new Image;i.src=src;await i.decode();const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,gl.RED,gl.UNSIGNED_BYTE,i);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)}
const world=async()=>{const r=await fetch('assets/world.bin');if(!r.ok)throw Error(r.status);const b=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();const n=new DataView(b).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n)));
  const kinds={i2:Int16Array,u1:Uint8Array,u2:Uint16Array};h.get=k=>{const[t,o,l]=h.parts[k];return new kinds[t](b.slice(4+n+o,4+n+o+l*kinds[t].BYTES_PER_ELEMENT))}
  h.lines=k=>{const X=h.get(k+'X'),Y=h.get(k+'Y'),Z=h.get(k+'Z'),I=h.get(k+'I'),o=[];let x=0,y=0,j=0;for(let i=0;i<I.length;i+=2){const p=[];let d=0;for(let e=j+I[i+1];j<e;j++){x=(x+X[j])<<16>>16;y=(y+Y[j])<<16>>16;const q={x:x*h.unit,y:y*h.unit,z:Z[j]/8,d:0};if(p.length){const l=p.at(-1);q.d=d+=Math.hypot(q.x-l.x,q.y-l.y)}p.push(q)}o.push({kind:I[i],p,d})}return o};return h}

const flat=e=>{if(e)console.warn('still pictures:',e);root.classList.remove('live','on');root.classList.add('flat');cv.remove()}
const breath=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r)))
const start=async()=>{
// First the page itself with a still of the opening. The heavy work begins once that is on the screen, and the film fades in over it.
await breath();await breath()
const P={};for(const[k,v,f]of[['ground',FULL,GROUND],['road',ROADV,ROADF],['trail',ROADV,TRAILF],['house',HOUSEV,HOUSEF],['solid',SOLIDV,SOLIDF],['spark',SPARKV,SPARKF],['fire',FIREV,FIREF],['post',FULL,POST]])P[k]=build(v,f)
const[W]=await Promise.all([world(),picture('assets/water.webp',0),picture('assets/glow.webp',1),document.fonts.ready])
const par=gl.getExtension('KHR_parallel_shader_compile');if(par)for(const k in P)while(!gl.getProgramParameter(P[k],par.COMPLETION_STATUS_KHR))await new Promise(r=>setTimeout(r,25))
for(const k in P){ready(P[k]);await breath()}
const[A,B,RIDE,WRONG]=W.lines('ways'),G=W.place,END=RIDE.d
// ---- What stands still
const buf=(d,t=gl.ARRAY_BUFFER)=>{const b=gl.createBuffer();gl.bindBuffer(t,b);gl.bufferData(t,d,gl.STATIC_DRAW);return b}
const quad=buf(new Float32Array([0,-1,1,-1,0,1,1,1]))
const strip=segs=>{const f=new Float32Array(segs.length*8);segs.forEach(([a,b,d,k],i)=>f.set([a.x,a.y,a.z,b.x,b.y,b.z,d,k],i*8));const v=gl.createVertexArray();gl.bindVertexArray(v);gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);buf(f);for(const[l,n,o]of[[1,3,0],[2,3,12],[3,2,24]]){gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,32,o);gl.vertexAttribDivisor(l,1)}return{v,n:segs.length}}
const pairs=(l,kind=l.kind)=>l.p.slice(1).map((b,i)=>[l.p[i],b,l.p[i].d,kind])
const main=W.lines('main'),small=W.lines('small'),low=[],high=[];let seed=0
for(const l of main){seed+=32;for(const s of pairs(l,l.kind+seed%2048))(s[0].z>.2||s[1].z>.2?high:low).push(s)}
high.sort((a,b)=>a[0].z+a[1].z-b[0].z-b[1].z)
const roads=strip(low),lanes=strip(small.flatMap(l=>pairs(l))),decks=strip(high),trA=strip(pairs(A)),trB=strip(pairs(B)),trR=strip(pairs(RIDE)),trW=strip(pairs(WRONG)),trM=strip([[{...A.p[0],z:3},{...B.p[0],z:3},0,0]])
// Bridges have sides and pillars.
const half=[9.5,9,7.5,6.5,5.5,3.6],mesh=[];const face=(a,b,c,d,s,t)=>{for(const[q,h]of[[a,s],[b,s],[c,t],[a,s],[c,t],[d,t]])mesh.push(...q,h)}
for(const[a,b,d,k]of high){const w=half[Math.min(5,k%16)],l=Math.hypot(b.x-a.x,b.y-a.y)||1,u=(b.x-a.x)/l,v=(b.y-a.y)/l,za=a.z*TALL,zb=b.z*TALL;for(const s of[-1,1]){const x=-v*w*s,y=u*w*s;face([a.x+x,a.y+y,Math.max(0,za-1.7)],[b.x+x,b.y+y,Math.max(0,zb-1.7)],[b.x+x,b.y+y,zb+.9],[a.x+x,a.y+y,za+.9],.12,.8)}
  if(za>4&&Math.floor(d/38)!==Math.floor((d+l)/38))for(const s of[-.5,.5]){const x=a.x-v*w*s,y=a.y+u*w*s,r=1.1;for(let i=0;i<4;i++){const c=i*Math.PI/2+Math.atan2(v,u)+Math.PI/4,e=c+Math.PI/2,p=[x+Math.cos(c)*r*1.4,y+Math.sin(c)*r*1.4],q=[x+Math.cos(e)*r*1.4,y+Math.sin(e)*r*1.4];face([...p,0],[...q,0],[...q,za-1.6],[...p,za-1.6],i&1?.1:.22,i&1?.3:.42)}}}
const solid={v:gl.createVertexArray(),n:mesh.length/4};gl.bindVertexArray(solid.v);buf(new Float32Array(mesh));gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0)
const bx=W.get('bx'),by=W.get('by'),bw=W.get('bw'),bh=W.get('bh'),ba=W.get('ba'),bz=W.get('bz'),N=bx.length,hb=new ArrayBuffer(N*12),dv=new DataView(hb);for(let i=0;i<N;i++){dv.setInt16(i*12,bx[i],true);dv.setInt16(i*12+2,by[i],true);[bw[i],bh[i],bz[i],0,ba[i]].forEach((q,j)=>dv.setUint8(i*12+4+j,q))}
const houses=gl.createVertexArray();gl.bindVertexArray(houses);buf(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0,-1,-1,1,1,-1,1,1,1,1,-1,1,1]));gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);const hv=buf(new Uint8Array(hb));for(const l of[1,2,3]){gl.enableVertexAttribArray(l);gl.vertexAttribDivisor(l,1)}
buf(new Uint8Array([4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]),gl.ELEMENT_ARRAY_BUFFER);gl.bindVertexArray(null)
const none=gl.createVertexArray()

// ---- Pictures to draw into
const HDR=gl.getExtension('EXT_color_buffer_float'),kind=HDR?gl.R11F_G11F_B10F:gl.RGBA8;gl.getExtension('OES_texture_float_linear')
let w,h,wide,sharp=Math.min(devicePixelRatio||1,innerWidth<800?1.6:1.75),many=4,T={},levels=[]
const target=(x,y)=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,kind,x,y);for(const q of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,q,gl.LINEAR);for(const q of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,q,gl.CLAMP_TO_EDGE);const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return{t,f,x,y}}
const size=()=>{w=cv.clientWidth;h=cv.clientHeight;wide=w>900;const x=Math.max(2,Math.round(w*sharp)),y=Math.max(2,Math.round(h*sharp));if(cv.width===x&&cv.height===y&&T.n===many)return;cv.width=x;cv.height=y
  if(T.f){gl.deleteFramebuffer(T.f);gl.deleteRenderbuffer(T.c);gl.deleteRenderbuffer(T.z);for(const l of[T.one,...levels]){gl.deleteFramebuffer(l.f);gl.deleteTexture(l.t)}}
  const n=Math.min(many,...gl.getInternalformatParameter(gl.RENDERBUFFER,kind,gl.SAMPLES).slice(0,1));T={n:many,f:gl.createFramebuffer(),c:gl.createRenderbuffer(),z:gl.createRenderbuffer()};gl.bindFramebuffer(gl.FRAMEBUFFER,T.f)
  gl.bindRenderbuffer(gl.RENDERBUFFER,T.c);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,kind,x,y);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,T.c);gl.bindRenderbuffer(gl.RENDERBUFFER,T.z);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.DEPTH_COMPONENT24,x,y);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,T.z)
  T.one=target(x,y);levels=[];for(let i=1,a=x>>1,b=y>>1;i<7&&a>7&&b>7;i++,a>>=1,b>>=1)levels.push(target(a,b))}

// ---- Where the camera is. A shot is a point to look at, how far away, from where, how steep, and where in the picture the point lies.
const on=(l,d)=>{const p=l.p;let a=1,b=p.length-1;d=cl(d,0,l.d);while(a<b){const m=a+b>>1;p[m].d<d?a=m+1:b=m}const u=p[a-1],v=p[a],t=(d-u.d)/(v.d-u.d||1);return{x:mix(u.x,v.x,t),y:mix(u.y,v.y,t),z:mix(u.z,v.z,t)*TALL}}
const shot=(x,y,z,far,yaw,tilt,sx=0,sy=0,open=0)=>({x,y,z,far,yaw,tilt,sx,sy,open})
const turn=(a,b)=>((b-a+540)%360+360)%360-180
const blend=(a,b,t,arc=0)=>{if(t<=0)return a;if(t>=1)return b;const o={};for(const k of['x','y','z','tilt','sx','sy','open'])o[k]=mix(a[k],b[k],t);o.yaw=a.yaw+turn(a.yaw,b.yaw)*t;o.far=Math.exp(mix(Math.log(a.far),Math.log(b.far),t))+arc*Math.sin(Math.PI*t);o.tilt+=arc?14*Math.sin(Math.PI*t):0;return o}
const side=()=>wide?.36:0,above=()=>wide?.02:.3
// How far one has to go to have so many metres in the free part of the picture.
const room=m=>{const v=Math.tan(lens()*rad/2),a=w/h;return m/(2*v*Math.min(wide?a*.56:a*.86,wide?.86:.6))}
const lens=()=>wide?42:58
const behind=(l,d,far,tilt,back=160,fore=420)=>{const a=on(l,d-back),b=on(l,d+fore),m=on(l,d);return shot(m.x,m.y,m.z,far,Math.atan2(b.x-a.x,b.y-a.y)/rad,tilt,wide?.24:0,above()*.8)}
const a0=A.p[0],b0=B.p[0],M=[(a0.x+b0.x)/2,(a0.y+b0.y)/2]
const go=p=>soft(span(p,.555,.86))
const first=(p,t)=>{ // the film from dusk to the meeting
  const intro=1-Math.pow(1-cl(t/5200),3),open=shot(2100,1800,0,mix(17500,14600,intro)-p*30000,mix(259,250,intro)+Math.sin(t/19000)*1.6,mix(5.5,8.6,intro),0,wide?.06:.2)
  const meena=shot(a0.x,a0.y,40,mix(1500,1150,span(p,.12,.24)),mix(232,206,span(p,.1,.26)),24,side(),above())
  const kavin=shot(b0.x,b0.y,40,mix(1500,1150,span(p,.29,.4)),mix(28,56,span(p,.27,.42)),24,side(),above())
  const over=shot(M[0],M[1],0,room(19500),mix(-8,6,span(p,.42,.6)),58,side(),above())
  const gone=go(p),ra=behind(A,A.d*gone,430,17),rb=behind(B,B.d*gone,460,18)
  const both=shot(mix(M[0],G[0],.5),mix(M[1],G[1],.5),0,room(15000),14,50,side(),above())
  const here=shot(G[0],G[1],90,mix(wide?1250:1500,wide?1650:2000,span(p,.86,1)),mix(20,96,span(p,.8,1)),mix(30,19,span(p,.86,1)),wide?.3:0,wide?-.05:.22)
  const k=[[0,open],[.055,.13,meena,5200],[.235,.315,kavin,9000],[.385,.455,over],[.565,.625,ra],[.695,.735,rb],[.8,.88,here]];let c=open;for(let i=1;i<k.length;i++)c=blend(c,k[i][2],ease(span(p,k[i][0],k[i][1])),k[i][3]);return c}
const ride=(p,t)=>{ // up onto the flyover
  const m=70+(END-210)*soft(span(p,.05,.985))*.985,me=on(RIDE,m),a=on(RIDE,m-26),b=on(RIDE,m+80),drop=1-soft(span(p,0,.15)),out=Math.sin(Math.PI*span(p,.4,.74)),yaw=Math.atan2(b.x-a.x,b.y-a.y)/rad
  const c=shot(me.x,me.y,me.z+4,92+out*70+drop*1500,yaw+out*46-drop*60,15+drop*38+out*7,wide?.3:0,wide?-.12:.2);c.me={...me,h:Math.atan2(b.x-on(RIDE,m-4).x,b.y-on(RIDE,m-4).y),m,drop};return c}

const secs=['film','says','how','up','private','get'].reduce((o,k)=>(o[k]=document.querySelector('.'+k),o),{})
let spot={};const lay=()=>{size();for(const k in secs){const r=secs[k].getBoundingClientRect(),y=r.top+scrollY;spot[k]={y,h:r.height}}spot.end=document.body.scrollHeight}
const inside=(k,y)=>cl((y-spot[k].y)/Math.max(1,spot[k].h-innerHeight)),enter=(k,y)=>cl((y-spot[k].y+innerHeight)/innerHeight)

// ---- One picture
const now={},send=(p,c)=>{gl.useProgram(p);const u=p.u;gl.uniformMatrix4fv(u.V,false,c.V);gl.uniform3fv(u.E,c.E);for(const k of['T','fogD','dusk','power','R','ring','ringA','dim'])if(u[k])gl.uniform1f(u[k],c[k]);if(u.epi)gl.uniform2f(u.epi,9000,4000);if(u.goal)gl.uniform2fv(u.goal,G);if(u.F)gl.uniform1f(u.F,c.F);if(u.RT)gl.uniform3fv(u.RT,c.RT);if(u.UP)gl.uniform3fv(u.UP,c.UP);return u}
const eye=(s,c)=>{const y=s.yaw*rad,t=cl(s.tilt,1,89)*rad,f=[Math.sin(y)*Math.cos(t),Math.cos(y)*Math.cos(t),-Math.sin(t)],r=[Math.cos(y),-Math.sin(y),0],u=[r[1]*f[2]-r[2]*f[1],r[2]*f[0]-r[0]*f[2],r[0]*f[1]-r[1]*f[0]]
  const E=[s.x-f[0]*s.far,s.y-f[1]*s.far,Math.max(6,s.z-f[2]*s.far)],v=Math.tan(lens()*rad/2),a=w/h,n=Math.max(1.5,E[2]*.04),F=120000,z=(F+n)/(F-n),e=-2*F*n/(F-n),X=1/(v*a),Y=1/v
  const d=q=>-(q[0]*E[0]+q[1]*E[1]+q[2]*E[2]),V=new Float32Array(16),R=[...r,d(r)],U=[...u,d(u)],D=[...f,d(f)];for(let i=0;i<4;i++){V[i*4]=R[i]*X+D[i]*s.sx;V[i*4+1]=U[i]*Y+D[i]*s.sy;V[i*4+2]=D[i]*z+(i===3?e:0);V[i*4+3]=D[i]}
  Object.assign(c,{V,E,f,r,u,F:cv.height/2/v,RT:r,UP:u,FW:f,X,Y});return c}
const show=(c,x,y,z)=>{const V=c.V,q=i=>V[i]*x+V[i+4]*y+V[i+8]*z+V[i+12],k=q(3);return k<=1?null:[(q(0)/k*.5+.5)*w,(.5-q(1)/k*.5)*h,k]}
const over=()=>{gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)},add=()=>{gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE)}
const run=(s)=>{gl.bindVertexArray(s.v);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,s.n)}
const INK={a:lin('#FFC93C'),b:lin('#F0492F'),g:lin('#38E09A'),w:[1,1,1],s:lin('#BFD6FF')}
const paint=c=>{
  gl.bindFramebuffer(gl.FRAMEBUFFER,T.f);gl.viewport(0,0,cv.width,cv.height);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT)
  let u=send(P.ground,c);gl.uniform1i(u.water,0);gl.uniform1i(u.glow,1);gl.uniform3f(u.RT,...c.r.map(v=>v/c.X));gl.uniform3f(u.UP,...c.u.map(v=>v/c.Y));gl.uniform3fv(u.FW,c.f);gl.uniform2f(u.sh,c.sx,c.sy);gl.bindVertexArray(none);gl.drawArrays(gl.TRIANGLES,0,3)
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)
  // Buildings, block by block, only those that can be seen.
  const near=Math.min(c.fogD*1.5,Math.max(3200,c.E[2]*2.6));if(c.E[2]<4200){u=send(P.house,c);gl.uniform1f(u.unit,W.unit);gl.uniform1f(u.goalA,c.goalA);gl.bindVertexArray(houses);gl.bindBuffer(gl.ARRAY_BUFFER,hv);const l=W.blocks,s=W.block;let a=-1;const flush=e=>{if(a<0)return;gl.vertexAttribPointer(1,2,gl.SHORT,false,12,a*12);gl.vertexAttribPointer(2,4,gl.UNSIGNED_BYTE,false,12,a*12+4);gl.vertexAttribPointer(3,1,gl.UNSIGNED_BYTE,true,12,a*12+8);gl.drawElementsInstanced(gl.TRIANGLES,30,gl.UNSIGNED_BYTE,0,e-a);a=-1}
    for(let i=0;i<l.length;i++){const x=(l[i][0]+.5)*s-c.E[0],y=(l[i][1]+.5)*s-c.E[1],d=Math.hypot(x,y),q=x*c.f[0]+y*c.f[1]-c.E[2]*c.f[2],r=Math.abs(x*c.r[0]+y*c.r[1]-0),can=d<near&&q>-s&&r<q*(1/c.X)*(1+Math.abs(c.sx))+s*1.2;if(can){if(a<0)a=l[i][2]}else flush(l[i][2])}flush(N)}
  u=send(P.solid,c);gl.bindVertexArray(solid.v);if(c.E[2]<5000)gl.drawArrays(gl.TRIANGLES,0,solid.n)
  over();gl.depthMask(false);u=send(P.road,c);gl.uniform1f(u.wide,0);gl.uniform1f(u.lift,.25);gl.uniform1f(u.high,0)
  if(c.E[2]<3000){gl.uniform1f(u.least,.45*sharp);run(lanes)}
  gl.uniform1f(u.least,.72*sharp);run(roads);gl.depthMask(true);gl.uniform1f(u.high,1);gl.uniform1f(u.lift,.1);run(decks);gl.depthMask(false)
  // Trails: once faintly through everything, then properly.
  u=send(P.trail,c);const trail=(s,ink,from,to,width,least,al,dash=0)=>{if(to-from<1||al<=0)return;gl.uniform3fv(u.ink,ink);gl.uniform2f(u.part,from,to);gl.uniform1f(u.dash,dash)
    gl.disable(gl.DEPTH_TEST);gl.blendEquation(gl.MAX);gl.uniform1f(u.lift,1);gl.uniform1f(u.halo,.34);gl.uniform1f(u.al,al);gl.uniform1f(u.wide,width*5);gl.uniform1f(u.least,least*6*sharp);run(s);gl.blendEquation(gl.FUNC_ADD);gl.uniform1f(u.halo,0);gl.uniform1f(u.wide,width);gl.uniform1f(u.least,least*sharp);gl.uniform1f(u.al,al*.3);run(s);gl.enable(gl.DEPTH_TEST);gl.uniform1f(u.lift,1.1);gl.uniform1f(u.al,al);run(s)}
  for(const t of c.trails)trail(...t)
  arrow(c)
  gl.disable(gl.DEPTH_TEST);add();u=send(P.spark,c);gl.bindVertexArray(none);for(const[mode,x,y,z,r,ink,al]of c.sparks){if(al<=0)continue;gl.uniform1f(u.mode,mode);gl.uniform4f(u.at,x,y,z,r);gl.uniform3fv(u.ink,ink);gl.uniform1f(u.al,al);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
  if(c.fire>0){u=send(P.fire,c);gl.uniform1f(u.big,c.fire);gl.drawArrays(gl.POINTS,0,1350)}
  gl.disable(gl.BLEND)
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,T.f);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,T.one.f);gl.blitFramebuffer(0,0,cv.width,cv.height,0,0,cv.width,cv.height,gl.COLOR_BUFFER_BIT,gl.NEAREST);gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0,gl.DEPTH_ATTACHMENT])
  // Bright things shine: smaller and smaller pictures, added up again.
  gl.useProgram(P.post);u=P.post.u;gl.bindVertexArray(none);gl.uniform1i(u.a,3);gl.uniform1i(u.b,4);gl.uniform1f(u.T,c.T);const pass=(from,to,mode,k=1)=>{gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,from.t);gl.bindFramebuffer(gl.FRAMEBUFFER,to?to.f:null);gl.viewport(0,0,to?to.x:cv.width,to?to.y:cv.height);gl.uniform1f(u.mode,mode);gl.uniform2f(u.px,k/from.x,k/from.y);gl.drawArrays(gl.TRIANGLES,0,3)}
  gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,null);let last=T.one;levels.forEach((l,i)=>{pass(last,l,i?1:0);last=l});add();for(let i=levels.length-1;i>0;i--)pass(levels[i],levels[i-1],2);gl.disable(gl.BLEND)
  gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,levels[0].t);gl.uniform1f(u.black,c.black);pass(T.one,null,3)}

// ---- What happens when
const $=q=>document.querySelector(q),pins={m:$('.pin3.m'),k:$('.pin3.k'),g:$('.pin3.g')},lines=[...film.querySelectorAll('.line')],turns=[...up.querySelectorAll('.line')],sign=$('.sign'),wrist=$('.wrist'),dist=$('#far'),ta=$('#left-a'),tb=$('#left-b'),race=$('.count'),iris=$('.iris')
// A pin never stands on the words: it fades while they are there, and its light still shows the place.
let text=[];const clear=new Map,put=(e,c,x,y,z,al,dx=0)=>{const s=al>.01&&show(c,x,y,z);if(s&&c.busy)al*=1-span(s[2],2200,3600)*c.busy;if(s){const d=text.reduce((d,e)=>{const b=e.getBoundingClientRect();return b.width?Math.min(d,Math.max(b.left-s[0]-dx,s[0]+dx-b.right,b.top-s[1],s[1]-b.bottom)):d},99),k=clear.get(e)??1,n=k+(span(d,14,46)-k)*.14;clear.set(e,n);al*=n}if(!s||s[0]<-60||s[0]>w+60||s[1]<-60||s[1]>h+80){e.style.opacity=0;return}e.style.opacity=al;e.style.transform=`translate(${(s[0]+dx).toFixed(1)}px,${s[1].toFixed(1)}px)`}
let told='';const words=(l,p)=>{let n=null;for(const e of l)if(e.classList.toggle('now',p>=+e.dataset.from&&p<+e.dataset.to))n=e;if(text.of!==n){text=n?[...n.querySelectorAll('h1>[lang],h2>[lang],p>[lang]')]:[];text.of=n}}
const scene=(y,t)=>{ // t: milliseconds since the start
  const c=now;c.T=t/1000%3600;c.trails=[];c.sparks=[];c.fire=0;c.ring=0;c.ringA=0;c.goalA=0;c.dim=0;c.power=1;c.black=0;let s
  const f=inside('film',y),pin={m:0,k:0,g:0};let ga=1,gb=1
  c.R=-1200+62000*Math.pow(cl((t-350)/9000),1.7)
  const inFilm=y<spot.film.y+spot.film.h-innerHeight*.02
  if(inFilm){
    s=first(f,t);c.dusk=1-soft(span(f,.03,.3))
    const g=go(f);ga=gb=g;const am=soft(span(f,.095,.14)),ak=soft(span(f,.27,.32)),h1=on(A,A.d*g),h2=on(B,B.d*g),stay=1-span(f,.965,.985)
    c.sparks.push([1,h1.x,h1.y,h1.z,mix(16,Math.max(9,s.far*.011),1),INK.a,am*.75*stay*(1-.7*span(f,.6,.63)*(1-span(f,.8,.84)))],[1,h2.x,h2.y,h2.z,Math.max(9,s.far*.011),INK.b,ak*.85*stay*(1-.7*span(f,.6,.63)*(1-span(f,.8,.84)))])
    c.sparks.push([0,h1.x,h1.y,h1.z+6,Math.max(60,s.far*.075),INK.a,am*.8],[0,h2.x,h2.y,h2.z+6,Math.max(60,s.far*.075),INK.b,ak*.9])
    const mid=span(f,.42,.47)*(1-span(f,.545,.575));if(mid>0){const r=room(1500)*.12,b=1+.05*Math.sin(t/380);c.sparks.push([2,M[0],M[1],2,900*b,INK.w,mid*.9],[2,M[0],M[1],2,380*b,INK.w,mid*.7],[1,M[0],M[1],0,90,INK.w,mid*.35]);c.trails.push([trM,INK.w,0,1e6,10,1.1,mid*.85,520])}
    c.trails.push([trA,INK.a,0,A.d*g,7,2.1,am],[trB,INK.b,0,B.d*g,7,2.1,ak])
    const met=span(f,.86,.875);c.goalA=soft(span(f,.52,.6));pin.g=c.goalA*(1-span(f,.86,.9)*.0)*stay;c.sparks.push([1,G[0],G[1],0,Math.max(10,s.far*.012),INK.g,c.goalA*.7])
    if(met>0){const q=(t/3400)%1;c.ring=q*9000;c.ringA=met*(1-q)*.95;c.fire=met*(1-span(f,.955,.985))}
    pin.m=am*stay;pin.k=ak*stay;words(lines,f);race.classList.toggle('now',f>.6&&f<.855);const la=Math.max(0,Math.ceil(27*(1-g)-.02)),lb=Math.max(0,Math.ceil(31*(1-g)-.02));if(ta.textContent!=la)ta.textContent=la;if(tb.textContent!=lb)tb.textContent=lb
    // The place where they meet opens up and becomes the next page.
    const ir=span(f,.972,1);iris.style.opacity=ir>0?1:0;if(ir>0){const q=show(c.V?c:eye(s,c),G[0],G[1],0)||[w/2,h/2];iris.style.transform=`translate(${q[0]}px,${q[1]}px) scale(${Math.pow(ir,2.1)*Math.hypot(w,h)/90})`}
    c.busy=span(f,.585,.6)*(1-span(f,.855,.87));const by=25*soft(span(f,.83,.875));put(pins.m,eye(s,c),h1.x,h1.y,h1.z+4,pin.m,-by);put(pins.k,c,h2.x,h2.y,h2.z+4,pin.k,by);put(pins.g,c,G[0],G[1],0,pin.g*(1-span(f,.845,.87)))
  }else{
    for(const k in pins)pins[k].style.opacity=0;iris.style.opacity=0;race.classList.remove('now');c.dusk=0
    const e=enter('up',y),u=inside('up',y),pr=enter('private',y),q=inside('private',y),gt=enter('get',y)
    const slow=t/1000*1.1,how=shot(G[0],G[1],0,room(6200),200+slow+inside('how',y)*70,34,wide?-.1:0,.05),r=ride(u,t)
    s=blend(how,r,ease(span(e,.15,1)));s.me=r.me
    const all=shot(mix(M[0],G[0],.5),mix(M[1],G[1],.5),0,room(17000),-14+slow*.6,54,wide?-.34:0,wide?0:.2);s=blend(s,all,ease(cl(pr)));if(pr<1)s.me=r.me
    const last=shot(15200,3600,0,12200,64+Math.sin(t/23000)*2,mix(6.4,5.,span(y,spot.get.y,spot.end-innerHeight)),0,wide?-.2:-.04);s=blend(s,last,ease(cl(gt*1.05)))
    eye(s,c)
    if(y<spot.up.y){c.trails.push([trA,INK.a,0,A.d,7,2,1],[trB,INK.b,0,B.d,7,2,1]);c.goalA=1;const k=(t/5200)%1;c.ring=k*7000;c.ringA=(1-k)*.5;c.dim=.25*(1-e)}
    if(e>.05&&pr<.98){const m=r.me,al=soft(span(e,.55,1))*(1-pr);c.trails.push([trR,INK.a,m.m,END,3.3,1.6,al*(.86+.14*Math.sin(t/280))]);const nr=(1-span(m.m,W.fork+140,W.fork+300))*al;if(nr>0)c.trails.push([trW,INK.s,6,410,2.6,1.2,nr*.9,17]);c.arrow=[m,al]
      const gap=W.fork-m.m,d=gap>18?`${Math.max(10,gap>=250?Math.round(gap/50)*50:Math.round(gap/10)*10)} m`:'';if(d!==told)dist.textContent=told=d;sign.classList.toggle('on',u>.13&&m.m<W.fork+60);sign.classList.toggle('now',gap<=40);wrist.classList.toggle('on',u>.7);words(turns,u)}else c.arrow=null
    if(pr>0&&gt<1){ // Nobody keeps the way: it goes out behind the two.
      const k=soft(span(q,.12,.92)),al=soft(pr)*(1-gt);c.trails.push([trA,INK.a,A.d*k,A.d,7,2.2,al],[trB,INK.b,B.d*k,B.d,7,2.2,al]);const x=on(A,A.d*k),z=on(B,B.d*k),o=al*(1-span(k,.96,1));c.sparks.push([0,x.x,x.y,x.z+5,s.far*.06,INK.a,o],[0,z.x,z.y,z.z+5,s.far*.06,INK.b,o]);c.dim=mix(0,.6,k*(1-gt))}
  }
  if(inFilm){c.arrow=null}
  c.sx=s.sx;c.sy=s.sy;s.yaw+=ox*5;s.tilt+=oy*2.5;eye(s,c);c.fogD=cl(c.E[2]*11,9000,90000);if(!inFilm&&s.me)c.fogD=mix(3600,c.fogD,span(c.E[2],150,900))
  return c}
// The rider, a flat arrow in the colours of the app.
const arrowBuf=gl.createBuffer(),arrowV=gl.createVertexArray();gl.bindVertexArray(arrowV);gl.bindBuffer(gl.ARRAY_BUFFER,arrowBuf);gl.bufferData(gl.ARRAY_BUFFER,24*28,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12);gl.bindVertexArray(null)
P.arrow=ready(build(`#version 300 es
layout(location=0) in vec3 a;layout(location=1) in vec4 c;uniform mat4 V;out vec4 k;void main(){k=c;gl_Position=V*vec4(a,1.);}`,`#version 300 es
precision highp float;in vec4 k;out vec4 o;void main(){o=vec4(k.rgb*k.a,k.a);}`))
const arrow=(c)=>{if(!c.arrow||c.arrow[1]<=0)return;const[m,al]=c.arrow,k=1+m.drop*6,S=Math.sin(m.h),C=Math.cos(m.h),f=[];for(const[z,e,ink]of[[1.6,1.34,[1.1,1.1,1.1]],[2,1,INK.b.map(v=>v*1.5)]]){const q=[[0,9.5],[6.2,-6.5],[0,-3.2],[-6.2,-6.5]].map(([r,g])=>[m.x+(C*r+S*g)*k*e,m.y+(-S*r+C*g)*k*e,m.z+z]);for(const i of[0,1,2,0,2,3])f.push(...q[i],...ink,al)}
  gl.bindBuffer(gl.ARRAY_BUFFER,arrowBuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(f));over();gl.useProgram(P.arrow);gl.uniformMatrix4fv(P.arrow.u.V,false,c.V);gl.bindVertexArray(arrowV);gl.drawArrays(gl.TRIANGLES,0,12)}

// ---- The film runs
let y=scrollY,want=y,born=performance.now(),last=born,alive=false,cut=0,mx=0,my=0,ox=0,oy=0,hold=null
const frame=t=>{if(alive)requestAnimationFrame(frame);const raw=t-last,dt=Math.min(.06,raw/1000);last=t
  if(hold===null){want=scrollY
    // A jump to another part of the page is a cut in the film, not a flight at the speed of sound.
    if(cut===0&&Math.abs(want-y)>innerHeight*2.6)cut=.001;if(cut>0){cut+=dt*4.2;if(cut>=1&&Math.abs(want-y)>1)y=want;if(cut>=2)cut=0}else y+=(want-y)*(1-Math.exp(-dt*6.5))}else y=want=hold
  ox+=(mx-ox)*dt*2.5;oy+=(my-oy)*dt*2.5
  const hidden=y>spot.says.y+4&&y<spot.how.y-innerHeight-4;if(hidden)return
  const c=scene(y,t-born);c.black=cut>0?1-Math.abs(1-cut):0;
  paint(c)
  // A weak phone gets a softer picture instead of a jerky one. If that does not help, something else is slow, and the picture stays sharp.
  if(raw<250){sum+=raw;if(++count>=40){const m=sum/count;sum=count=0
    if(before){if(m>before.m*.88){sharp=before.sharp;many=before.many;rest=t+12000;size()}before=null}
    else if(m>23&&t>rest&&t-born>2500){before={m,sharp,many};if(!softer())before=null}}}}
let sum=0,count=0,before=null,rest=0
const softer=()=>{if(sharp>1.05)sharp=Math.max(1,sharp*.8);else if(many>2)many=2;else if(sharp>.62)sharp*=.82;else return false;size();return true}
// Before the film shows: how long does this device need for one picture?
const measure=async()=>{const px=new Uint8Array(4),done=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px),one=i=>{const c=scene(i&1?spot.film.y:spot.film.y+(spot.film.h-innerHeight)*.66,30000+i*16);c.black=1;paint(c);done()}
  for(let n=0;n<7;n++){one(0);one(1);let least=99;for(let i=0;i<5;i++){const a=performance.now();one(1);least=Math.min(least,performance.now()-a)}if(least<15.5||sharp<.85||!softer())break;await breath()}}
const wake=()=>{const v=!document.hidden;if(v&&!alive){alive=true;last=performance.now();requestAnimationFrame(frame)}else if(!v)alive=false}
document.addEventListener('visibilitychange',wake);cv.addEventListener('webglcontextlost',e=>{e.preventDefault();alive=false;flat('context lost')})
$('.play').hidden=false;lay();addEventListener('resize',lay);new ResizeObserver(lay).observe(document.body)
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){mx=e.clientX/w-.5;my=e.clientY/h-.5}},{passive:true})
await measure();y=want=scrollY;born=performance.now();wake();await breath();root.classList.add('on');window.WORLD={at:v=>{hold=v},spot,free:()=>{hold=null},get sharp(){return[sharp,many]},set sharp(v){[sharp,many]=v;size()},once:(yy,t)=>{hold=yy;born=performance.now()-t;frame(performance.now())}}
}
if(!gl)flat();else start().catch(flat)
}
