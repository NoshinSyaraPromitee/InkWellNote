/* Refractive water: bends the view of what lies below, absorbs red light with depth, projects moving
   caustics onto the bed, reflects the world in a plane (Fresnel) and foams where it touches the shore. */
import * as THREE from 'three'
import { NOISE, FOG } from './material'

export const CAUSTIC = `
float cau(vec2 p,float t){vec2 a=p,n=vec2(0.);float N=0.;float S=1.;mat2 m=mat2(.8,-.6,.6,.8);
  for(int i=0;i<5;i++){a=m*a;n=m*n;vec2 q=a*S+t*1.1+float(i)+n;N+=dot(cos(q)/S,vec2(.22));n-=sin(q);S*=1.35;}
  return pow(clamp(1.-abs(N)*2.1,0.,1.),5.);}`

export function water(U, { geometry, y = 0, waves = .02, scale = 1, deep = 0x0d3b46, shallow = 0x5fb3a8, clarity = .55, foam = .4, flow = [.2, .1], swell = 0, caustics = 1 }) {
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...U, uDeep: { value: new THREE.Color(deep) }, uShal: { value: new THREE.Color(shallow) }, uW: { value: new THREE.Vector4(waves, scale, clarity, foam) }, uFlow: { value: new THREE.Vector2(...flow) }, uSwell: { value: swell }, uCau: { value: caustics } },
    vertexShader: `uniform float uTime,uSwell;varying vec3 vWP;varying vec4 vC;varying vec2 vG;
      void main(){vec4 w=modelMatrix*vec4(position,1.);vG=vec2(0.);
        if(uSwell>0.){for(int i=0;i<4;i++){float f=float(i),a=1.2+f*.55*(mod(f,2.)<.5?1.:-1.),k=.42*pow(1.62,f),am=uSwell/pow(1.7,f);vec2 d=vec2(cos(a),sin(a));float ph=dot(w.xz,d)*k+uTime*sqrt(9.8*k)*.55;
          float fade=smoothstep(60.,14.,length(w.xz));w.y+=am*(pow(.5+.5*sin(ph),1.6)*2.-1.)*fade;vG+=d*k*am*cos(ph)*fade;}}
        vWP=w.xyz;vC=projectionMatrix*viewMatrix*w;gl_Position=vC;}`,
    fragmentShader: `uniform sampler2D uScene,uDepth,uRefl;uniform mat4 uIP,uCW,uReflM;uniform vec3 uRim,uDeep,uShal;uniform vec4 uW;uniform vec2 uFlow;uniform float uSwell,uCau;varying vec3 vWP;varying vec4 vC;varying vec2 vG;${NOISE}${FOG}${CAUSTIC}
      vec3 at(vec2 s){vec4 p=uIP*vec4(vec3(s,texture2D(uDepth,s).r)*2.-1.,1.);return (uCW*vec4(p.xyz/p.w,1.)).xyz;}
      float hgt(vec2 p){return fb(p*uW.y+uFlow*uTime)+.6*fb(p*uW.y*2.3-uFlow.yx*uTime*1.3);}
      void main(){
        vec2 s=vC.xy/vC.w*.5+.5;float d=length(cameraPosition-vWP),e=.03+d*.004;
        float h0=hgt(vWP.xz);vec2 g=vec2(hgt(vWP.xz+vec2(e,0.))-h0,hgt(vWP.xz+vec2(0.,e))-h0)/e*uW.x+vG;
        vec3 n=normalize(vec3(-g.x,1.,-g.y)),V=normalize(cameraPosition-vWP);
        vec2 off=n.xz*min(.35,1.4/d);vec3 b=at(s-off*.35);vec2 rs=s-off*.35;if(b.y>vWP.y+.02){rs=s;b=at(s);}
        float thick=length(b-vWP),dep=max(vWP.y-b.y,0.);
        vec3 c=texture2D(uScene,rs).rgb;
        float ca=cau(b.xz*1.6,uTime*.9)*exp(-dep*.7)*smoothstep(0.,.12,dep);c+=c*uSunCol*ca*1.5*uCau;          // caustics on the bed
        vec3 T=exp(-thick*uW.z*(1.-uShal*.85)*2.2);
        float day=dot(uSunCol,vec3(.3));vec3 body=mix(uDeep,uShal,exp(-thick*.35))*(.05+.16*day);
        c=c*T+body*(1.-T);
        float F=.02+.98*pow(1.-clamp(dot(n,V),0.,1.),5.);F=min(F*1.15+.03,1.);
        vec4 rq=uReflM*vec4(vWP,1.);vec3 r=texture2D(uRefl,rq.xy/rq.w+n.xz*vec2(.22,.3)*(uSwell>0.?.8:1.)).rgb;
        c=mix(c,r,F);
        vec3 H=normalize(V+uSunDir);float sp=pow(max(dot(n,H),0.),uSwell>0.?380.:900.);c+=uSunCol*sp*(uSwell>0.?5.:9.);
        c+=uShal*uSunCol*pow(max(dot(-V,normalize(uSunDir+n*.6)),0.),3.)*max(vG.x+vG.y,0.)*.35;                 // light through the wave crests
        float fo=smoothstep(uW.w,0.,dep+.12*sin(uTime*.9+vWP.x*.7+fb(vWP.xz*1.5)*5.))*smoothstep(.42,.75,fb(vWP.xz*5.+uTime*.15)+.25*smoothstep(uW.w*.5,0.,dep));
        c=mix(c,vec3(.9)*(.12+.5*uSunCol+uRim*.3),fo*.85*step(.001,uW.w));
        gl_FragColor=vec4(cineFog(c,vWP,cameraPosition),1.);}`
  })
  const w = new THREE.Mesh(geometry, m); w.position.y = y; w.layers.set(2); w.frustumCulled = false
  return w
}
