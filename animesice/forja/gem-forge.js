// gem-forge.js — animação de fabricação de gemas (GOLD, INK, HOLO, PRISMA)
// Única dependência: three
import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* Configuração por gema — ajuste cores e intensidade aqui             */
/* ------------------------------------------------------------------ */
export const GEM_TYPES = {
  gold: {
    id: 0, name: 'GOLD', power: 0.85,
    accent: '#ffc94a', bgIn: '#4a2c06', bgOut: '#070401',
    palette: ['#fff3c4', '#ffd45e', '#f0a21c', '#b86a08'],
    outline: [[-0.62,1.25],[-0.98,0.86],[-0.98,-0.86],[-0.62,-1.25],[0.62,-1.25],[0.98,-0.86],[0.98,0.86],[0.62,1.25]],
    depth: 0.52,
  },
  ink: {
    id: 1, name: 'INK', power: 0.95,
    accent: '#e8ecf4', bgIn: '#767c8c', bgOut: '#050507',
    palette: ['#000000', '#0b0c10', '#22242c', '#ffffff'],
    outline: [[0,1.65],[-0.55,0.82],[-0.66,0.1],[-0.52,-0.85],[0,-1.65],[0.42,-0.9],[0.62,0.05],[0.55,0.85]],
    depth: 0.46,
  },
  holo: {
    id: 2, name: 'HOLO', power: 1.1,
    accent: '#ff9be8', bgIn: '#33204f', bgOut: '#05030d',
    palette: ['#ff5f6d', '#ffe66d', '#5cffb0', '#59c8ff', '#c77dff'],
    outline: [[0.25,1.55],[-0.5,0.92],[-0.82,0.12],[-0.6,-0.8],[0.05,-1.55],[0.55,-0.72],[0.8,0.05],[0.5,0.9]],
    depth: 0.5,
  },
  prisma: {
    id: 3, name: 'PRISMA', power: 1.3,
    accent: '#8fe6ff', bgIn: '#14265e', bgOut: '#02030c',
    palette: ['#ffffff', '#8ff4ff', '#57a6ff', '#8f6bff', '#e58bff'],
    outline: [[0,1.7],[-0.5,0.85],[-1.0,0],[-0.5,-0.85],[0,-1.7],[0.5,-0.85],[1.0,0],[0.5,0.85]],
    depth: 0.55,
  },
};

