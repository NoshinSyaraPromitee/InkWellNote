/* A live, procedural sea rendered with WebGL: sky with sun/moon and drifting clouds, choppy waves,
   Fresnel reflections, sun glitter and foam. No images - everything is computed in the shader. */
import { startLive, liveStill } from './live'
const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform float uNight; uniform float uWarm; uniform float uHorizon;
const float PI=3.14159265;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return -1.+2.*mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return v;}
float octave(vec2 uv,float choppy){uv+=noise(uv);vec2 w=1.-abs(sin(uv));vec2 s=abs(cos(uv));w=mix(w,s,w);return pow(1.-pow(w.x*w.y,.65),choppy);}
float sea(vec2 p,int iters){
  float freq=.16,amp=.6,choppy=4.,h=0.;float t=1.+uTime*.8;mat2 m=mat2(1.6,1.2,-1.2,1.6);
  for(int i=0;i<5;i++){if(i>=iters)break;
    float d=octave((p+t)*freq,choppy)+octave((p-t)*freq,choppy);h+=d*amp;
    p=m*p;freq*=1.9;amp*=.22;choppy=mix(choppy,1.,.2);}
  return h;}
vec3 sunDir(){return normalize(mix(vec3(.42,.09,1.),vec3(-.15,.035,1.),uWarm));}
vec3 sky(vec3 rd){
  float y=max(rd.y,0.);
  vec3 zen=mix(vec3(.16,.42,.74),vec3(.18,.24,.48),uWarm);
  vec3 hor=mix(vec3(.74,.86,.95),vec3(1.,.66,.45),uWarm);
  vec3 c=mix(hor,zen,pow(y,.55));
  vec3 s=sunDir();float sd=max(dot(rd,s),0.);
  c+=mix(vec3(1.,.9,.7),vec3(1.,.55,.25),uWarm)*(pow(sd,12.)*.35+pow(sd,180.)*.8);
  c+=vec3(1.,.97,.9)*smoothstep(.9994,.9998,sd);
  // clouds on a high plane
  if(rd.y>0.){vec2 cp=rd.xz/(rd.y+.06)*.9+vec2(uTime*.012,0.);
    float cl=smoothstep(.05,.6,fbm(cp*.55)+.25*fbm(cp*2.1));
    vec3 cc=mix(vec3(1.),mix(vec3(1.,.8,.62),vec3(.98,.62,.5),uWarm),uWarm*.8);
    cc=mix(cc,cc*.72,smoothstep(.2,.9,fbm(cp*.55+.3)));
    c=mix(c,cc,cl*smoothstep(0.,.18,rd.y)*.85);}
  // night: deep blue, stars and a moon
  vec3 n=mix(vec3(.05,.09,.18),vec3(.01,.02,.06),pow(y,.5));
  vec2 sp=rd.xz/(rd.y+.2)*90.;float st=step(.9965,hash(floor(sp)))*smoothstep(.02,.25,rd.y);
  n+=vec3(st)*(.6+.4*sin(uTime*2.+hash(floor(sp))*20.));
  vec3 md=normalize(vec3(.3,.22,1.));float mdt=max(dot(rd,md),0.);
  n+=vec3(.95,.93,.85)*smoothstep(.9992,.9996,mdt)+vec3(.35,.4,.55)*pow(mdt,60.)*.35;
  return mix(c,n,uNight);}
vec3 lightDir(){return mix(sunDir(),normalize(vec3(.3,.22,1.)),uNight);}
vec3 seaColor(vec3 p,vec3 n,vec3 eye,float dist){
  float fres=clamp(1.-dot(n,-eye),0.,1.);fres=pow(fres,3.)*.65;
  vec3 refl=sky(reflect(eye,n));
  vec3 base=mix(vec3(0.,.09,.18),vec3(0.,.012,.03),uNight);
  vec3 water=mix(vec3(.18,.42,.5),vec3(.04,.1,.16),uNight)*.6;
  vec3 refr=base+water*.12*pow(dot(n,lightDir())*.4+.6,80.);
  vec3 c=mix(refr,refl,fres);
  float atten=max(1.-dist*dist*.001,0.);
  c+=water*(p.y-.6)*.18*atten;
  vec3 L=lightDir();float spec=pow(max(dot(reflect(eye,n),L),0.),mix(120.,300.,uNight))*((120.+8.)/(PI*8.));
  c+=mix(vec3(1.,.95,.85),vec3(1.,.6,.3),uWarm)*spec*mix(1.,.5,uNight);
  float foam=smoothstep(1.05,1.45,p.y)*.35*atten;
  return mix(c,vec3(.9,.95,1.)*mix(1.,.3,uNight),foam);}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes;
  float asp=uRes.x/uRes.y;
  vec2 q=(uv-vec2(.5,uHorizon))*vec2(asp,1.)*1.6;
  vec3 ori=vec3(0.,3.2,uTime*2.2);
  vec3 dir=normalize(vec3(q.x,q.y-.02,1.6));
  vec3 col;
  if(dir.y>-.002){col=sky(dir);}
  else{
    float t=-(ori.y-.9)/dir.y; vec3 p=ori+dir*t;
    float dist=t;
    float e=max(.02,dist*.0025);
    int it=dist<40.?5:(dist<120.?4:3);
    float h=sea(p.xz,it);p.y=h;
    vec3 n=normalize(vec3(sea(p.xz-vec2(e,0.),it)-h,e,sea(p.xz-vec2(0.,e),it)-h));
    n=normalize(mix(n,vec3(0.,1.,0.),smoothstep(30.,260.,dist)));
    col=seaColor(p,n,dir,dist);
    col=mix(col,sky(normalize(vec3(dir.x,.0001,dir.z))),smoothstep(.0,1.,pow(clamp(dist/420.,0.,1.),.6)));}
  col=pow(col,vec3(.85));
  gl_FragColor=vec4(col,1.);}`

export const OCEAN = FRAG

export const startOcean = (canvas, opts) => startLive(canvas, FRAG, opts)
export const oceanStill = (w, h, opts) => liveStill('ocean', FRAG, w, h, opts)