/* One physically based material used by everything in the scenes. On top of three's PBR lighting it adds:
   volumetric height fog lit by the sun, Fresnel rim light, subsurface scattering / translucency, wind,
   and texture mapping by real-world size for instanced building blocks. */
import * as THREE from 'three'
import { pbr, card } from './textures'

export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,r=0.;for(int i=0;i<4;i++){r+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return r/.9375;}`
export const FOG = `
uniform float uTime;uniform vec3 uSunDir,uSunCol,uFogCol,uFogSun;uniform vec3 uFog;
vec3 cineFog(vec3 c,vec3 wp,vec3 eye){
  vec3 rd=wp-eye;float d=length(rd);rd/=max(d,1e-3);
  float low=exp(-max(wp.y-uFog.y,0.)*uFog.z);                         // fog pools near the ground
  float drift=.55+.9*vn(wp.xz*.13+vec2(uTime*.05,uTime*.02));          // and drifts in banks
  float f=1.-exp(-d*uFog.x*(.35+low*drift));
  return mix(c,mix(uFogCol,uFogSun,pow(max(dot(rd,uSunDir),0.),5.)),f);}`

export const sharedUniforms = () => ({
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
  uFogCol: { value: new THREE.Color() }, uFogSun: { value: new THREE.Color() }, uFog: { value: new THREE.Vector3(.02, 0, .3) },
  uRim: { value: new THREE.Color() }, uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }
})

/** opts: tex (pbr name), card (cut-out name), size (metres per texture tile), box (map by real size), wind, sss (colour),
    lamps {n, r, y, power, color}: n picture lamps on a ring, computed analytically (all of them for the price of three),
    leaf (normals point out of the crown), root (dark at the root = occlusion), lamp (glowing paper), mirror (polished floor) */
export function material(U, { tex, card: cut, size = 1, box, wind = 0, sss, leaf, root, lamp, mirror, rim = 1, glow, lamps, ...params }) {
  const p = { roughness: 1, metalness: 0, ...params }
  if (tex) { const t = pbr(tex); Object.assign(p, { map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, aoMap: t.orm, aoMapIntensity: 1.2 }) }
  if (cut) Object.assign(p, { map: card(cut), alphaTest: .45, side: THREE.DoubleSide })
  const m = new THREE.MeshStandardMaterial(p)
  const D = [box && 'BOXMAP', wind && 'WIND', sss && 'SSS', leaf && 'LEAF', root && 'ROOT', lamp && 'LAMP', mirror && 'MIRROR', lamps && 'LAMPS'].filter(Boolean)
  const own = { uSize: { value: 1 / size }, uWind: { value: wind }, uSss: { value: new THREE.Color(sss || 0) }, uRimK: { value: rim }, uLm: { value: lamps ? new THREE.Vector4(lamps.n, lamps.r, lamps.y, lamps.power) : null }, uLmC: { value: new THREE.Color(lamps?.color || 0) } }
  m.customProgramCacheKey = () => 'cine' + D.join()
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, own)
    const defs = D.map(d => `#define ${d}\n`).join('')
    s.vertexShader = defs + s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;varying float vRoot;uniform float uTime,uSize,uWind;
        #ifdef LEAF\nattribute vec3 aOut;\n#endif`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef BOXMAP
          mat4 bm=modelMatrix;
          #ifdef USE_INSTANCING
          bm=modelMatrix*instanceMatrix;
          #endif
          vec3 bs=vec3(length(bm[0].xyz),length(bm[1].xyz),length(bm[2].xyz)),bp=position*bs,bn=abs(normal);
          vec2 bu=bn.y>.7?bp.xz:(bn.x>.7?bp.zy:bp.xy);
          if(bs.y>bs.x*1.8&&bn.y<.7)bu=bu.yx;                          // grain runs along the longest side
          bu=bu*uSize+fract(bm[3].xz*.37+bm[3].y*.21);
          #ifdef USE_MAP
          vMapUv=bu;vNormalMapUv=bu;vRoughnessMapUv=bu;vAoMapUv=bu;
          #endif
        #endif`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        #ifdef LEAF
          transformedNormal=normalize(normalMatrix*aOut);
        #endif`)
      .replace('#include <project_vertex>', `
        vec4 wp4=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        wp4=instanceMatrix*wp4;
        #endif
        wp4=modelMatrix*wp4;vRoot=uv.y;
        #ifdef WIND
          float gust=sin(wp4.x*.35+wp4.z*.25-uTime*1.1)*.6+sin(wp4.x*1.7+uTime*2.3+wp4.z)*.25+.3;
          #ifdef ROOT
          float k=uv.y*uv.y;
          #else
          float k=1.;
          #endif
          wp4.xz+=vec2(1.,.35)*gust*uWind*k;wp4.y-=abs(gust)*uWind*k*.25;
        #endif
        vWP=wp4.xyz;vec4 mvPosition=viewMatrix*wp4;gl_Position=projectionMatrix*mvPosition;`)
    s.fragmentShader = defs + s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;varying float vRoot;uniform vec3 uSss,uRim;uniform float uRimK;uniform vec4 uLm;uniform vec3 uLmC;uniform sampler2D uRefl;uniform mat4 uReflM;${NOISE}${FOG}`)
      .replace('#include <map_fragment>', `#include <map_fragment>${cut ? `
        {vec2 q=vMapUv*vec2(textureSize(map,0));float m=.5*log2(max(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q))),1.));diffuseColor.a*=1.+m*.32;}          // small on screen: keep the leaves full instead of thinning out` : ''}
        #ifdef ROOT
          diffuseColor.rgb*=mix(.16,1.,smoothstep(0.,.75,vRoot));
        #endif`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        #ifdef LEAF
          normal=normalize(vNormal);
        #endif`)
      .replace('#include <opaque_fragment>', `
        vec3 Vw=normalize(cameraPosition-vWP),Nw=inverseTransformDirection(normal,viewMatrix);
        float fres=pow(1.-clamp(abs(dot(Nw,Vw)),0.,1.),4.);
        outgoingLight+=uRim*uRimK*fres*(.35+.65*clamp(Nw.y*.5+.5,0.,1.));
        #ifdef LAMPS
          float la=atan(vWP.z,vWP.x),ls=6.2831853/uLm.x,lk=floor(la/ls+.5);
          for(int i=-1;i<=1;i++){float q=(lk+float(i))*ls;vec3 lp=vec3(cos(q)*uLm.y,uLm.z,sin(q)*uLm.y)-vWP;float ld=dot(lp,lp);
            outgoingLight+=diffuseColor.rgb*uLmC*uLm.w*max(dot(Nw,lp/sqrt(ld)),0.)/(ld+.18);}
        #endif
        #ifdef SSS
          float thru=pow(clamp(dot(-Vw,normalize(uSunDir+Nw*.35)),0.,1.),3.);          // light coming through thin petals and blades
          float wrap=clamp(dot(Nw,uSunDir)*.5+.5,0.,1.);
          vec3 tint=uSss*diffuseColor.rgb*uSunCol;
          #ifdef ROOT
          tint*=vRoot*vRoot;
          #endif
          outgoingLight+=tint*(thru*1.6+wrap*.16);
        #endif
        #ifdef LAMP
          float core=pow(clamp(dot(Nw,Vw),0.,1.),1.4);                                 // paper is brightest in front of the flame
          outgoingLight*=.3+1.1*core;outgoingLight*=.93+.07*sin(uTime*7.+vWP.x*9.)*sin(uTime*3.1+vWP.z*5.);
        #endif
        #ifdef MIRROR
          vec4 q=uReflM*vec4(vWP,1.);vec2 ru=q.xy/q.w+normal.xy*.012;
          float gl=1.-roughnessFactor;vec3 rc=vec3(0.);
          for(int i=-2;i<=2;i++)rc+=texture2D(uRefl,ru+vec2(0.,float(i)*.006*(1.+roughnessFactor*4.))).rgb*.2;
          outgoingLight+=rc*(.05+.75*pow(1.-clamp(dot(Vw,vec3(0.,1.,0.)),0.,1.),3.))*gl;
        #endif
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb=cineFog(gl_FragColor.rgb,vWP,cameraPosition);')
  }
  return m
}