// Linha do tempo (segundos)
const T = { gather: 0.35, assemble: 2.1, charge: 3.9, burst: 5.25, ui: 6.1 };

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const span = (t, a, b) => clamp01((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const backOut = (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
// Os shaders escrevem direto em sRGB, então guardamos a cor sem conversão
const raw = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* Shaders                                                             */
/* ------------------------------------------------------------------ */
const NOISE = /* glsl */ `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
vec3 hue(float h){ return clamp(abs(fract(h + vec3(0.0, 2.0/3.0, 1.0/3.0))*6.0 - 3.0) - 1.0, 0.0, 1.0); }
`;

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
`;

const BG_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BG_FRAG = /* glsl */ `
uniform float uTime, uAspect, uEnergy, uReveal, uType, uFade;
uniform vec3 uIn, uOut, uAccent;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float r = length(p), a = atan(p.y, p.x);
  float glow = exp(-r * r * mix(9.0, 5.0, uReveal));
  vec3 col = mix(uOut, uIn, glow * (0.35 + 0.45*uEnergy + 0.45*uReveal));
  col += (fbm(p*3.0 + vec2(uTime*0.07, -uTime*0.05)) - 0.5) * 0.07;

  // raios giratórios
  float rays = pow(0.5 + 0.5*sin(a*12.0 + uTime*0.5 + sin(a*5.0 - uTime*0.3)*2.0), 5.0);
  rays += 0.6 * pow(0.5 + 0.5*sin(a*23.0 - uTime*0.8), 9.0);
  rays *= smoothstep(0.04, 0.2, r) * exp(-r*2.6) * (uEnergy*0.25 + uReveal*0.75);
  vec3 rc = uAccent;
  if (uType > 2.5)      rc = mix(vec3(1.0), hue(a/6.2831*2.0 + r*0.8 - uTime*0.08), 0.8);
  else if (uType > 1.5) rc = mix(vec3(1.0), hue(r*1.4 - uTime*0.18 + a*0.15915), 0.7);
  col += rc * rays * (uType > 0.5 && uType < 1.5 ? 0.45 : 0.75);

  col *= 1.0 - 0.45 * smoothstep(0.35, 1.1, r);
  gl_FragColor = vec4(col, uFade);
}
`;

const CIRCLE_FRAG = /* glsl */ `
uniform float uTime, uAlpha, uType;
uniform vec3 uColor;
varying vec2 vUv;
${NOISE}
float ring(float r, float at, float w){ return smoothstep(w, 0.0, abs(r-at)); }
void main(){
  vec2 p = vUv*2.0 - 1.0; float r = length(p), a = atan(p.y,p.x);
  float v = ring(r,0.96,0.012) + ring(r,0.88,0.006) + ring(r,0.55,0.008) + ring(r,0.28,0.005);
  v += step(0.55, sin((a + uTime*0.4)*36.0)) * step(0.89,r) * step(r,0.95) * 0.7;
  // runas desenhadas com traços finos
  float gx = fract((a - uTime*0.25)/6.2831)*30.0;
  float id = floor(gx);
  vec2 g = vec2((fract(gx)-0.5)*2.0, (r-0.745)/0.065);
  if (abs(g.y) < 1.0 && abs(g.x) < 0.7) {
    float rune = 0.0;
    float sx = hash(vec2(id,1.0)) > 0.5 ? -0.35 : 0.0;
    rune += smoothstep(0.13, 0.04, abs(g.x - sx)) * step(abs(g.y),0.85);
    for (int j=0;j<3;j++){
      float h = hash(vec2(id, float(j)+2.0));
      float yy = -0.6 + float(j)*0.6;
      float slope = (floor(hash(vec2(id, float(j)+7.0))*3.0)-1.0)*0.7;
      float inX = step(sx, g.x) * step(g.x, sx + 0.7);
      rune += step(0.38,h) * inX * smoothstep(0.2, 0.06, abs(g.y - yy - (g.x-sx)*slope));
    }
    v += clamp(rune,0.0,1.0)*0.6;
  }
  // estrela de duas triangulações
  for (int i=0;i<6;i++){
    float an = float(i)*1.0472 + uTime*0.3;
    vec2 n = vec2(cos(an), sin(an));
    v += smoothstep(0.007, 0.0, abs(dot(p,n) - 0.275)) * step(r, 0.55) * 0.8;
  }
  v += exp(-r*r*5.0)*0.35;
  vec3 c = uType > 1.5 ? mix(uColor, hue(a/6.2831 + uTime*0.1), 0.65) : uColor;
  gl_FragColor = vec4(c, clamp(v,0.0,1.0) * uAlpha);
}
`;

const GEM_VERT = /* glsl */ `
attribute vec3 aBary;
varying vec3 vN, vView, vLocal, vBary;
void main(){
  vBary = aBary;
  vLocal = position;
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const GEM_FRAG = /* glsl */ `
uniform float uTime, uType, uGlow, uLock, uAlpha, uSeed;
uniform vec3 uAccent;
varying vec3 vN, vView, vLocal, vBary;
${NOISE}
void main(){
  vec3 n = normalize(vN), v = normalize(vView);
  vec3 R = reflect(-v, n);
  float fres = pow(1.0 - abs(dot(n,v)), 2.5);
  float l = 0.5 + 0.5*dot(R, normalize(vec3(-0.4, 0.7, 0.6)));
  float band = pow(0.5 + 0.5*sin(R.x*7.0 + R.y*5.0 + uSeed*6.0 + vLocal.y*3.0), 6.0);
  float k = clamp(l*0.75 + uSeed*0.35 - 0.1, 0.0, 1.0);
  vec3 col;
  if (uType < 0.5) {
    col = mix(vec3(0.24,0.10,0.0), vec3(0.88,0.55,0.07), smoothstep(0.0,0.65,k));
    col = mix(col, vec3(1.0,0.91,0.55), smoothstep(0.65,1.0,k));
    col += vec3(1.0,0.85,0.5) * band * 0.45;
  } else if (uType < 1.5) {
    col = mix(vec3(0.008,0.009,0.014), vec3(0.2,0.21,0.26), smoothstep(0.45,1.0,k));
    col += vec3(0.9,0.93,1.0) * (band*0.55*smoothstep(0.35,0.8,k) + fres*0.55);
  } else if (uType < 2.5) {
    float h = uSeed*0.8 + vLocal.y*0.28 + vLocal.x*0.2 + R.x*0.35 + uTime*0.12;
    col = mix(hue(h), vec3(1.0), 0.18 + 0.45*k*k);
    col += band*0.35;
  } else {
    float h = 0.5 + 0.28*(0.5+0.5*sin(uSeed*9.0 + R.y*3.0 + uTime*0.6));
    col = mix(vec3(0.05,0.09,0.38), hue(h)*0.85 + vec3(0.08,0.22,0.3), k);
    col = mix(col, vec3(0.92,0.99,1.0), smoothstep(0.72,1.0,k));
    col += hue(R.x*0.9 + vLocal.y*0.3) * band * 0.45;
  }
  // arestas
  float e = min(min(vBary.x, vBary.y), vBary.z);
  float edge = 1.0 - smoothstep(0.0, fwidth(e)*1.6 + 0.004, e);
  col += mix(uAccent, vec3(1.0), 0.5) * edge * (0.28 + uGlow*1.6 + uLock);
  col += uAccent * (fres*0.4 + uGlow*0.35) + vec3(uLock*0.35 + uGlow*uGlow*0.35);
  gl_FragColor = vec4(col, uAlpha);
}
`;

const PART_VERT = /* glsl */ `
attribute vec4 aSeed;
attribute vec3 aColor;
uniform float uTime, uMode, uType, uPx, uStart, uAmount, uSize;
varying vec3 vColor;
varying float vA, vRot;
void main(){
  vColor = aColor; vRot = aSeed.w*6.2831 + uTime*(aSeed.x-0.5)*3.0;
  vec3 p; float size = uSize * (0.35 + aSeed.y*aSeed.y*1.4); float a = 0.0;
  float an = aSeed.x*6.2831;
  if (uMode < 0.5) {            // vórtice: energia sugada para o centro
    float k = fract(aSeed.z + uTime*(0.28 + aSeed.y*0.25));
    float rad = mix(5.2, 0.15, k*k);
    float th = an + k*5.0 + uTime*0.4;
    p = vec3(cos(th)*rad, (aSeed.w-0.5)*3.6*(1.0-k), sin(th)*rad*0.6);
    a = sin(k*3.1416) * uAmount;
  } else if (uMode < 1.5) {     // explosão
    float tt = uTime - uStart;
    float z = aSeed.z*2.0 - 1.0;
    vec3 d = vec3(cos(an)*sqrt(1.0-z*z), sin(an)*sqrt(1.0-z*z), z*0.5);
    float sp = 2.5 + aSeed.w*aSeed.w*9.0;
    p = d * sp * (1.0 - exp(-2.4*tt)) / 2.4 * 1.7;
    p.y += (uType < 0.5 ? -0.55 : uType < 1.5 ? -0.8 : -0.12) * tt*tt;
    float life = 0.9 + aSeed.y*1.8;
    a = tt < 0.0 ? 0.0 : clamp(1.0 - tt/life, 0.0, 1.0);
  } else {                      // ambiente após a revelação
    float tt = uTime - uStart;
    float dir = uType < 0.5 ? -1.0 : 1.0;
    float k = fract(aSeed.z + dir*uTime*(0.035 + aSeed.y*0.06));
    p = vec3((aSeed.x-0.5)*7.5 + sin(uTime*0.7 + an)*0.18, (k-0.5)*7.0, (aSeed.w-0.5)*3.0 - 0.6);
    float tw = 0.45 + 0.55*pow(0.5+0.5*sin(uTime*(2.0+aSeed.y*4.0) + an*3.0), 3.0);
    a = clamp(tt, 0.0, 1.0) * sin(k*3.1416) * tw * smoothstep(0.7, 2.1, length(p.xy*vec2(1.0,0.65)));
  }
  vA = a;
  vec4 mv = modelViewMatrix * vec4(p,1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = size * uPx / max(0.5, -mv.z);
}
`;

const PART_FRAG = /* glsl */ `
uniform float uShape;
varying vec3 vColor;
varying float vA, vRot;
void main(){
  vec2 p = gl_PointCoord*2.0 - 1.0;
  float c = cos(vRot), s = sin(vRot);
  float m;
  if (uShape < 0.5) {         // brilho em estrela
    float d = length(p);
    m = exp(-d*d*9.0) + max(0.0, 1.0 - abs(p.x)*14.0)*max(0.0,1.0-abs(p.y)) + max(0.0, 1.0 - abs(p.y)*14.0)*max(0.0,1.0-abs(p.x));
  } else if (uShape < 1.5) {  // gota de tinta
    float a = atan(p.y,p.x);
    float d = length(p) * (1.0 + 0.28*sin(a*3.0 + vRot*2.0) + 0.14*sin(a*7.0 - vRot));
    m = smoothstep(0.75, 0.55, d);
  } else {                    // lasca de cristal
    vec2 q = mat2(c,-s,s,c)*p;
    m = smoothstep(0.08, 0.0, abs(q.x)*2.0 + abs(q.y) - 0.8);
  }
  gl_FragColor = vec4(vColor, clamp(m,0.0,1.0)*vA);
}
`;

const ART_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime, uType, uWhite, uAlpha, uShine, uTilt;
varying vec2 vUv;
${NOISE}
void main(){
  vec4 t = texture2D(uMap, vUv);
  vec3 col = t.rgb;
  if (uType > 2.5) {          // PRISMA: dispersão de luz nas bordas
    float o = 0.004 + 0.003*sin(uTime*2.0);
    col.r = mix(col.r, texture2D(uMap, vUv + vec2(o,0)).r, 0.7);
    col.b = mix(col.b, texture2D(uMap, vUv - vec2(o,0)).b, 0.7);
    col += hue(vUv.y*1.5 - uTime*0.2 + uTilt) * pow(0.5+0.5*sin((vUv.x - vUv.y)*18.0 + uTime*1.6), 8.0) * 0.28;
  } else if (uType > 1.5) {   // HOLO: película holográfica
    vec3 foil = hue(vUv.x*0.9 + vUv.y*0.7 + uTime*0.16 + uTilt + fbm(vUv*5.0)*0.35);
    col = mix(col, 1.0 - (1.0-col)*(1.0-foil), 0.32);
  }
  float d = vUv.x*0.65 + vUv.y*0.35;
  float shine = smoothstep(0.09, 0.0, abs(d - uShine)) + 0.5*smoothstep(0.025, 0.0, abs(d - uShine + 0.15));
  col += vec3(shine*0.65);
  col = mix(col, vec3(1.0), uWhite);
  gl_FragColor = vec4(col, t.a*uAlpha);
}
`;

const AURA_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime, uType, uAlpha;
uniform vec3 uColor;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 uv = (vUv - 0.5)*1.25 + 0.5;
  float s = 0.0;
  for (int ring=1; ring<=4; ring++){
    for (int i=0;i<16;i++){
      float a = (float(i) + float(ring)*0.5)*0.3927;
      vec2 q = uv + vec2(cos(a), sin(a))*float(ring)*0.022;
      if (q.x>0.0 && q.x<1.0 && q.y>0.0 && q.y<1.0) s += texture2D(uMap, q).a;
    }
  }
  s /= 64.0;
  float inside = (uv.x>0.0&&uv.x<1.0&&uv.y>0.0&&uv.y<1.0) ? texture2D(uMap, uv).a : 0.0;
  float pulse = 0.85 + 0.15*sin(uTime*2.4);
  vec3 c = uType > 1.5 ? mix(uColor, hue(atan(vUv.y-0.5, vUv.x-0.5)/6.2831 + uTime*0.15), 0.7) : uColor;
  gl_FragColor = vec4(c, s*(1.0-inside*0.85)*pulse*uAlpha*1.15);
}
`;

const SPLASH_FRAG = /* glsl */ `
uniform float uK, uAlpha;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 p = vUv*2.0 - 1.0; float r = length(p), a = atan(p.y,p.x);
  vec2 d = vec2(cos(a), sin(a));
  float spikes = pow(noise(d*7.0 + 3.0), 3.0)*0.55 + noise(d*2.5)*0.18;
  float edge = uK * (0.34 + spikes) + (fbm(p*9.0)-0.5)*0.12*uK;
  float body = smoothstep(edge + 0.012, edge - 0.012, r) * smoothstep(edge*0.32, edge*0.72, r + (fbm(p*5.0 - uK)-0.5)*0.45);
  float drops = step(0.73, noise(p*15.0)) * step(r, edge*1.35) * step(edge*0.9, r);
  gl_FragColor = vec4(vec3(0.005,0.006,0.01), max(body, drops) * uAlpha * smoothstep(1.0, 0.85, r));
}
`;

const RING_FRAG = /* glsl */ `
uniform float uAlpha, uType;
uniform vec3 uColor;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 p = vUv*2.0 - 1.0; float r = length(p);
  float v = smoothstep(0.09, 0.0, abs(r-0.86)) * 0.55 + smoothstep(0.012, 0.0, abs(r-0.9));
  vec3 c = uType > 1.5 ? hue(atan(p.y,p.x)/6.2831 + r*3.0) * 0.8 + 0.2 : uColor;
  gl_FragColor = vec4(c, v*uAlpha);
}
`;

const GLOW_FRAG = /* glsl */ `
uniform float uAlpha;
uniform vec3 uColor;
varying vec2 vUv;
void main(){
  float r = length(vUv*2.0 - 1.0);
  float v = exp(-r*r*7.0) * smoothstep(1.0, 0.6, r);
  gl_FragColor = vec4(mix(uColor, vec3(1.0), v*v), v*uAlpha);
}
`;

const FLASH_FRAG = /* glsl */ `
uniform float uAlpha;
uniform vec3 uColor;
void main(){ gl_FragColor = vec4(uColor, uAlpha); }
`;

/* ------------------------------------------------------------------ */
/* Geometria: a gema é montada com os próprios fragmentos              */
/* ------------------------------------------------------------------ */
function buildShards(cfg) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const o = cfg.outline, n = o.length, d = cfg.depth, tris = [];
  for (const side of [1, -1]) {
    const mid = (i) => V((o[i][0] + o[(i + 1) % n][0]) / 2, (o[i][1] + o[(i + 1) % n][1]) / 2, 0);
    const outer = (i) => V(o[i % n][0], o[i % n][1], 0);
    const inner = (i) => V(o[i % n][0] * 0.56, o[i % n][1] * 0.64, d * side);
    const top = V(0, 0, d * 1.18 * side);
    for (let i = 0; i < n; i++) {
      const m = mid(i);
      tris.push(
        [outer(i), m, inner(i)],
        [m, inner(i + 1), inner(i)],
        [m, outer(i + 1), inner(i + 1)],
        [inner(i), inner(i + 1), top],
      );
    }
  }
  return tris.map((tri) => {
    const centroid = tri[0].clone().add(tri[1]).add(tri[2]).divideScalar(3);
    const apex = centroid.clone().multiplyScalar(0.4);
    const center = centroid.clone().add(apex.clone().sub(centroid).multiplyScalar(0.25));
    const pos = [], bary = [];
    const face = (a, b, c, isOuter) => {
      // garante normal apontando para fora do fragmento
      const nrm = b.clone().sub(a).cross(c.clone().sub(a));
      const out = a.clone().add(b).add(c).divideScalar(3).sub(center);
      if (nrm.dot(out) < 0) [b, c] = [c, b];
      for (const p of [a, b, c]) pos.push(p.x - center.x, p.y - center.y, p.z - center.z);
      if (isOuter) bary.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
      else bary.push(1, 1, 1, 1, 1, 1, 1, 1, 1); // faces internas sem contorno
    };
    face(tri[0], tri[1], tri[2], true);
    face(tri[0], tri[1], apex, false);
    face(tri[1], tri[2], apex, false);
    face(tri[2], tri[0], apex, false);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aBary', new THREE.Float32BufferAttribute(bary, 3));
    g.computeVertexNormals();
    return { geometry: g, center };
  });
}

/* ------------------------------------------------------------------ */
/* Arte da gema: recorta a sobra transparente e centraliza             */
/* ------------------------------------------------------------------ */
function loadArt(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const w = img.naturalWidth, h = img.naturalHeight;
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const px = ctx.getImageData(0, 0, w, h).data;
        let x0 = w, y0 = h, x1 = 0, y1 = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (px[(y * w + x) * 4 + 3] > 24) {
            x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1);
          }
        }
        if (x1 <= x0) return resolve(null);
        const S = 1024, bw = x1 - x0, bh = y1 - y0, k = (S * 0.9) / Math.max(bw, bh);
        const out = document.createElement('canvas');
        out.width = out.height = S;
        const o = out.getContext('2d');
        o.imageSmoothingQuality = 'high';
        o.drawImage(c, x0, y0, bw, bh, (S - bw * k) / 2, (S - bh * k) / 2, bw * k, bh * k);
        const tex = new THREE.CanvasTexture(out);
        tex.colorSpace = THREE.NoColorSpace;
        tex.anisotropy = 4;
        resolve(tex);
      } catch (err) {
        console.warn('[GemForge] não foi possível processar a imagem (CORS?):', url, err);
        resolve(null);
      }
    };
    img.src = url;
  });
}

