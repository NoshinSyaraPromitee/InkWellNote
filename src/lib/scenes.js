/* Live, procedural theme backgrounds (WebGL fragment shaders). No images or downloads:
   every frame is computed on the GPU. uNight = dark mode, uWarm = golden-hour variant (thumbnails),
   uPtr = pointer/stylus position for a little parallax. */
import { startLive, liveStill } from './live'
import { OCEAN } from './ocean'

const COMMON = `
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform float uNight; uniform float uWarm; uniform float uHorizon; uniform vec2 uPtr;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return v;}
float fbm3(vec2 p){float v=0.,a=.5;for(int i=0;i<3;i++){v+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return v/.875;}
vec3 vignette(vec3 c){vec2 uv=gl_FragCoord.xy/uRes;return c*(.78+.22*smoothstep(1.25,.25,length(uv-.5)*1.45));}
`

/* ---------------- Cottage Forest: a wildflower meadow ---------------- */
const MEADOW = COMMON + `
vec3 daySky(vec2 p,float asp,vec2 sun){
  vec3 top=mix(vec3(.30,.54,.84),vec3(.42,.46,.7),uWarm), hor=mix(vec3(.84,.9,.9),vec3(1.,.74,.5),uWarm);
  vec3 c=mix(hor,top,smoothstep(.42,1.,p.y));
  float d=length(p-sun);
  vec2 cp=vec2(p.x*1.1+uTime*.01,p.y*2.6);
  float cl=smoothstep(.48,.82,fbm(cp*vec2(1.4,2.2)+vec2(0.,uTime*.003)))*smoothstep(.5,.72,p.y);
  vec3 cc=mix(vec3(.78,.8,.86),vec3(1.,.99,.97),smoothstep(.4,.85,fbm(cp*3.+1.7)));
  cc=mix(cc,vec3(1.,.8,.65),uWarm*.6);
  c=mix(c,cc,cl*.92);
  vec3 sc=mix(vec3(1.,.93,.75),vec3(1.,.6,.3),uWarm);
  c+=sc*(exp(-d*5.)*.5+exp(-d*26.)*.6*(1.-cl*.5));
  c=mix(c,vec3(1.7,1.65,1.55),smoothstep(.034,.028,d)*(1.-cl*.75));
  return c;}
vec3 nightSky(vec2 p,float asp){
  vec3 c=mix(vec3(.07,.11,.2),vec3(.012,.02,.06),smoothstep(.4,1.,p.y));
  vec2 g=p*180.;vec2 id=floor(g);float s=hash(id);
  c+=step(.992,s)*smoothstep(.45,.05,length(fract(g)-.5))*smoothstep(.48,.75,p.y)*(.6+.4*sin(uTime*2.+s*90.))*1.4;
  vec2 mp=vec2(asp*.22,.83);float d=length(p-mp);
  c+=vec3(.95,.93,.82)*smoothstep(.03,.026,d)+vec3(.35,.42,.6)*exp(-d*8.)*.35;
  return c;}
void main(){
  vec2 R=uRes;float asp=R.x/R.y;vec2 p=gl_FragCoord.xy/R.y;float aa=1.5/R.y;
  vec2 pp=p+vec2(uPtr.x*.01,0.);
  vec2 sun=vec2(asp*.78,mix(.86,.6,uWarm));
  vec3 col=mix(daySky(pp,asp,sun),nightSky(pp,asp),uNight);
  vec3 haze=mix(mix(vec3(.8,.86,.86),vec3(.95,.75,.6),uWarm),vec3(.09,.13,.2),uNight);
  // distant hills and the tree line
  float h1=.47+.08*fbm3(vec2(pp.x*1.3+2.,1.));
  vec3 hc=mix(vec3(.45,.58,.53),vec3(.06,.09,.14),uNight)*(.9+.15*noise(pp*vec2(80.,120.)));
  col=mix(col,mix(hc,haze,.45),smoothstep(h1+aa,h1-aa,pp.y));
  float h2=.455+.035*fbm3(vec2(pp.x*2.6+7.,3.))+.018*noise(vec2(pp.x*55.,1.))+.01*noise(vec2(pp.x*140.,2.));
  vec3 tc=mix(vec3(.19,.31,.16),vec3(.03,.05,.06),uNight)*(.8+.35*noise(pp*vec2(150.,90.)));
  col=mix(col,mix(tc,haze,.22),smoothstep(h2+aa,h2-aa,pp.y));
  // meadow floor with wind waves rolling across it
  float H=.44;
  if(pp.y<H+.03){
    float g0=H+.006*noise(vec2(pp.x*20.,0.));
    float z=1./max(H-pp.y+.03,.03);
    float wv=noise(vec2(pp.x*2.5-uTime*.35,z*.3));
    vec3 gc=mix(vec3(.56,.64,.3),vec3(.12,.22,.07),smoothstep(0.,.3,H-pp.y));
    gc*=.85+.25*noise(vec2(pp.x*z*2.,z*1.5));
    gc+=vec3(.1,.1,.03)*wv;
    gc=mix(gc,gc*vec3(1.1,.85,.6),uWarm*.5);
    gc=mix(gc,vec3(.035,.06,.07),uNight*.92);
    col=mix(col,mix(gc,haze,.3*smoothstep(.2,0.,H-pp.y)),smoothstep(g0+aa,g0-aa,pp.y));
  }
  // grass: thin blades in 16 depth rows, bent by travelling gusts, with seed heads and wildflowers
  float back=exp(-abs(pp.x-sun.x)*1.3)*(1.-uNight);
  for(int i=0;i<16;i++){
    float fi=float(i)/15.;
    float base=mix(.41,-.06,fi*fi*.8+fi*.2);
    float hgt=mix(.028,.36,fi*fi);
    if(pp.y<base-hgt*.3||pp.y>base+hgt*1.35)continue;
    float dens=mix(330.,62.,pow(fi,.55));
    float px=pp.x+uPtr.x*.014*fi;
    float yy=pp.y-base;
    // the wind is shared by neighbouring blades: a slow gust front plus flutter
    float gust=.55*sin(px*1.4-uTime*1.3+fi)+.55*(noise(vec2(px*.7-uTime*.45,fi*3.))-.5)+.25;
    float bend=hgt*.42*gust;
    float te=clamp(yy/(hgt*.9),0.,1.);
    float xs=px-bend*te*te;
    float cx=xs*dens+float(i)*13.7;
    float ci=floor(cx);
    float soft=mix(1.,2.2,fi*fi);
    float aw=aa*soft;
    for(int k=-2;k<=2;k++){
      float c=ci+float(k);vec2 sd=vec2(c,float(i));
      float r=hash(sd),r2=hash(sd+17.1),r3=hash(sd+41.7),r4=hash(sd+29.3);
      float seed=step(.94,r4);                       // a few taller seed-head grasses
      float h=hgt*(.45+.75*r2)*(1.+.35*seed);
      float root=r*hgt*.3;
      float bx=(c+.15+.7*r-float(i)*13.7)/dens;      // blade root, screen units
      float flutter=.04*sin(uTime*(3.+r*4.)+r*30.)*h;
      float tipOff=bend*(h/hgt)+(r3-.5)*.5*h+flutter;
      float t=(yy+root)/(h+root);
      if(t>=0.&&t<=1.){
        float x0=bx+tipOff*t*t;
        float w=mix(.0008,.0032,fi)*(.6+.8*r2)*pow(1.-t,.7)+.0002;
        float dx=px-x0;
        float m=smoothstep(w+aw,max(w-aw*.5,0.),abs(dx));
        if(m>0.){
          float side=dx/max(w,1e-4);
          vec3 bc=mix(vec3(.07,.16,.05),vec3(.44,.62,.2),smoothstep(0.,.95,t));
          bc*=mix(vec3(.78,.92,.86),vec3(1.12,1.06,.88),r);               // each blade a slightly different green
          bc=mix(bc,vec3(.72,.68,.36),(r2*r2*.5+seed*.4)*t);          // some dry, straw-coloured blades
          bc=mix(bc,bc*vec3(1.1,1.05,.8),r3*.3);
          bc*=.75+.35*smoothstep(-1.,1.,side);                         // rounded blade, lit from the side
          bc+=vec3(.16,.18,.1)*smoothstep(.6,0.,abs(side-.25))*t;      // glossy midrib
          bc*=.45+.55*smoothstep(0.,.4,t);                             // shade at the roots
          bc+=vec3(.45,.4,.14)*t*t*back*(.3+.7*fi);                    // sun shining through the tips
          bc=mix(bc,bc*vec3(1.15,.8,.55),uWarm*.5);
          bc=mix(bc,haze,(1.-fi)*.38);
          bc=mix(bc,bc*vec3(.1,.13,.22)+vec3(0.,.008,.014),uNight);
          col=mix(col,bc,m);
        }
      }
      vec2 tip=vec2(bx+tipOff,base+h-root);
      if(seed>0.&&fi>.2){                              // oat-like seed head
        vec2 dv=vec2(px,pp.y)-tip;
        vec2 dir=normalize(vec2(tipOff*2.,h));
        float al=dot(dv,dir),pr=dot(dv,vec2(-dir.y,dir.x));
        float len=mix(.006,.04,fi);
        float hw=len*.16*sin(clamp(-al/len,0.,1.)*3.1416);
        float sm=step(-len,al)*step(al,0.)*smoothstep(hw+aw,hw-aw*.5,abs(pr));
        vec3 sc=mix(vec3(.66,.6,.4),vec3(.86,.8,.58),noise(vec2(al*900.,r*9.)));
        sc+=vec3(.3,.25,.1)*back;
        sc=mix(sc,haze,(1.-fi)*.38);
        sc=mix(sc,sc*vec3(.1,.13,.22),uNight);
        col=mix(col,sc,sm);
      }
      if(r3>.9&&fi>.25&&seed<1.){                      // wildflowers
        vec2 dv=vec2(px,pp.y)-tip;float d=length(dv);
        float fr=mix(.003,.013,fi)*(.8+.4*r);
        if(d<fr*1.3){
          float kind=hash(sd+5.3),a=atan(dv.y,dv.x);
          float daisy=step(kind,.45);
          float pet=fr*mix(.86+.14*cos(a*5.+r*6.),.7+.3*cos(a*11.+r*6.),daisy);
          float fm=smoothstep(pet+aw,pet-aw,d);
          vec3 fc=kind<.45?vec3(.97,.96,.92):kind<.64?vec3(.99,.8,.16):kind<.82?vec3(.86,.16,.1):vec3(.62,.5,.86);
          fc=mix(fc,vec3(.95,.7,.12),daisy*smoothstep(fr*.34,fr*.26,d));
          fc*=.72+.38*smoothstep(-fr,fr,dv.y);
          fc+=vec3(.25,.2,.1)*back*.5;
          fc=mix(fc,fc*vec3(.11,.14,.24),uNight);
          col=mix(col,fc,fm);
        }
      }
    }
  }
  // sun rays
  float sdist=length(pp-sun),ang=atan(pp.y-sun.y,pp.x-sun.x);
  col+=mix(vec3(1.,.9,.65),vec3(1.,.6,.3),uWarm)*noise(vec2(ang*7.,uTime*.08))*smoothstep(0.,.2,sdist)*exp(-sdist*2.)*.2*(1.-uNight);
  // pollen in the light (day) / fireflies (night)
  for(int L=0;L<3;L++){
    float fl=float(L),sc=7.+fl*5.;
    vec2 q=pp*sc+vec2(uTime*(.18+fl*.06),sin(uTime*.25+fl)*.4);
    vec2 id=floor(q),f=fract(q)-.5;float r=hash(id+fl*9.1);
    if(r<.55)continue;
    vec2 o=vec2(sin(uTime*(.6+r)+r*40.),cos(uTime*(.5+r)+r*31.))*.3;
    float d=length(f-o);
    float pollen=smoothstep(.045,0.,d)*(.2+.8*exp(-length(pp-sun)*1.6))*.55*step(.8,r)*smoothstep(.8,.45,pp.y);
    float blink=smoothstep(.2,1.,sin(uTime*(1.1+r)+r*60.));
    float ff=(smoothstep(.06,0.,d)+.5*exp(-d*12.))*blink*smoothstep(.52,.35,pp.y);
    col+=vec3(1.,.97,.85)*pollen*(1.-uNight)+vec3(.8,1.,.4)*ff*uNight*1.3;
  }
  // two cabbage-white butterflies
  for(int b=0;b<2;b++){
    float fb=float(b);
    vec2 bp=vec2(fract(uTime*.03+fb*.47)*(asp+.3)-.15,.26+.09*sin(uTime*.5+fb*2.)+.03*sin(uTime*2.1+fb));
    vec2 d=pp-bp;
    float flap=.2+.8*abs(sin(uTime*13.+fb*3.)),s=.011;
    vec2 w=vec2(abs(d.x)/flap,d.y);
    float m=max(smoothstep(1.,.8,length((w-vec2(s*.75,s*.3))/vec2(s*.75,s*.6))),smoothstep(1.,.8,length((w-vec2(s*.55,-s*.35))/vec2(s*.5,s*.42))));
    vec3 bc=mix(vec3(.98,.97,.9),vec3(.98,.75,.35),fb);
    col=mix(col,bc,m*(1.-uNight)*step(abs(d.x),s*2.));
  }
  gl_FragColor=vec4(pow(vignette(col),vec3(.95)),1.);
}`

