// What the bike is made of. Colours and roughness come with the model; carbon weave and drilled discs are worked out here.
import * as THREE from '../../lib/three.module.min.js';
import { patch } from '../circuit/world.js';
import { SHADE, SHADED } from './shade.js';

const VERT = 'attribute vec4 _rm; varying vec4 vRM; varying vec3 vP,vNo;', BODY = 'vRM=_rm; vP=position; vNo=normal;', FRAG = 'varying vec4 vRM; varying vec3 vP,vNo; float gAO=1.;';
const WEAVE = `
  { vec3 an=abs(vNo); vec2 q=an.x>max(an.y,an.z)?vP.zy:an.y>an.z?vP.xz:vP.xy; q/=.0042; float far=1.-smoothstep(.25,.9,max(fwidth(q.x),fwidth(q.y)));
    vec2 c=floor(q), f=fract(q)-.5; float up=step(1.5,mod(c.x+c.y,4.)); float l=up>.5?1.-f.x*f.x*2.6:1.-f.y*f.y*2.6; gW=mix(.55,mix(.32,.95,up)*l,far)*vRM.z;`;
const HOLES = `
    if(vRM.w>.5){ float r=length(vP.yz), a=atan(vP.z,vP.y); vec2 h=vec2(fract(a*9.549+floor(r/.011)*.37)-.5,fract(r/.011)-.5)*vec2(r*.1047,.011); float e=length(h), w=fwidth(e)+1e-5; diffuseColor.rgb*=mix(1.,.25,1.-smoothstep(.0021-w,.0021+w,e)); diffuseColor.rgb*=.85+.3*fract(sin(floor(r*2600.)*12.98)*4375.5); } }`;

/** The bike's own shadow falls on itself: only the sun's share of the light is taken away. */
function shaded(m, tag, more) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m); m.customProgramCacheKey = () => key() + tag;
  m.onBeforeCompile = (s, r) => {
    was(s, r); Object.assign(s.uniforms, SHADE); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SHADED}`);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 wn=inverseTransformDirection(normalize(vNormal),viewMatrix); float sh=bikeShade(vW+wn*.010+uSun*.006,uSK.y*1.6); reflectedLight.directDiffuse*=sh; reflectedLight.directSpecular*=sh;${more} }`);
    if (tag === 'coat') s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=gAO;');
  }; return m;
}
/** Painted skins: base colour with corner shade already in it, roughness by corner, clear varnish on the bike. */
export function paint(map, u, aniso, varnish) {
  map.anisotropy = aniso; const m = varnish ? new THREE.MeshPhysicalMaterial({ map, roughness: 1, clearcoat: 1, clearcoatRoughness: .06 }) : new THREE.MeshStandardMaterial({ map, roughness: 1 });
  patch(m, u, VERT, BODY, FRAG, '#include <map_fragment>\ndiffuseColor.rgb*=cloudShade(vW.xz);', 'float roughnessFactor=vRM.x;');
  return shaded(m, varnish ? 'varnish' : 'cloth', varnish ? ' clearcoatSpecularDirect*=sh;' : '');
}
/** Everything else: the colour comes with the corners. */
export function plain(u) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  patch(m, u, VERT + 'attribute vec4 aC; varying vec4 vC;', BODY + ' vC=aC;', FRAG + 'varying vec4 vC; float gW=0.;', `diffuseColor.rgb=vC.rgb*vC.rgb; gAO=mix(.25,1.,vC.a); ${WEAVE}${HOLES}
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.057,.06)*gW,step(.5,vRM.z)); diffuseColor.rgb*=cloudShade(vW.xz)*mix(.6,1.,gAO);`, 'float roughnessFactor=mix(vRM.x,.2+.25*gW,step(.5,vRM.z));');
  return shaded(m, 'coat', '');
}
export const glass = () => new THREE.MeshStandardMaterial({ color: 0x8fa3a6, roughness: .04, metalness: 0, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 });