/* ------------------------------------------------------------------ */
/* Interface (HTML isolado em Shadow DOM)                              */
/* ------------------------------------------------------------------ */
const UI = `
<style>
:host{all:initial}
.wrap{position:fixed;inset:0;overflow:hidden;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#fff;
  touch-action:none;user-select:none;-webkit-user-select:none;background:#04030a}
canvas{display:block;width:100%;height:100%}
.top,.bottom{position:absolute;left:0;right:0;display:flex;flex-direction:column;align-items:center;gap:10px;pointer-events:none;text-align:center;padding:0 16px}
.top{top:calc(22px + env(safe-area-inset-top))}
.bottom{bottom:calc(30px + env(safe-area-inset-bottom))}
.status{font-size:12px;letter-spacing:.38em;text-transform:uppercase;opacity:.85;text-shadow:0 1px 8px #000;transition:opacity .3s}
.bar{width:min(260px,60vw);height:4px;border-radius:4px;background:#ffffff22;overflow:hidden;transition:opacity .4s}
.bar i{display:block;height:100%;width:100%;transform-origin:left;transform:scaleX(0);background:var(--accent);box-shadow:0 0 12px var(--accent)}
.count{font-size:13px;font-variant-numeric:tabular-nums;opacity:.75;text-shadow:0 1px 8px #000;transition:opacity .4s}
.name{font-size:clamp(34px,10vw,64px);font-weight:800;letter-spacing:.22em;margin-right:-.22em;opacity:0;transform:translateY(18px) scale(1.15);
  transition:opacity .45s,transform .6s cubic-bezier(.2,1.4,.4,1);text-shadow:0 0 18px var(--accent),0 2px 12px #000}
.sub{font-size:13px;letter-spacing:.3em;text-transform:uppercase;opacity:0;transition:opacity .5s .15s;text-shadow:0 1px 8px #000}
button{font:inherit;cursor:pointer;color:#fff}
.go{pointer-events:auto;margin-top:8px;min-width:200px;padding:14px 34px;border-radius:999px;border:1px solid var(--accent);background:#000a;
  font-weight:700;font-size:14px;letter-spacing:.18em;text-transform:uppercase;box-shadow:0 0 22px -4px var(--accent);
  opacity:0;visibility:hidden;transform:translateY(12px);transition:opacity .35s .25s,transform .35s .25s,visibility 0s .25s,background .2s}
.go:hover{background:#ffffff22}
.skip{position:absolute;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));padding:8px 16px;border-radius:999px;border:1px solid #fff4;background:#0006;font-size:12px;letter-spacing:.1em}
button:focus-visible{outline:2px solid #fff;outline-offset:3px}
.done .name{opacity:1;transform:none}
.done .sub{opacity:.85}
.done .go{opacity:1;visibility:visible;transform:none}
.done .skip{display:none}
.reduced *{animation:none!important;transition:none!important}
.revealed .bar,.revealed .count,.revealed .status{opacity:0}
</style>
<div class="wrap" role="dialog" aria-modal="true" aria-label="Fabricação de gema">
  <div class="top"><div class="status" aria-live="polite"></div><div class="bar"><i></i></div><div class="count"></div></div>
  <div class="bottom"><div class="name"></div><div class="sub"></div><button class="go" type="button">Continuar</button></div>
  <button class="skip" type="button">Pular ⏭</button>
</div>`;