/* ---------------- Autumnal: golden forest, light shafts, falling leaves ---------------- */
const AUTUMN = COMMON + `
void main(){
  vec2 R=uRes;float asp=R.x/R.y;vec2 p=gl_FragCoord.xy/R.y;float aa=1.5/R.y;
  vec2 sun=vec2(asp*.32,.7);vec2 moon=vec2(asp*.72,.78);
  float sd=length(p-sun);
  vec3 fogD=mix(vec3(.96,.72,.44),vec3(1.,.92,.72),exp(-sd*2.4));
  vec3 fogN=mix(vec3(.08,.08,.17),vec3(.24,.25,.4),exp(-length(p-moon)*3.));
  vec3 fogC=mix(fogD,fogN,uNight);
  vec3 col=fogC*mix(vec3(1.),vec3(.92,.74,.58),smoothstep(.5,1.,p.y)*(1.-uNight));
  col+=vec3(1.,.95,.8)*exp(-sd*9.)*(1.-uNight);
  col+=vec3(.8,.85,1.)*smoothstep(.028,.024,length(p-moon))*uNight;
  // leaf-littered ground and a path into the woods
  float GY=.34;
  if(p.y<GY){
    float z=1./(GY-p.y+.04);
    vec2 gp=vec2((p.x-asp*.5)*z*1.2,z*1.8);
    float n=fbm3(gp*2.),n2=noise(gp*9.);
    vec3 lc=mix(vec3(.7,.3,.09),vec3(.86,.55,.15),n);
    lc=mix(lc,vec3(.45,.17,.07),smoothstep(.55,.8,n2));
    lc=mix(lc,vec3(.3,.2,.12),smoothstep(.6,.9,noise(gp*4.+5.))*.6);
    float pw=(GY-p.y)*1.05+.008,pc=asp*.5+.05*sin((GY-p.y)*9.);
    lc=mix(lc,vec3(.6,.45,.3)*(.85+.3*n2),smoothstep(pw,pw*.7,abs(p.x-pc))*.85);
    lc*=.7+.4*exp(-length(p-vec2(sun.x,GY))*2.)*(1.-uNight);
    lc=mix(lc,lc*vec3(.14,.14,.24),uNight);
    col=mix(lc,fogC,smoothstep(.12,0.,GY-p.y)*.8);
  }
  // six depth layers of trunks and canopy
  for(int i=0;i<6;i++){
    float fi=float(i)/5.;
    float dens=mix(10.,1.6,fi);
    float px=p.x+uPtr.x*.02*fi;
    float xx=px*dens+float(i)*7.31;
    float c=floor(xx);
    float fog=mix(.82,0.,pow(fi,.6));
    for(int k=-1;k<=1;k++){
      float cc=c+float(k);vec2 s=vec2(cc,float(i));
      float r=hash(s);if(r<.2)continue;
      float base=mix(.335,-.1,fi*fi)+(hash(s+3.)-.5)*.02*(1.-fi);
      if(p.y<base)continue;
      float tx=cc+.5+(hash(s+1.)-.5)*.5;
      float lean=(hash(s+2.)-.5)*.12;
      float wS=mix(.007,.065,fi)*(.6+.8*r)*(1.-.25*clamp(p.y-base,0.,1.));
      float dx=(xx-tx)/dens-lean*(p.y-base);
      float m=smoothstep(wS+aa*(1.+fi*2.),wS-aa,abs(dx));
      if(m<=0.)continue;
      float u=dx/wS;
      float bark=noise(vec2(u*7.+cc*3.,p.y*mix(3.,9.,fi)))*.55+noise(vec2(u*22.+cc,p.y*mix(10.,30.,fi)))*.45;
      vec3 tc=mix(vec3(.13,.08,.05),vec3(.3,.2,.12),bark)*(.75+.5*bark);
      tc*=.75+.25*sqrt(max(1.-u*u,0.));
      float lit=smoothstep(1.,-1.,u*sign(px-sun.x));
      tc*=.45+.9*lit*(1.-uNight*.8);
      tc+=vec3(.5,.3,.12)*pow(lit,4.)*exp(-sd*1.5)*(1.-uNight)*.5;
      tc=mix(tc,tc*vec3(.3,.33,.5),uNight);
      col=mix(col,mix(tc,fogC,fog*.85),m);
    }
    float cy=mix(.58,.72,fi);
    if(p.y>cy-.25){
      vec2 cp=vec2(px*mix(5.,2.2,fi)+float(i)*3.7,p.y*mix(6.,3.,fi));
      cp.x+=sin(uTime*.4+p.y*3.+fi*4.)*.035*fi;
      float f=fbm(cp)+(p.y-cy)*mix(2.5,1.8,fi);
      float cm=smoothstep(.62,.66+.03*fi,f);
      if(cm>0.){
        float hue=noise(cp*1.3+float(i)*9.);
        vec3 lc=mix(vec3(.84,.27,.06),vec3(.98,.58,.12),hue);
        lc=mix(lc,vec3(.95,.8,.25),smoothstep(.6,.85,noise(cp*2.+1.)));
        lc=mix(lc,vec3(.55,.12,.05),smoothstep(.65,.9,noise(cp*3.7)));
        lc*=.5+.75*fbm3(cp*3.+.5);
        lc+=vec3(.55,.38,.1)*exp(-sd*3.)*(1.-uNight)*.7;
        lc=mix(lc,lc*vec3(.2,.2,.36),uNight);
        col=mix(col,mix(lc,fogC,fog*.9),cm);
      }
    }
  }
  // light shafts through the canopy + drifting ground mist
  float ang=atan(p.y-sun.y,p.x-sun.x);
  float rays=pow(noise(vec2(ang*9.,uTime*.05)),2.)*exp(-sd*1.1)*smoothstep(0.,.15,sd);
  col+=vec3(1.,.8,.5)*rays*.5*(1.-uNight);
  float mist=fbm3(vec2(p.x*2.-uTime*.03,p.y*6.))*smoothstep(.5,.2,p.y)*smoothstep(-.05,.25,p.y);
  col=mix(col,fogC,mist*.35);
  // falling leaves (three depths)
  for(int L=0;L<3;L++){
    float fl=float(L),sc=mix(9.,3.,fl*.5);
    vec2 q=p*sc;
    q.y+=uTime*(.35+.2*fl);
    q.x+=uTime*.15+sin(uTime*.6+q.y*.8)*.35;
    vec2 id=floor(q),f=fract(q)-.5;float r=hash(id+fl*13.7);
    if(r<.6)continue;
    f-=(vec2(hash(id+2.),hash(id+5.))-.5)*.4;
    float a=uTime*(.8+r*2.)+r*30.,ca=cos(a),sa=sin(a);
    vec2 lf=mat2(ca,-sa,sa,ca)*f;
    lf.x/=max(abs(cos(a*.7)),.25);
    float s=.16,t=lf.y/s,w=s*.42*(1.-t*t);
    float m=step(abs(t),1.)*smoothstep(w+.025,w-.02,abs(lf.x));
    if(m<=0.)continue;
    vec3 lc=r<.7?vec3(.86,.3,.07):r<.8?vec3(.96,.62,.12):r<.9?vec3(.72,.15,.06):vec3(.55,.35,.12);
    lc*=.75+.4*smoothstep(-.1,.1,lf.x);
    lc*=1.-.3*smoothstep(.025,0.,abs(lf.x));
    lc=mix(lc,lc*vec3(.22,.22,.38),uNight);
    col=mix(col,lc,m*mix(.75,1.,fl*.5));
  }
  // a few fireflies at dusk
  vec2 q=p*8.+vec2(uTime*.1,0.);vec2 id=floor(q);float r=hash(id+4.);
  float d=length(fract(q)-.5-vec2(sin(uTime*.7+r*30.),cos(uTime*.6+r*20.))*.3);
  col+=vec3(1.,.85,.4)*step(.75,r)*smoothstep(.5,.3,p.y)*smoothstep(.2,1.,sin(uTime*1.3+r*40.))*(smoothstep(.06,0.,d)+.4*exp(-d*12.))*uNight;
  gl_FragColor=vec4(pow(vignette(col),vec3(.95)),1.);
}`

