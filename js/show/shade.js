// The bike's own shadow. The sun's big shadow map has dots the size of a hand, far too coarse for a bike,
// so the bike gets a small sharp one: thrown on the road, and on itself.
import * as THREE from '../../lib/three.module.min.js';
import { SUN } from '../circuit/look.js';

const GRID = 9, LAYER = 5, V = (...a) => new THREE.Vector3(...a), A = V(), B = V(), UP = V(0, 1, 0);
const HALF = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);

/** Shared by everything that receives the shadow. */
export const SHADE = { uSM: { value: null }, uSV: { value: new THREE.Matrix4() }, uSK: { value: new THREE.Vector4(0, 1 / 1024, 1, 0) }, uSun: { value: SUN } };
export const SHADED = `
uniform highp sampler2DShadow uSM; uniform mat4 uSV; uniform vec4 uSK; uniform vec3 uSun;
float bikeShade(vec3 w,float r){ if(uSK.x<.5) return 1.; vec3 p=(uSV*vec4(w,1.)).xyz; if(any(lessThan(p,vec3(.002)))||any(greaterThan(p,vec3(.998)))) return 1.; float s=0., a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283; mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));
  for(int i=0;i<9;i++){ float f=float(i), l=sqrt((f+.5)/9.); vec2 o=m*vec2(cos(f*2.4),sin(f*2.4))*l*r; s+=texture(uSM,vec3(p.xy+o,p.z)); } return s/9.; }`;

export class Shade {
  constructor(world, track, size = 1024) {
    const t = this.t = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType) }); t.depthTexture.compareFunction = THREE.LessEqualCompare; t.depthTexture.magFilter = t.depthTexture.minFilter = THREE.LinearFilter; SHADE.uSM.value = t.depthTexture; SHADE.uSK.value.y = 1 / size;
    this.T = track; this.o = track.proj(); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.scene.overrideMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.cam.layers.set(LAYER); this.world = world;
    // A small cloth that lies on whatever ground is there and darkens it.
    const g = this.g = new THREE.PlaneGeometry(1, 1, GRID - 1, GRID - 1); this.touch = { uC: { value: [V(), V()] }, uDark: { value: V(.34, .38, .46) }, uHalf: { value: 1 } }; const m = new THREE.ShadowMaterial(); m.transparent = true; m.depthWrite = false; m.blending = THREE.MultiplyBlending; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; m.fog = false;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, SHADE, this.touch); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vG; uniform vec3 uC[2],uDark; uniform float uHalf;\n${SHADED}`).replace(/gl_FragColor\s*=[^;]*;/, `
        vec3 a=uC[0], b=uC[1], ab=b-a; float k=clamp(dot(vG-a,ab)/max(dot(ab,ab),1e-4),0.,1.), d=length(vG-a-ab*k), far=length(vG-(a+b)*.5), sun=1.-bikeShade(vG,uSK.y*(1.2+far*3.2/uSK.z)); sun*=getShadowMask();
        float e=min(length(vG-a),length(vG-b)), low=.40*exp(-d*d/.09)+.45*exp(-e*e/.012); low*=uSK.w; vec3 c=mix(vec3(1.),uDark,sun)*(1.-low); c=mix(c,vec3(1.),smoothstep(.86,.99,far/uHalf)); gl_FragColor=vec4(c,1.);`).replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '').replace('#include <fog_fragment>', '');
    };
    this.cloth = new THREE.Mesh(g, m); this.cloth.receiveShadow = true; this.cloth.frustumCulled = false; this.cloth.renderOrder = -5; this.cloth.matrixAutoUpdate = false; world.scene.add(this.cloth);
  }
  /** Everything under root throws this shadow, and no longer the coarse one. */
  cast(root) { this.scene.children = [root]; root.traverse(o => { if (o.isMesh && o.castShadow) { o.castShadow = false; o.layers.enable(LAYER); } }); }

  /** at: middle of what throws the shadow. half: half the width it covers, m. contact: where the tyres stand. */
  draw(r, at, half, contact, hint, touch = 1) {
    const c = this.cam; c.left = c.bottom = -half; c.right = c.top = half; c.near = .5; c.far = 40; c.position.copy(at).addScaledVector(SUN, 20); c.up.copy(Math.abs(SUN.y) > .98 ? A.set(1, 0, 0) : UP); c.lookAt(at); c.updateProjectionMatrix(); c.updateMatrixWorld();
    // Hold still in steps of one dot, so that the edge does not crawl.
    SHADE.uSV.value.multiplyMatrices(HALF, c.projectionMatrix).multiply(c.matrixWorldInverse); SHADE.uSK.value.set(1, 1 / this.t.width, half, touch); const was = r.getRenderTarget(); r.setRenderTarget(this.t); r.clear(true, true, false); r.render(this.scene, c); r.setRenderTarget(was); this.lay(at, half, contact, hint);
  }
  lay(at, half, contact, hint) {
    const p = this.g.attributes.position, T = this.T, o = this.o, w = this.touch.uHalf.value = half * 1.15; let i = 0; B.copy(at).addScaledVector(SUN, -.55 / Math.max(.25, SUN.y));
    for (let a = 0; a < GRID; a++) for (let b = 0; b < GRID; b++, i++) { const x = B.x + (b / (GRID - 1) * 2 - 1) * w, z = B.z + (a / (GRID - 1) * 2 - 1) * w; T.project(x, z, hint, o); p.setXYZ(i, x, (T.ground(x, z, o) ?? o.y) + .012, z); }
    p.needsUpdate = true; this.touch.uC.value[0].copy(contact[0]); this.touch.uC.value[1].copy(contact[1]);
  }
}