/* ------------------------------------------------------------------ */
/* Classe principal                                                    */
/* ------------------------------------------------------------------ */
export class GemForge {
  /**
   * @param {object}   opts
   * @param {object}   opts.images   { gold, ink, holo, prisma } URLs (PNG transparente)
   * @param {Element}  [opts.parent] onde montar a camada (padrão: document.body)
   * @param {number}   [opts.zIndex]
   * @param {function} [opts.onPhase] (fase, tipo) — para tocar sons
   */
  constructor({ images = {}, parent = document.body, zIndex = 9999, onPhase } = {}) {
    this.images = images;
    this.parent = parent;
    this.zIndex = zIndex;
    this.onPhase = onPhase;
    this.textures = new Map();
    this.active = null;
  }

  /** Carrega as artes antes, para a animação começar sem atraso. */
  preload(types = Object.keys(this.images)) {
    return Promise.all(types.map((t) => this._art(t)));
  }

  _art(type) {
    if (!this.textures.has(type)) {
      this.textures.set(type, this.images[type] ? loadArt(this.images[type]) : Promise.resolve(null));
    }
    return this.textures.get(type);
  }

  _mount() {
    if (this.host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer = renderer;
    this.host = document.createElement('div');
    this.host.style.cssText = `position:fixed;inset:0;z-index:${this.zIndex};display:none`;
    const root = this.host.attachShadow({ mode: 'open' });
    root.innerHTML = UI;
    this.el = Object.fromEntries(['wrap', 'status', 'count', 'name', 'sub', 'go', 'skip'].map((c) => [c, root.querySelector('.' + c)]));
    this.el.bar = root.querySelector('.bar i');
    this.el.wrap.prepend(renderer.domElement);
    this.parent.appendChild(this.host);
  }

  /**
   * Toca a animação. Resolve quando o jogador clica em "Continuar".
   * Chame DEPOIS que o servidor confirmar a fabricação.
   * @param {'gold'|'ink'|'holo'|'prisma'} type
   * @param {object} [opts]
   * @param {number}  [opts.fragments] quantidade consumida (contador)
   * @param {Element} [opts.from]      elemento de onde os fragmentos saem (ex.: o botão)
   * @param {string}  [opts.title]     nome exibido no final
   */
  play(type, opts = {}) {
    const cfg = GEM_TYPES[String(type).toLowerCase()];
    if (!cfg) return Promise.reject(new Error(`[GemForge] tipo desconhecido: ${type}`));
    if (this.active) return this.active.promise;
    const session = {};
    session.promise = new Promise((resolve) => { session.resolve = resolve; });
    this.active = session;
    this._start(String(type).toLowerCase(), cfg, opts, session).catch((err) => {
      // sem WebGL ou outro erro: não trava o fluxo do site
      console.error('[GemForge]', err);
      this._end(session, { played: false });
    });
    return session.promise;
  }

  async _start(type, cfg, opts, session) {
    const art = await this._art(type);
    if (this.active !== session) return;
    this._mount();
    const { renderer, el, host } = this;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rand = seeded((Math.random() * 1e9) | 0);
    const trash = [];
    const track = (x) => (trash.push(x), x);
    let raf = 0, resize = () => {}, onMove = () => {}, onKey = () => {};
    let previousOverflow = '', previousFocus = null, bodyLocked = false, cleaned = false;
    session.cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      removeEventListener('keydown', onKey);
      this.el?.wrap.removeEventListener('pointermove', onMove);
      if (this.el) this.el.go.onclick = this.el.skip.onclick = null;
      trash.forEach((x) => x.dispose());
      this.renderer?.renderLists.dispose();
      if (this.host) this.host.style.display = 'none';
      if (bodyLocked) document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected && !previousFocus.matches(':disabled')) {
        previousFocus.focus?.({ preventScroll: true });
      }
    };

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