/* ---------------- Grand Library: shelves, an arched window, candles, dust in the light ---------------- */
const LIBRARY = COMMON + `
vec3 bookCol(float r){
  if(r<.2)return vec3(.42,.08,.07);if(r<.35)return vec3(.1,.25,.15);if(r<.5)return vec3(.1,.14,.32);
  if(r<.66)return vec3(.55,.38,.2);if(r<.8)return vec3(.3,.17,.09);if(r<.9)return vec3(.09,.08,.07);return vec3(.6,.45,.15);}
void main(){
  vec2 R=uRes;float asp=R.x/R.y;vec2 p=gl_FragCoord.xy/R.y;float aa=1.5/R.y;
  p.x+=uPtr.x*.01;
  float cx=asp*.5,ww=.15,wy0=.12,wy1=.66;
  vec3 wood=vec3(.24,.13,.065);
  // ---- albedo of the wall
  vec3 alb;
  float yy=p.y-.06,rowH=.1,row=floor(yy/rowH),ly=fract(yy/rowH);
  if(ly<.1){alb=wood*(.75+.45*noise(vec2(p.x*30.,row)))*(ly>.075?1.6:1.);}
  else{
    float bxs=p.x*70.+row*17.3,c=floor(bxs),fx=fract(bxs);
    float r=hash(vec2(c,row)),spl=.3+.4*hash(vec2(c,row+.5)),sub=0.;
    if(r>.45){if(fx<spl){fx=fx/spl;}else{fx=(fx-spl)/(1.-spl);sub=1.;}}
    vec2 bid=vec2(c*2.+sub,row);
    float br=hash(bid+3.1),top=.6+.32*hash(bid+7.7);
    if(ly<top&&r>.04){
      vec3 bc=bookCol(br)*(.7+.55*hash(bid+9.));
      float cyl=sin(fx*3.1416);bc*=.4+.8*pow(cyl,.6);
      float g=step(.45,hash(bid+13.));
      float band=smoothstep(.014,0.,abs(ly-.22))+smoothstep(.012,0.,abs(ly-(top-.08)))+smoothstep(.01,0.,abs(ly-(top-.045)));
      bc=mix(bc,vec3(.8,.6,.26)*(.45+.7*cyl),clamp(band,0.,1.)*g*.9);
      float lab=step(abs(ly-top*.58),.06)*step(abs(fx-.5),.26)*step(.7,hash(bid+11.));
      bc=mix(bc,vec3(.62,.52,.34)*(.6+.4*cyl),lab*.75);
      bc*=.35+.65*smoothstep(0.,.08,fx)*smoothstep(1.,.92,fx);
      alb=bc;
    }else alb=vec3(.035,.022,.015);
    alb*=.3+.7*smoothstep(1.,.72,ly);
  }
  // pilasters
  float pq=mod(p.x-cx-.2,.4)-.2;
  if(abs(pq)<.024)alb=wood*1.25*(.8+.3*cos(pq*700.))*(.8+.2*noise(vec2(p.y*40.,pq*99.)));
  // gallery balcony with a railing
  if(p.y>.47&&p.y<.5)alb=wood*(p.y>.493?1.7:.9)*(.8+.3*noise(vec2(p.x*20.,3.)));
  float bal=step(abs(mod(p.x,.028)-.014),.0032)*step(.5,p.y)*step(p.y,.56);
  if(bal>0.)alb=wood*1.1*(.7+.5*smoothstep(.0032,0.,abs(mod(p.x,.028)-.014)));
  if(p.y>.556&&p.y<.568)alb=wood*1.5*(p.y>.564?1.4:1.);
  // cornice and floor
  if(p.y>.93)alb=wood*.8*(1.+.5*step(.5,fract(p.y*60.)))*(.85+.15*noise(vec2(p.x*40.,1.)));
  if(p.y<.06)alb=vec3(.2,.11,.055)*(.75+.35*noise(vec2(p.x*6.,p.y*80.)))*(1.+.4*smoothstep(.03,.06,p.y));
  // ---- lighting
  vec3 amb=mix(vec3(.34,.27,.21),vec3(.1,.09,.12),uNight);
  vec2 wq=abs(p-vec2(cx,(wy0+wy1)*.5))-vec2(ww,(wy1-wy0)*.5+ww*.5);
  float dw=length(max(wq,0.));
  vec3 wl=mix(vec3(1.25,1.,.7),vec3(.25,.35,.62),uNight);
  vec3 light=amb+wl*exp(-dw*3.2)*.9;
  vec3 glow=vec3(0.);
  for(int i=0;i<6;i++){
    float fi=float(i);
    vec2 fp=vec2(cx+(fi-2.5)*.38,.603);
    float fl=.75+.25*noise(vec2(uTime*7.+fi*10.,fi))+.08*sin(uTime*23.+fi);
    float d=length((p-fp)*vec2(1.,.8));
    light+=vec3(1.,.55,.2)*fl*mix(.45,1.1,uNight)*exp(-d*7.);
    // candle wax + flame
    float wax=step(abs(p.x-fp.x),.005)*step(.567,p.y)*step(p.y,.592);
    if(wax>0.)alb=vec3(.85,.78,.62)*(.7+.3*smoothstep(.005,0.,abs(p.x-fp.x)));
    vec2 fq=(p-fp-vec2(.0015*sin(uTime*9.+fi),0.))/vec2(.0055,.012);
    float flame=smoothstep(1.,.6,length(vec2(fq.x/(1.-.4*clamp(fq.y,-1.,1.)),fq.y)));
    glow+=vec3(1.,.8,.45)*flame*fl*1.4+vec3(1.,.5,.15)*exp(-d*40.)*fl*.5;
  }
  vec3 col=alb*light;
  // ---- the arched window
  float inW=step(abs(p.x-cx),ww)*step(wy0,p.y)*max(step(p.y,wy1),step(length(p-vec2(cx,wy1)),ww));
  float frame=step(abs(p.x-cx),ww+.018)*step(wy0-.018,p.y)*max(step(p.y,wy1),step(length(p-vec2(cx,wy1)),ww+.018));
  if(frame>0.)col=vec3(.42,.36,.3)*(.7+.3*noise(p*90.))*light*.9;
  if(inW>0.){
    vec3 sky=mix(mix(vec3(1.,.93,.78),vec3(.98,.85,.66),p.y),vec3(.04,.07,.17),uNight);
    float trees=step(p.y,.2+.05*fbm3(vec2(p.x*12.,1.))+.02*noise(vec2(p.x*60.,2.)));
    sky=mix(sky,mix(vec3(.6,.55,.45),vec3(.02,.03,.06),uNight),trees*.8);
    sky+=vec3(.9,.92,1.)*smoothstep(.022,.018,length(p-vec2(cx+.05,.55)))*uNight;
    // rain on the glass at night
    vec2 rq=(p-vec2(cx,0.))*vec2(55.,6.);
    float rc=floor(rq.x),rs=hash(vec2(rc,1.));
    float rf=fract(rq.y+uTime*(.6+rs*.8)+rs*10.);
    float streak=smoothstep(.12,0.,abs(fract(rq.x)-.5))*smoothstep(0.,.08,rf)*smoothstep(.35,.08,rf)*step(.55,rs);
    vec2 dq=p*vec2(140.,140.);float dr=hash(floor(dq));
    float drop=step(.93,dr)*smoothstep(.35,.1,length(fract(dq)-.5));
    sky+=vec3(.5,.6,.8)*(streak*.6+drop*.35)*uNight;
    // leaded panes
    float lead=max(step(abs(mod(p.x-cx,ww*.5)-ww*.25),.0025),step(abs(mod(p.y-wy0,.09)-.045),.0022));
    lead=max(lead,step(abs(p.x-cx),.004));
    col=mix(sky*(.92+.08*noise(p*30.)),vec3(.06,.05,.04),lead);
  }
  // ---- light shaft with floating dust
  vec2 dir=normalize(vec2(-.42,-1.));vec2 wc=vec2(cx,.42);
  float s=dot(p-wc,dir),per=dot(p-wc,vec2(-dir.y,dir.x));
  float hw=ww*.85+max(s,0.)*.18;
  float beam=smoothstep(hw,hw*.55,abs(per))*smoothstep(-.05,.15,s)*exp(-max(s,0.)*1.1);
  beam*=.8+.2*noise(vec2(per*25.,uTime*.15));
  vec3 bcol=mix(vec3(1.,.84,.55),vec3(.45,.55,.8),uNight)*mix(.32,.13,uNight);
  col+=bcol*beam;
  for(int L=0;L<2;L++){
    float fl=float(L),sc=38.+fl*22.;
    vec2 q=p*sc+vec2(sin(uTime*.2+fl)*.6,uTime*(.12+fl*.05));
    vec2 id=floor(q),f=fract(q)-.5;float r=hash(id+fl*5.);
    vec2 o=vec2(sin(uTime*.5+r*30.),cos(uTime*.4+r*20.))*.3;
    col+=vec3(1.,.9,.7)*step(.7,r)*smoothstep(.09,0.,length(f-o))*beam*mix(1.2,.5,uNight);
  }
  col+=glow;
  gl_FragColor=vec4(pow(vignette(col),vec3(.92)),1.);
}`

export const SCENES = { ocean: OCEAN, cottage: MEADOW, autumn: AUTUMN, library: LIBRARY }

export const startScene = (theme, canvas, opts) => SCENES[theme] ? startLive(canvas, SCENES[theme], opts) : null
export const sceneStill = (theme, w, h, opts) => SCENES[theme] ? liveStill(theme, SCENES[theme], w, h, opts) : null