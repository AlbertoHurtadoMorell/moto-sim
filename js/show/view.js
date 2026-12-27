// Rendering: the world and the bike in one pass, then shading in corners, wet reflections, speed blur and bloom.
// Taken from the car game's renderer; what is new is that the picture belongs to a camera that leans, and that there is no separate cockpit.
import * as THREE from '../../lib/three.module.min.js';
import { SUN } from '../circuit/world.js';
import { NOW, WET } from '../circuit/look.js';

// Filmic curve after Uchimura: deep shadows, clean midtones, and colours that survive in the highlights.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 c ){ c=max(c*toneMappingExposure,0.); float gd=max(0.,c.g-max(c.r,c.b)); c+=vec3(.16,-.20,.02)*gd; float lu=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(lu),c,1.02); c*=mix(vec3(.99,.997,1.015),vec3(1.008,1.,.990),smoothstep(.02,.42,lu));
  c=max(c,0.); const float m=.23,a=1.1,cc=1.42,l0=.28,S1=m+a*l0; vec3 w0=1.-smoothstep(vec3(0.),vec3(m),c), w2=step(m+l0,c), T=m*pow(c/m,vec3(cc)), L=m+a*(c-m), S=1.-(1.-S1)*exp(-(a/(1.-S1))*(c-(m+l0))); return clamp(T*w0+L*(1.-w0-w2)+S*w2,0.,1.); }`);

/** hdr: light is kept unclipped for bloom. Without it the picture is stored finished in 8 bits, which halves the memory traffic on a phone. */
export const TIERS = { high: { dpr: 2, msaa: 4, hdr: true, shadow: 2048, mirror: 2, post: true, grass: true }, fine: { dpr: 2, msaa: 4, hdr: false, shadow: 2048, mirror: 2, post: true, grass: true }, medium: { dpr: 1.5, msaa: 4, hdr: false, shadow: 1024, mirror: 3, post: true, grass: true }, low: { dpr: 1, msaa: 0, hdr: false, shadow: 1024, mirror: 5, post: false, grass: false } };
/** Water on the visor. Beads gather, tremble, and are blown outwards as the air speeds up. Returns the bend (xy) and how much drop there is (z). */
const DROPS = `float dh(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
vec3 drops(vec2 u,float asp,float t,float flow){ vec3 o=vec3(0.); vec2 c=vec2((u.x-.5)*asp,u.y-.52), dir=normalize(c+vec2(1e-4)); float rad=length(c);
  for(int L=0;L<3;L++){ float n=L==0?5.:L==1?12.:27., fl=float(L); vec2 g=vec2(u.x*asp,u.y)*n+fl*7.3; vec2 id=floor(g), f=fract(g)-.5; float r=dh(id+fl*19.), r2=dh(id+fl*31.+4.), life=fract(t*(.10+.22*r+flow*.5)+r2); if(r<(L==0?.78:L==1?.60:.46)) continue;
    vec2 at=(vec2(dh(id+2.),dh(id+5.))-.5)*.5; float go=smoothstep(.45,1.,life)*(.15+flow*1.3); vec2 q=f-at-dir*go*.34; float along=dot(q,dir), side=dot(q,vec2(-dir.y,dir.x)); float tail=1.+go*2.2; float d=length(vec2(side,along*(along<0.?1./tail:1.))); float th=atan(q.y,q.x); float R=(.10+.20*r2)*(1.+.13*sin(th*2.+r*40.)+.09*sin(th*3.+r2*60.))*smoothstep(0.,.12,life)*(1.-smoothstep(.75,1.,life)*.8); float m=smoothstep(R,R*.55,d); if(m>o.z) o=vec3(normalize(q+1e-4)*pow(clamp(d/R,0.,1.),1.5)*m*.05*(L==2?.45:1.),m); }
  return o; }`;
/** The drops, worked out once in a small picture: bend in red and green, how much drop in blue. */
const DROP = 'uniform sampler2D dt; vec3 drops(vec2 u){ vec3 q=texture2D(dt,u).rgb; return vec3((q.xy-.50196)*.08,q.z); }';
const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';

const BACK = new THREE.Color();
export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = 1.14; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.autoClear = false; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(50, 2, .45, 9000);
    this.w = 800; this.h = 400; this.scale = 1; this.frame = 0; this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    const M = (u, f, o = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false, ...o });
    this.down = M({ t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 }, lo: { value: new THREE.Vector2(1, 2.4) } }, 'varying vec2 u; uniform sampler2D t; uniform vec2 px,lo; uniform float k; void main(){ vec3 c=texture2D(t,u+px*vec2(-1.,-1.)).rgb+texture2D(t,u+px*vec2(1.,-1.)).rgb+texture2D(t,u+px*vec2(-1.,1.)).rgb+texture2D(t,u+px).rgb; c*=.25; c=min(c,vec3(6.)); if(k>.5) c*=smoothstep(lo.x,lo.y,max(c.r,max(c.g,c.b))); gl_FragColor=vec4(c,1.); }', { toneMapped: false });
    this.gauss = M({ t: { value: null }, px: { value: new THREE.Vector2() } }, 'varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ gl_FragColor=vec4(texture2D(t,u).rgb*.2270270+(texture2D(t,u+px*1.3846154).rgb+texture2D(t,u-px*1.3846154).rgb)*.3162162+(texture2D(t,u+px*3.2307692).rgb+texture2D(t,u-px*3.2307692).rgb)*.0702703,1.); }', { toneMapped: false });
    const mix = ldr => M({ t: { value: null }, b1: { value: null }, b2: { value: null }, bloom: { value: 0 }, blur: { value: 0 }, c: { value: new THREE.Vector2(.5, .55) }, ao: { value: null }, apx: { value: new THREE.Vector2() }, aon: { value: 0 }, hurt: { value: 0 }, veil: { value: 0 }, tm: { value: 0 }, rf: { value: null }, wet: { value: 0 }, asp: { value: 2 }, dt: { value: null }, drop: { value: 0 }, mist: { value: 0 }, mc: { value: new THREE.Color() }, nz: { value: null }, run: { value: 0 }, heat: { value: 0 }, hz: { value: .55 } },
      `varying vec2 u; uniform sampler2D t,b1,b2,ao,nz; uniform float mist,run,heat,hz; uniform vec3 mc; uniform vec2 apx; uniform float aon,bloom,blur,hurt,veil,tm,wet,asp,drop; uniform sampler2D rf; uniform vec2 c; ${DROP}
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 d=u-c; float r=dot(d*vec2(1.,1.25),d*vec2(1.,1.25)), a=blur*smoothstep(.015,.34,r)*(1.+1.1*smoothstep(.02,.34,c.y-u.y)); vec2 uu=u; vec3 dr=vec3(0.); if(drop>.01){ dr=drops(u); uu-=vec2(dr.x/asp,dr.y)*drop*2.4; } if(heat>.01){ float y=(u.y-hz)/.045, b=exp(-y*y)*heat; vec2 q=vec2(u.x*asp*2.4,u.y*7.-tm*.55); uu+=(vec2(texture2D(nz,q).g,texture2D(nz,q*1.7+.37).b)-.5)*vec2(.0040,.0065)*b; } vec4 c4=texture2D(t,uu); vec3 col=c4.rgb; if(drop>.01&&dot(dr.xy,dr.xy)>1e-7) col=max(col,texture2D(t,u).rgb*.74); vec3 wr=vec3(0.); if(wet>.5&&c4.a<.996){ vec2 g=vec2(1.,1.)/vec2(textureSize(rf,0)); wr=(texture2D(rf,uu+g).rgb+texture2D(rf,uu-g).rgb+texture2D(rf,uu+g*vec2(1.,-1.)).rgb+texture2D(rf,uu+g*vec2(-1.,1.)).rgb)*.25*clamp((1.-c4.a)*(1.-c4.a)/.92,0.,1.); } a*=1.-.88*smoothstep(.0,.06,u.y-c.y)*smoothstep(.28,.5,col.b)*smoothstep(-.08,.02,col.b-col.r);
        if(a>.0015){ float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), n=1.; for(int i=1;i<${ldr ? 6 : 9};i++) { vec4 q=texture2D(t,u-d*a*((float(i)+j-.5)/${ldr ? '5.' : '8.'})); float k=step(.02,q.a); /* nothing was drawn behind the cockpit */ col+=min(q.rgb,vec3(8.))*k; n+=k; } col/=n; } col+=wr;
        if(aon>.5){ float o=texture2D(ao,u).r, lu=dot(col,vec3(.25,.6,.15)); o=mix(o,1.,.42*smoothstep(.3,1.1,lu)); col*=mix(vec3(o),vec3(1.),vec3(.0,.03,.07)*(1.-o)); }
        if(bloom>0.) col+=(texture2D(b1,u).rgb*.6+texture2D(b2,u).rgb)*bloom;
        col*=1.-.04*smoothstep(.3,.7,r); col=mix(col,vec3(1.,.95,.86),veil*u.y*u.y); if(drop>.01){ float rim=smoothstep(.006,.030,length(dr.xy))*dr.z; col*=1.-.30*rim*drop*smoothstep(-.02,.02,dr.y); col+=(col*.35+.03)*rim*drop*smoothstep(.01,.03,-dr.y); } if(mist>.01){ vec2 e=(u-c)*vec2(asp,1.); float l=length(e); vec2 dr2=e/(l+.05); float far=smoothstep(.02,.42,l), n1=texture2D(nz,dr2*.14+vec2(l*.16-run*.20,.3)).g*.62+texture2D(nz,dr2*.34+vec2(.6,l*.34-run*.45)).b*.38, n0=texture2D(nz,u*vec2(.24,.13)+vec2(run*.03,-run*.05)).g; float n=mix(n0,n1,far*.8); col=mix(col,mc*(.82+.4*n),clamp(mist*(.30+.95*smoothstep(.28,.72,n))*smoothstep(-.34,.02,u.y-c.y+.22)*(1.-.55*smoothstep(.1,.45,u.y-c.y)),0.,.93)); } gl_FragColor=vec4(col,1.);
        ${ldr ? '' : '#include <tonemapping_fragment>\n#include <colorspace_fragment>'}
        gl_FragColor.rgb+=(h(gl_FragCoord.xy+fract(tm)*97.)-.5)/150.; }`, { toneMapped: !ldr });
    // Corners, wheel arches and the foot of every wall get less skylight than open ground: measured from the depth picture, at half size.
    this.occ = M({ d: { value: null }, pi: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, foc: { value: 1 } }, `varying vec2 u; uniform highp sampler2D d; uniform mat4 pi; uniform vec2 px; uniform float foc;
      vec3 at(vec2 q){ vec2 sz=vec2(textureSize(d,0)); q=(floor(q*sz+.01)+.5)/sz; vec4 p=pi*vec4(q*2.-1.,texture2D(d,q).r*2.-1.,1.); return p.xyz/p.w; }
      void main(){ vec3 p=at(u); if(-p.z>170.||-p.z<.47){ gl_FragColor=vec4(1.); return; } vec3 a=at(u+vec2(px.x,0.))-p, b=p-at(u-vec2(px.x,0.)), c=at(u+vec2(0.,px.y))-p, e=p-at(u-vec2(0.,px.y)); vec3 n=cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e); float nl=length(n); if(!(nl>1e-12)){ gl_FragColor=vec4(1.,fract(-p.z/170.),0.,1.); return; } n/=nl;
        float R=.9+min(-p.z*.035,2.2), rs=min(R*foc/-p.z,.16), o=0.; vec2 c4=mod(floor(gl_FragCoord.xy),4.); float j=fract((c4.x*4.+c4.y)*.4375+.03125+c4.x*.0625);
        for(int i=0;i<9;i++){ float k=(float(i)+j)/9., g=(float(i)+j)*2.39996; vec3 v=at(u+vec2(cos(g)*px.x/px.y,sin(g))*rs*k)-p; float l=dot(v,v); o+=max(0.,dot(v,n)-.012*-p.z*.12-.02)/(l+.04)*smoothstep(R*R*1.6,0.,l)*(.6+R*.7); }
        float torn=max(min(abs(a.z),abs(b.z)),min(abs(c.z),abs(e.z)))/(.1-p.z*.02); gl_FragColor=vec4(mix(clamp(1.-o*.30,.25,1.),1.,max(smoothstep(110.,170.,-p.z),smoothstep(.8,2.2,torn))),fract(-p.z/170.),0.,1.); }`, { toneMapped: false });
    // Averages one full tile of that pass's dither, never across an edge, so the picture itself only needs a single soft look-up.
    this.even = M({ t: { value: null }, px: { value: new THREE.Vector2() } }, 'varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec2 z0=texture2D(t,u).rg, z1=texture2D(t,u+px*vec2(.5,.5)).rg, z2=texture2D(t,u+px*vec2(-1.5,.5)).rg, z3=texture2D(t,u+px*vec2(.5,-1.5)).rg, z4=texture2D(t,u+px*vec2(-1.5,-1.5)).rg; vec4 w=1.-smoothstep(.004,.02,abs(vec4(z1.g,z2.g,z3.g,z4.g)-z0.g)); gl_FragColor=vec4((z0.r*.02+dot(w,vec4(z1.r,z2.r,z3.r,z4.r)))/(.02+dot(w,vec4(1.))),z0.g,0.,1.); }', { toneMapped: false });
    // A film camera's lens and shutter. Whatever is off the plane of focus spreads into a disc, and the ground streaks by as the camera swings, while cars that move with it stay sharp.
    this.film = M({ t: { value: null }, d: { value: null }, pi: { value: new THREE.Matrix4() }, was: { value: new THREE.Matrix4() }, ca: { value: new THREE.Vector3() }, cb: { value: new THREE.Vector3() }, cr: { value: 0 }, near: { value: 0 }, foc: { value: 20 }, F: { value: 0 }, asp: { value: 2 }, sh: { value: 0 } }, `varying vec2 u; uniform sampler2D t; uniform highp sampler2D d; uniform highp mat4 pi,was; uniform vec3 ca,cb; uniform float cr,near; uniform float foc,F,asp,sh;
      highp vec3 at(vec2 q){ highp vec4 p=pi*vec4(q*2.-1.,texture2D(d,q).r*2.-1.,1.); return p.xyz/p.w; } float disc(float z){ return min(.013,F*abs(z-foc)/max(z,.3)); }
      void main(){ highp vec3 p=at(u); float z=-p.z, c0=disc(z), big=c0; highp vec4 w=was*vec4(p,1.); vec3 cd=cb-ca, ce=p-ca; float own=max(step(length(ce-cd*clamp(dot(ce,cd)/max(dot(cd,cd),1e-4),0.,1.)),cr),step(z,near)); vec2 v=(u-(w.xy/w.w*.5+.5))*sh; float l=length(v); v*=min(1.,.05/max(l,1e-5)); if(z>6000.||own>.5) v=vec2(0.);
        vec4 mid=texture2D(t,u); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 sum=mid.rgb*.6; float n=.6; if(c0+length(v)>.0006) for(int i=0;i<20;i++){ float k=(float(i)+.5)/20., r=sqrt(k), g=(float(i)+j)*2.39996; vec2 q=u+vec2(cos(g)/asp,sin(g))*r*c0+v*(fract(k*7.+j)-.5); float zs=-at(q).z, cs=disc(zs), a=zs>z-.6-z*.02?1.:smoothstep(0.,.7,cs/max(c0*r,.0008))*step(.0009,cs); vec3 s=min(texture2D(t,q).rgb,vec3(6.)); a*=1.+dot(s,vec3(.2)); sum+=s*a; n+=a; } gl_FragColor=vec4(sum/n,mid.a); }`, { toneMapped: false }); this.pv = new THREE.Matrix4(); this.m1 = new THREE.Matrix4(); this.pc = [];
    // Wet tarmac mirrors what stands on it. The ray is followed through the depth picture; where it finds nothing, it takes the sky at the top of the frame.
    this.refl = M({ d: { value: null }, t: { value: null }, b: { value: null }, pi: { value: new THREE.Matrix4() }, pm: { value: new THREE.Matrix4() }, up: { value: new THREE.Vector3(0, 1, 0) }, sky: { value: new THREE.Color() }, tm: { value: 0 }, ldr: { value: 0 } }, `varying vec2 u; uniform highp sampler2D d; uniform sampler2D t,b; uniform mat4 pi,pm; uniform vec3 up,sky; uniform float tm,ldr;
      vec3 at(vec2 q){ vec4 p=pi*vec4(q*2.-1.,texture2D(d,q).r*2.-1.,1.); return p.xyz/p.w; }
      void main(){ float a=1.-texture2D(t,u).a; if(a<.004){ gl_FragColor=vec4(0.); return; } vec3 p=at(u); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), j2=fract(j*7.31+tm*.0);
        float z=-p.z; vec3 n=normalize(up+vec3((j-.5)*.030,0.,(j2-.5)*.012)*smoothstep(90.,6.,z)), v=normalize(p), r=reflect(v,n); if(r.z>-.02){ r.z=-.02; } float st=.40+z*.060, l=st*(.3+j); vec2 hit=vec2(-1.); vec2 q=u; float prev=0.;
        for(int i=0;i<11;i++){ vec3 s=p+r*l; vec4 c=pm*vec4(s,1.); q=c.xy/c.w*.5+.5; if(q.y>1.||q.x<0.||q.x>1.) break; float dz=at(q).z-s.z; if(dz>0.){ if(dz<st*2.6+z*.03){ float lo=prev, hi=l; for(int k=0;k<3;k++){ float m=(lo+hi)*.5; vec3 e=p+r*m; vec4 w=pm*vec4(e,1.); vec2 y=w.xy/w.w*.5+.5; if(at(y).z>e.z) hi=m; else lo=m; q=y; } hit=q; } break; } prev=l; st*=1.46; l+=st; }
        vec3 c; if(hit.x>=0.){ float far=clamp(length(hit-u)*2.2,0.,1.); c=mix(texture2D(t,hit).rgb,texture2D(b,hit).rgb*mix(1.,0.,ldr)+texture2D(t,hit).rgb*ldr,far*.5); float ed=smoothstep(0.,.06,min(hit.x,1.-hit.x)); c=mix(sky,c,ed); } else c=mix(sky,texture2D(t,vec2(clamp(q.x,.02,.98),.985)).rgb,.35);
        gl_FragColor=vec4(min(c,vec3(12.)),1.); }`, { toneMapped: false });
    this.dropM = M({ asp: { value: 2 }, tm: { value: 0 }, flow: { value: 0 } }, `varying vec2 u; uniform float asp,tm,flow; ${DROPS} void main(){ vec3 d=drops(u,asp,tm,flow); gl_FragColor=vec4(clamp(d.xy/.08+.50196,0.,1.),d.z,1.); }`, { toneMapped: false });
    this.mixes = [mix(false), mix(true)]; this.mix = this.mixes[0];
    // Inside the helmet: the soft edge of the visor opening, a few specks far too close to focus on, and the glare they catch when facing the sun.
    const specks = (() => { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const x = cv.getContext('2d'); let a = 7; const r = () => (a = a * 16807 % 2147483647) / 2147483647; x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 512); x.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i++) { const X = r() * 1024, Y = r() * 512, R = 2 + r() ** 3 * 15, g = x.createRadialGradient(X, Y, 0, X, Y, R), v = 40 + r() * 120 | 0; g.addColorStop(0, `rgb(${v},${v},${v})`); g.addColorStop(.7, `rgb(${v * .8 | 0},${v * .8 | 0},${v * .8 | 0})`); g.addColorStop(1, '#000'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, R, 0, 7); x.fill(); }
      x.lineCap = 'round'; for (let i = 0; i < 10; i++) { const X = r() * 1024, Y = r() * 512, q = r() * 3 - .6, L = 20 + r() * 130; x.strokeStyle = `rgba(255,255,255,${.04 + r() * .1})`; x.lineWidth = .7 + r() * 1.4; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + Math.cos(q) * L * .5 + 5, Y + Math.sin(q) * L * .5, X + Math.cos(q) * L, Y + Math.sin(q) * L); x.stroke(); }
      const t = new THREE.CanvasTexture(cv); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; })();
    this.visor = M({ t: { value: specks }, asp: { value: 2 }, glare: { value: 0 }, off: { value: new THREE.Vector2() }, tm: { value: 0 }, dt: { value: null }, drop: { value: 0 } }, `varying vec2 u; uniform sampler2D t; uniform float asp,glare,tm,drop; uniform vec2 off; ${DROP}
      void main(){ vec2 q=u+off, p=vec2((q.x-.5)*2.,(q.y-.47)*2.); float e=pow(pow(abs(p.x)/1.13,4.)+pow(abs(p.y)/(p.y>0.?1.2:1.3),4.),.25);
        float edge=0., rim=0.; float s=texture2D(t,q).r;
        float veil2=(.016+glare*.055)*(1.-.45*u.y)+glare*.10*exp(-dot(vec2((u.x-.5)*1.3,u.y-1.15),vec2((u.x-.5)*1.3,u.y-1.15))*2.4); vec3 c=vec3(.55,.6,.68)*rim*.05+vec3(1.,.95,.86)*veil2+vec3(1.,.93,.82)*s*(.05+glare*.32); float a=edge*.94+s*.035; if(drop>.01){ vec3 dr=drops(u); float hi=smoothstep(.012,.034,dr.y)*dr.z, lo=smoothstep(.012,.036,-dr.y)*dr.z; c+=vec3(.80,.86,.92)*lo*.10*drop; a+=hi*.14*drop+lo*.03*drop; } gl_FragColor=vec4(c*(1.-edge),clamp(a+veil2*.55,0.,1.)); }`, { transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    this.set('high');
  }
  set(name) { this.tier = TIERS[name]; this.name = name; this.mix = this.mixes[this.tier.hdr ? 0 : 1]; if (this.sun) this.shadow(); this.resize(this.w, this.h); this.onTier?.(this.tier); }
  /** A colour buffer: linear and unclipped, or finished picture values. */
  target(w, h, samples = 0) { const hdr = this.tier.hdr, t = new THREE.WebGLRenderTarget(w, h, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, samples }); if (!hdr) { t.isXRRenderTarget = true; t.texture.colorSpace = THREE.SRGBColorSpace; t.texture.internalFormat = 'RGBA8'; } return t; }
  shadow() { const s = this.sun.shadow; s.mapSize.set(this.tier.shadow, this.tier.shadow); s.map?.dispose(); s.map = null; }
  resize(w, h) {
    this.w = w; this.h = h; const t = this.tier, d = this.px = Math.min(devicePixelRatio || 1, t.dpr * this.scale); this.r.setPixelRatio(d); this.r.setSize(w, h, false);
    const W = Math.max(2, Math.round(w * d)), H = Math.max(2, Math.round(h * d)); this.rt?.dispose(); this.b1?.dispose(); this.b2?.dispose(); this.c1?.dispose(); this.c2?.dispose(); this.ao?.dispose(); this.ao2?.dispose(); this.ln?.dispose(); this.ln = null; this.rf?.dispose(); this.dr?.dispose(); this.rf = this.dr = null; this.rt?.depthTexture?.dispose(); this.rt = this.ao = null;
    if (t.post) { this.rt = this.target(W, H, t.msaa); this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); this.ao = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { depthBuffer: false }); this.ao2 = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { depthBuffer: false }); if (NOW.wet) { const k = t.hdr ? 2 : 2.6; this.rf = this.target(Math.round(W / k), Math.round(H / k)); this.dr = new THREE.WebGLRenderTarget(Math.round(W / 1.6), Math.round(H / 1.6), { depthBuffer: false }); } } this.b1 = this.b2 = null;
    if (t.post) { const o = { type: t.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false }; this.down.uniforms.lo.value.set(...(t.hdr ? [1, 2.4] : NOW.look.night ? [.80, 1.0] : [.95, 1.01])); this.b1 = new THREE.WebGLRenderTarget(W >> 2, H >> 2, o); this.b2 = new THREE.WebGLRenderTarget(W >> 4, H >> 4, o); this.c1 = new THREE.WebGLRenderTarget(W >> 2, H >> 2, o); this.c2 = new THREE.WebGLRenderTarget(W >> 4, H >> 4, o); }
    this.aspect = w / h;
  }
  /** Gives back the memory of every picture behind the picture. They return by themselves when the road is drawn again. */
  rest() { for (const t of [this.rt, this.b1, this.b2, this.c1, this.c2, this.ao, this.ao2, this.ln, this.rf, this.dr]) t?.dispose(); if (this.sun) { this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  /** Blurs a small picture in place, first across, then down. */
  soften(a, b) { const u = this.gauss.uniforms; u.t.value = a.texture; u.px.value.set(1 / a.width, 0); this.pass(this.gauss, b); u.t.value = b.texture; u.px.value.set(0, 1 / a.height); this.pass(this.gauss, a); }
  /** The shutter: the ground streaks by as the camera moves, while the bike that moves with it stays sharp.
      o.bike: { a, b, r } a capsule round the own bike. o.focus, o.f: lens, for film cameras only. */
  shoot(o) {
    const { cam, rt, film, m1 } = this, dt = Math.max(.008, o.dt || .016), U = film.uniforms;
    const vp = m1.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).clone();
    if (o.cut || !this.shotAt || this.frame - this.shotAt > 2) this.pv.copy(vp);
    this.shotAt = this.frame; this.ln ??= this.target(rt.width, rt.height);
    U.t.value = rt.texture; U.d.value = rt.depthTexture; U.pi.value.copy(cam.projectionMatrixInverse);
    U.was.value.multiplyMatrices(this.pv, cam.matrixWorld); U.asp.value = this.aspect;
    U.foc.value = o.focus || 10; U.F.value = o.f ? this.lens(o) : 0; U.near.value = o.own || 0;
    U.sh.value = Math.min(1, (o.shutter ?? .008) / dt);
    if (o.bike) { U.ca.value.copy(o.bike.a).applyMatrix4(cam.matrixWorldInverse); U.cb.value.copy(o.bike.b).applyMatrix4(cam.matrixWorldInverse); U.cr.value = o.bike.r; } else U.cr.value = 0;
    this.pass(film, this.ln); this.pv.copy(vp);
  }
  lens(o) { const mm = .012 / Math.tan(this.cam.fov * Math.PI / 360); return mm * mm / o.f / Math.max(1, (o.focus || 10) - mm) / .024 * 1.5; }
  /** Looks round once and draws. shot: { p, q, fov, near } where the eye is. o: { v, yaw, dt, blur, bike, own, day, flash, mist, cut }. */
  draw(shot, o) {
    WET.value.x = NOW.now; const { r, scene, cam } = this; this.frame++; r.info.reset();
    // The eye opens up in the dark and is dazzled coming back out.
    const to = o.day ?? 1, now = this.eye ?? 1; this.eye = now + (to - now) * (this.warm ? 1 : Math.min(1, (o.dt || .016) * (to > now ? 1.9 : 1.3)));
    r.toneMappingExposure = NOW.look.exp * (NOW.look.night ? 1 + .12 * (1 - this.eye) : 1 + .75 * (1 - this.eye)) * (1 + (o.flash || 0) * (NOW.look.night ? 2.2 : 1.1));
    cam.fov = shot.fov; cam.near = shot.near || .3; cam.aspect = this.aspect; cam.position.copy(shot.p); cam.quaternion.copy(shot.q);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.onAim?.(cam, o.at || shot.p);
    r.shadowMap.autoUpdate = this.warm || !this.lazy || this.frame % 2 === 0;
    if (!this.rt) { r.setRenderTarget(null); r.clear(); r.render(scene, cam); return; }
    if (this.halo) this.halo.uniforms.uK.value = this.rt.height / 2 / Math.tan(cam.fov * Math.PI / 360) * .5;
    r.setRenderTarget(this.rt); const a = r.getClearAlpha(); r.getClearColor(BACK); r.setClearColor(0, 0); r.clear(); r.setClearColor(BACK, a); r.render(scene, cam);
    this.crevices(); this.glow(); const wet = this.rf && (NOW.now > .03 || this.warm); if (wet) this.mirror();
    const blur = o.blur && this.tier.shutter !== false; if (blur) this.shoot(o); this.finish(o, blur, wet);
  }
  /** Less skylight in corners, under the bike and at the foot of walls. */
  crevices() {
    const o = this.occ.uniforms, { cam } = this; o.d.value = this.rt.depthTexture; o.pi.value.copy(cam.projectionMatrixInverse);
    o.px.value.set(1 / this.ao.width, 1 / this.ao.height); o.foc.value = .5 / Math.tan(cam.fov * Math.PI / 360); this.pass(this.occ, this.ao);
    const e = this.even.uniforms; e.t.value = this.ao.texture; e.px.value.copy(o.px.value); this.pass(this.even, this.ao2);
  }
  glow() {
    if (!this.b1) return; const u = this.down.uniforms;
    u.t.value = this.rt.texture; u.px.value.set(.7 / this.b1.width, .7 / this.b1.height); u.k.value = 1; this.pass(this.down, this.b1);
    u.t.value = this.b1.texture; u.px.value.set(.5 / this.b2.width, .5 / this.b2.height); u.k.value = 0; this.pass(this.down, this.b2);
    this.soften(this.b2, this.c2); this.soften(this.b1, this.c1);
  }
  mirror() {
    const o = this.refl.uniforms, { cam, tier } = this, L = NOW.look, e = L.night ? .30 : .92; o.d.value = this.rt.depthTexture; o.t.value = this.rt.texture; o.b.value = this.b1.texture;
    o.pi.value.copy(cam.projectionMatrixInverse); o.pm.value.copy(cam.projectionMatrix); o.up.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse); o.ldr.value = tier.hdr ? 0 : 1;
    o.sky.value.setRGB(L.haze[0] * e, L.haze[1] * e, L.haze[2] * e); if (!tier.hdr) o.sky.value.multiplyScalar(L.night ? 1.2 : .9); this.pass(this.refl, this.rf);
  }
  finish(o, blurred, wet) {
    const u = this.mix.uniforms, { cam, tier, r } = this, L = NOW.look, t = performance.now() / 1000 % 100;
    u.t.value = (blurred ? this.ln : this.rt).texture; u.b1.value = this.b1?.texture ?? null; u.b2.value = this.b2?.texture ?? null;
    u.bloom.value = L.night ? tier.hdr ? .20 : .22 : tier.hdr ? .24 : .07; u.rf.value = this.rf?.texture ?? null; u.wet.value = wet ? 1 : 0; u.asp.value = this.aspect; u.mist.value = 0; u.drop.value = 0; u.blur.value = 0;
    u.ao.value = this.ao2.texture; u.apx.value.set(1 / this.ao.width, 1 / this.ao.height); u.aon.value = 1; u.tm.value = t;
    const sunny = L.night || L.dull ? 0 : 1 - Math.min(1, +L.rain || 0), s = -Math.sin(o.yaw) * SUN.x - Math.cos(o.yaw) * SUN.z; u.veil.value = Math.max(0, s) ** 2 * .05 * sunny;
    // Warm air over dry tarmac bends the light far down the road.
    const hot = L.night || L.dull || NOW.fall > 0 ? 0 : (.45 + .55 * (L.clear ?? 0)) * (1 - Math.min(1, NOW.now * 4)); u.heat.value = this.noise && Math.abs(o.roll || 0) < .12 ? hot * .5 : 0;
    if (u.heat.value > .01) { u.nz.value = this.noise; const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, q = this.s.set(cam.position.x - e[8] / l * 900, cam.position.y - 5, cam.position.z - e[10] / l * 900).project(cam); u.hz.value = q.y * .5 + .5; }
    r.setRenderTarget(null); r.clear(); this.pass(this.mix, null);
  }
}

/** Tyre smoke and gravel dust. */
export class Smoke {
  constructor(scene, n = 140) {
    this.n = n; this.i = 0; this.d = Array.from({ length: n }, () => ({ t: 9, L: 1, x: 0, y: 0, z: 0, u: 0, w: 0, v: 0, s: 1 })); const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 400 } }, vertexShader: 'attribute vec4 a; varying vec4 vA; uniform float k; void main(){ vA=a; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(k*.42,k*a.x/max(.3,-p.z)); }', fragmentShader: 'varying vec4 vA; void main(){ vec2 q=gl_PointCoord-.5; float d=1.-smoothstep(.05,.5,length(q)); if(vA.y*d<.004) discard; gl_FragColor=vec4(mix(vec3(.62,.64,.67),vec3(.46,.36,.24),vA.z),d*vA.y);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    this.p = new THREE.Points(g, m); this.p.frustumCulled = false; this.p.renderOrder = 6; this.p.layers.enable(MIRROR); scene.add(this.p);
  }
  emit(x, y, z, u, w, dust, s) { const o = this.d[this.i = (this.i + 1) % this.n]; Object.assign(o, { t: 0, L: dust ? 1.3 : 1.7, x, y, z, u: u + (Math.random() - .5) * 2, w: w + (Math.random() - .5) * 2, v: .7 + Math.random(), dust, s }); }
  update(dt, h) { const P = this.g.attributes.position, A = this.g.attributes.a; this.p.material.uniforms.k.value = h; this.d.forEach((o, i) => { o.t += dt; const q = o.t / o.L; if (q < 1) { o.x += o.u * dt; o.z += o.w * dt; o.y += o.v * dt; o.u *= .97; o.w *= .97; P.setXYZ(i, o.x, o.y, o.z); A.setXYZW(i, o.s * (.5 + q * 3), .42 * (1 - q) * (1 - q), o.dust ? 1 : 0, 0); } else A.setXYZW(i, 0, 0, 0, 0); }); P.needsUpdate = A.needsUpdate = true; }
}