    const shaderMat = (frag, uniforms, extra = {}) => track(new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: frag, uniforms,
      transparent: true, depthWrite: false, depthTest: false, ...extra,
    }));
    const U = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
    const plane = track(new THREE.PlaneGeometry(1, 1));
    const quad = (mat, size, order) => {
      const m = new THREE.Mesh(plane, mat);
      m.scale.setScalar(size); m.renderOrder = order; m.frustumCulled = false;
      scene.add(m);
      return m;
    };
    const accent = raw(cfg.accent);
    const ADD = { blending: THREE.AdditiveBlending };
    const isInk = cfg.id === 1;

    // fundo
    const bgU = U({ uTime: 0, uAspect: 1, uEnergy: 0, uReveal: 0, uType: cfg.id, uFade: 1, uIn: raw(cfg.bgIn), uOut: raw(cfg.bgOut), uAccent: accent });
    quad(shaderMat(BG_FRAG, bgU, { vertexShader: BG_VERT }), 1, -20).geometry = track(new THREE.PlaneGeometry(2, 2));

    // círculo de forja
    const circleU = U({ uTime: 0, uAlpha: 0, uType: cfg.id, uColor: accent });
    const circle = quad(shaderMat(CIRCLE_FRAG, circleU, isInk ? {} : ADD), 5.4, -15);
    circle.position.y = -2.15;
    circle.rotation.x = -1.28;

    // tinta (só INK)
    const splashU = U({ uK: 0, uAlpha: 0 });
    const splash = quad(shaderMat(SPLASH_FRAG, splashU), 8.4, -12);
    splash.visible = isInk;
    splash.position.z = -0.8;

    const coreU = U({ uAlpha: 0, uColor: accent });
    const core = quad(shaderMat(GLOW_FRAG, coreU, ADD), 4, -10);
    core.position.z = -0.9;

    // fragmentos
    const gem = new THREE.Group();
    scene.add(gem);
    const shards = buildShards(cfg);
    const order = shards.map((_, i) => i).sort(() => rand() - 0.5);
    const origin = new THREE.Vector3();
    let useOrigin = false;
    shards.forEach((s, i) => {
      const u = U({ uTime: 0, uType: cfg.id, uGlow: 0, uLock: 0, uAlpha: 1, uSeed: rand(), uAccent: accent });
      const mat = track(new THREE.ShaderMaterial({ vertexShader: GEM_VERT, fragmentShader: GEM_FRAG, uniforms: u, transparent: true }));
      track(s.geometry);
      s.mesh = new THREE.Mesh(s.geometry, mat);
      s.u = u;
      s.lockAt = lerp(T.assemble + 0.35, T.charge - 0.05, order[i] / (shards.length - 1));
      s.delay = rand() * 0.75;
      s.angle = (i / shards.length) * Math.PI * 2 * 5 + rand();
      s.radius = 1.9 + rand() * 1.5;
      s.height = (rand() - 0.5) * 3.4;
      s.size = 0.55 + rand() * 0.35;
      s.axis = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
      s.spin = 2 + rand() * 4;
      s.start = new THREE.Vector3(Math.cos(s.angle) * 8, s.height * 2.2, Math.sin(s.angle) * 3);
      s.dir = s.center.clone().normalize();
      gem.add(s.mesh);
    });

    // partículas
    const palette = cfg.palette.map(raw);
    const particleSets = [];
    const particles = (count, mode, shape, size, colors, blending, order3) => {
      const g = track(new THREE.BufferGeometry());
      const seed = new Float32Array(count * 4), col = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        for (let k = 0; k < 4; k++) seed[i * 4 + k] = rand();
        colors[(rand() * colors.length) | 0].toArray(col, i * 3);
      }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
      g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
      const u = U({ uTime: 0, uMode: mode, uType: cfg.id, uPx: 1, uStart: T.burst, uAmount: 0, uSize: size, uShape: shape });
      const m = shaderMat(PART_FRAG, u, { vertexShader: PART_VERT, blending });
      const pts = new THREE.Points(g, m);
      pts.frustumCulled = false; pts.renderOrder = order3;
      scene.add(pts);
      particleSets.push(u);
      return u;
    };
    const P = cfg.power * (Math.min(innerWidth, innerHeight) < 600 ? 0.65 : 1);
    const lights = isInk ? [raw('#ffffff'), raw('#cfd6e6')] : palette;
    const vortexU = particles(Math.round(420 * P), 0, 0, 0.11, lights, THREE.AdditiveBlending, 4);
    particles(Math.round(460 * P), 1, 0, 0.2, lights, THREE.AdditiveBlending, 12);
    particles(Math.round(170 * P), 2, 0, 0.17, lights, THREE.AdditiveBlending, 3);
    if (isInk) {
      const darks = palette.slice(0, 3);
      particles(Math.round(300 * P), 1, 1, 0.24, darks, THREE.NormalBlending, 11);
      particles(Math.round(130 * P), 2, 1, 0.13, darks, THREE.NormalBlending, 3);
    } else if (cfg.id >= 2) {
      particles(Math.round(130 * P), 1, 2, 0.26, palette, THREE.NormalBlending, 11);
      particles(Math.round(36 * P), 2, 2, 0.2, palette, THREE.NormalBlending, 3);
    }

    // ondas de choque
    const rings = [0, 0.14, 0.34].slice(0, cfg.id >= 2 ? 3 : 2).map((delay) => {
      const u = U({ uAlpha: 0, uType: cfg.id, uColor: accent });
      return { delay, u, mesh: quad(shaderMat(RING_FRAG, u, ADD), 1, 8) };
    });

    // arte final
    let artMesh = null, auraMesh = null, artU = null, auraU = null;
    if (art) {
      auraU = U({ uMap: art, uTime: 0, uType: cfg.id, uAlpha: 0, uColor: accent });
      auraMesh = quad(shaderMat(AURA_FRAG, auraU, ADD), 4.6, 5);
      artU = U({ uMap: art, uTime: 0, uType: cfg.id, uWhite: 1, uAlpha: 0, uShine: -1, uTilt: 0 });
      artMesh = quad(shaderMat(ART_FRAG, artU), 3.7, 6);
      auraMesh.visible = artMesh.visible = false;
    }

    const flashU = U({ uAlpha: 0, uColor: raw('#ffffff').lerp(accent, 0.25) });
    quad(shaderMat(FLASH_FRAG, flashU, { vertexShader: BG_VERT }), 1, 20).geometry = track(new THREE.PlaneGeometry(2, 2));

    // textos
    const total = Math.max(1, Math.round(opts.fragments ?? shards.length));
    el.wrap.className = reduced ? 'wrap reduced done revealed' : 'wrap';
    el.wrap.style.setProperty('--accent', cfg.accent);
    el.name.textContent = opts.title ?? cfg.name;
    el.sub.textContent = 'Gema fabricada';
    el.status.textContent = '';
    host.style.display = 'block';
    previousFocus = document.activeElement;
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    bodyLocked = true;

    let baseZ = 10, staticDrawn = false;
    resize = () => {
      const w = el.wrap.clientWidth || innerWidth, h = el.wrap.clientHeight || innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      baseZ = Math.max(3.4 / tan, 2.35 / (tan * camera.aspect));
      bgU.uAspect.value = camera.aspect;
      const px = renderer.domElement.height / (2 * tan);
      particleSets.forEach((u) => (u.uPx.value = px));
    };
    resize();
    addEventListener('resize', resize);

    if (opts.from?.getBoundingClientRect) {
      const r = opts.from.getBoundingClientRect(), c = renderer.domElement.getBoundingClientRect();
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      origin.set(
        (((r.left + r.width / 2 - c.left) / c.width) * 2 - 1) * tan * baseZ * camera.aspect,
        -(((r.top + r.height / 2 - c.top) / c.height) * 2 - 1) * tan * baseZ,
        0,
      );
      useOrigin = true;
    }

    const pointer = new THREE.Vector2(), tilt = new THREE.Vector2();
    onMove = (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    el.wrap.addEventListener('pointermove', onMove);

    let t = reduced ? T.ui : 0;
    let last = performance.now(), phase = '';
    const setPhase = (name, label) => {
      if (phase === name) return;
      phase = name;
      if (label !== undefined) el.status.textContent = label;
      try { this.onPhase?.(name, type); } catch (err) { console.error(err); }
    };

    el.skip.onclick = () => { if (t < T.burst - 0.12) t = T.burst - 0.12; };
    el.go.onclick = () => this._end(session, { played: true });
    onKey = (e) => {
      if (e.key === 'Escape') { t < T.burst ? el.skip.onclick() : this._end(session, { played: true }); }
      if (e.key === 'Tab') { e.preventDefault(); (el.wrap.classList.contains('done') ? el.go : el.skip).focus(); }
    };
    addEventListener('keydown', onKey);
    (reduced ? el.go : el.skip).focus({ preventScroll: true });

    const q = new THREE.Quaternion(), identity = new THREE.Quaternion(), orbit = new THREE.Vector3();

    const update = (dt) => {
      if (t >= T.ui) { setPhase('done'); if (!el.wrap.classList.contains('done')) { el.wrap.classList.add('done'); el.go.focus({ preventScroll: true }); } }
      else if (t >= T.burst) setPhase('burst', '');
      else if (t >= T.charge) setPhase('charge', 'Despertando a gema');
      else if (t >= T.assemble) setPhase('assemble', 'Fundindo');
      else setPhase('gather', 'Reunindo fragmentos');
      el.wrap.classList.toggle('revealed', t >= T.burst);

      const charge = span(t, T.charge, T.burst);
      const after = t - T.burst;
      const revealed = after >= 0;

      // fragmentos
      let locked = 0;
      const spinK = span(t, T.assemble, T.burst);
      gem.rotation.y = Math.PI * 2 * 3 * spinK * spinK * spinK + Math.sin(t * 1.3) * 0.35 * (1 - spinK);
      gem.rotation.z = Math.sin(t * 0.9) * 0.08 * (1 - charge);
      gem.scale.setScalar(1 + charge * 0.12 + Math.sin(t * 28) * 0.018 * charge);
      gem.visible = art ? after < 0.55 : true;

      for (const s of shards) {
        const enter = easeOut(span(t, T.gather + s.delay, T.gather + s.delay + 0.95));
        const join = span(t, s.lockAt - 0.55, s.lockAt);
        const a = s.angle + t * 1.1 + t * t * 0.22;
        const rad = s.radius * (1 - 0.22 * span(t, 1.2, T.charge));
        orbit.set(Math.cos(a) * rad, s.height * (0.9 - 0.2 * span(t, 1.2, T.charge)), Math.sin(a) * rad * 0.65);
        const from = useOrigin ? origin : s.start;
        s.mesh.position.lerpVectors(from, orbit, enter);
        if (useOrigin) s.mesh.position.y += Math.sin(enter * Math.PI) * s.height * 0.5;
        const j = join * join * join;
        s.mesh.position.lerp(s.center, j);
        q.setFromAxisAngle(s.axis, t * s.spin);
        s.mesh.quaternion.slerpQuaternions(q, identity, easeInOut(join));
        let scale = lerp(s.size, 1, j) * Math.min(1, enter * 1.6);
        if (join >= 1) locked++;

        let glow = charge * charge;
        s.u.uLock.value = join >= 1 ? Math.max(0, 1 - (t - s.lockAt) * 4) : 0;
        s.mesh.position.addScaledVector(s.dir, Math.max(0, Math.sin(t * 34 + s.angle)) * 0.05 * charge * (revealed ? 0 : 1));

        if (revealed) {
          if (art) {
            s.mesh.position.copy(s.center).addScaledVector(s.dir, easeOut(clamp01(after / 0.55)) * 4.5);
            s.mesh.quaternion.setFromAxisAngle(s.axis, after * s.spin * 2);
            scale = 1 - clamp01(after / 0.55);
            s.u.uAlpha.value = scale;
          } else {
            glow = Math.max(0, 1 - after * 1.6);
            s.mesh.position.copy(s.center);
            s.mesh.quaternion.identity();
          }
        }
        s.u.uGlow.value = glow;
        s.u.uTime.value = t;
        s.mesh.scale.setScalar(Math.max(0.0001, scale));
      }
      if (!art && revealed) {
        const k = backOut(clamp01(after / 0.7));
        gem.scale.setScalar(0.6 + 0.35 * k);
        gem.rotation.set(tilt.y * 0.25, Math.sin(after * 0.8) * 0.5 + tilt.x * 0.4, 0);
      }

      const prog = revealed ? 1 : locked / shards.length;
      el.bar.style.transform = `scaleX(${prog})`;
      el.count.textContent = `${Math.round(prog * total)} / ${total} fragmentos`;

      // ambiente
      const fadeIn = span(t, 0, 0.45);
      bgU.uTime.value = t;
      bgU.uEnergy.value = span(t, T.assemble, T.burst);
      bgU.uReveal.value = revealed ? easeOut(clamp01(after / 0.8)) : 0;
      bgU.uFade.value = 1;
      circleU.uTime.value = t * (1 + charge * 1.5);
      circleU.uAlpha.value = fadeIn * (revealed ? lerp(1, 0.35, clamp01(after)) : 0.45 + 0.55 * bgU.uEnergy.value);
      coreU.uAlpha.value = revealed
        ? lerp(1, isInk ? 0.28 : 0.38, clamp01(after / 0.9))
        : 0.12 * fadeIn + 0.35 * bgU.uEnergy.value + 0.55 * charge;
      core.scale.setScalar(revealed ? 6.2 : 2.5 + 3 * charge + Math.sin(t * 18) * 0.15 * charge);

      for (const u of particleSets) u.uTime.value = t;
      vortexU.uAmount.value = revealed ? Math.max(0, 1 - after * 5) : fadeIn * (0.45 + 0.55 * charge);

      rings.forEach((r) => {
        const k = clamp01((after - r.delay) / 0.9);
        r.mesh.visible = after > r.delay && k < 1;
        r.mesh.scale.setScalar(1 + easeOut(k) * 13 * cfg.power);
        r.u.uAlpha.value = (1 - k) * (1 - k);
      });

      splashU.uK.value = revealed ? easeOut(clamp01(after / 0.7)) * 0.95 + Math.min(after, 6) * 0.004 : 0;
      splashU.uAlpha.value = revealed ? lerp(1, 0.72, clamp01((after - 0.8) / 1.2)) : 0;

      const pre = span(t, T.burst - 0.14, T.burst);
      flashU.uAlpha.value = reduced ? 0 : revealed ? Math.max(0, 1 - after / 0.45) ** 2 : pre * pre;

      tilt.lerp(pointer, 1 - Math.exp(-dt * 6));
      if (artMesh) {
        artMesh.visible = auraMesh.visible = revealed;
        const k = backOut(clamp01(after / 0.75));
        const bob = Math.sin(t * 1.5) * 0.08;
        const s = 3.7 * (0.55 + 0.45 * k);
        artMesh.scale.setScalar(s);
        auraMesh.scale.setScalar(s * 1.25);
        artMesh.position.y = auraMesh.position.y = bob + 0.05;
        const ry = tilt.x * 0.35 + Math.sin(t * 0.8) * 0.12 + (1 - easeOut(clamp01(after / 0.9))) * Math.PI * 2;
        artMesh.rotation.set(tilt.y * 0.22, ry, 0);
        auraMesh.rotation.copy(artMesh.rotation);
        artMesh.material.side = auraMesh.material.side = THREE.DoubleSide;
        artU.uTime.value = auraU.uTime.value = t;
        artU.uTilt.value = tilt.x * 0.35 + tilt.y * 0.2;
        artU.uAlpha.value = clamp01(after / 0.12);
        artU.uWhite.value = Math.max(0, 1 - after / 0.7);
        artU.uShine.value = after < 0.7 ? -1 : -0.3 + (((after - 0.7) % 2.6) / 0.9) * 1.6;
        auraU.uAlpha.value = clamp01(after / 0.6);
      }

      // câmera
      const shake = reduced ? 0 : (charge * charge * 0.06 * (t < T.burst ? 1 : 0) + (revealed ? Math.max(0, 0.16 - after * 0.4) : 0)) * cfg.power;
      const zoom = revealed ? lerp(0.86, 1, easeOut(clamp01(after / 0.8))) : 1.12 - 0.12 * easeOut(span(t, 0, 2)) - 0.14 * charge * charge;
      camera.position.set((rand() - 0.5) * shake + tilt.x * 0.15, (rand() - 0.5) * shake - tilt.y * 0.1, baseZ * zoom);
      camera.lookAt(0, 0, 0);
    };

    const frame = (now) => {
      if (this.active !== session) return;
      try {
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        t += dt;
        if (!reduced) update(dt);
        else if (staticDrawn) return;
        else update(0);
        renderer.render(scene, camera);
        if (reduced) staticDrawn = true;
        else raf = requestAnimationFrame(frame);
      } catch (err) {
        console.error('[GemForge]', err);
        this._end(session, { played: false });
      }
    };
    // pré-compila os shaders para evitar engasgo na revelação
    renderer.compile(scene, camera);
    last = performance.now();
    raf = requestAnimationFrame(frame);

  }

  _end(session, result) {
    if (this.active !== session) return;
    session.cleanup?.();
    if (this.host) this.host.style.display = 'none';
    this.active = null;
    session.resolve(result);
  }

  /** Libera tudo (ex.: ao trocar de página em uma SPA). */
  dispose() {
    if (this.active) this._end(this.active, { played: false });
    this.textures.forEach((p) => p.then((t) => t?.dispose()));
    this.textures.clear();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.host?.remove();
    this.host = this.renderer = null;
  }
}
