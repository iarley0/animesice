import type { GachaTier } from "./trade-up-helpers";

export interface TradeUpPaletteEntry {
  cor: string;
  cor2: string;
}

export interface TradeUpEffectPreset {
  particulas: number;
  raios: number;
  ondas: number;
  tremor: number;
  bloom: number;
  suspense: number;
  aneis: number;
  arco: number;
  galaxia: number;
}

/**
 * Paleta HDR em dois tons adaptada da referência para bloom seletivo e legibilidade.
 * Mantém a paleta pública GACHA_RARITY_COLORS intacta para UI/testes de grade.
 */
export const TRADE_UP_RARITY_PALETTE: Record<GachaTier, TradeUpPaletteEntry> = {
  COMUM: { cor: "#aab4c4", cor2: "#e8eef7" },
  INCOMUM: { cor: "#2fd66b", cor2: "#b6ffcd" },
  RARA: { cor: "#2486ff", cor2: "#8fe0ff" },
  EPICA: { cor: "#9d3dff", cor2: "#f08bff" },
  LENDARIA: { cor: "#ff9d0a", cor2: "#ffe27a" },
  MITICA: { cor: "#ff1f4b", cor2: "#ff8a3d" },
  GALACTICA: { cor: "#4b5bff", cor2: "#ff5be1" },
};

/** Intensidade dos efeitos por raridade obtida. */
export const TRADE_UP_EFFECTS: Record<GachaTier, TradeUpEffectPreset> = {
  COMUM: { particulas: 200, raios: 0.14, ondas: 1, tremor: 0.03, bloom: 0.5, suspense: 0.3, aneis: 0, arco: 0, galaxia: 0 },
  INCOMUM: { particulas: 260, raios: 0.18, ondas: 1, tremor: 0.04, bloom: 0.55, suspense: 0.35, aneis: 0, arco: 0, galaxia: 0 },
  RARA: { particulas: 420, raios: 0.3, ondas: 1, tremor: 0.07, bloom: 0.65, suspense: 0.45, aneis: 0, arco: 0.1, galaxia: 0 },
  EPICA: { particulas: 650, raios: 0.45, ondas: 2, tremor: 0.11, bloom: 0.75, suspense: 0.65, aneis: 0, arco: 0.2, galaxia: 0 },
  LENDARIA: { particulas: 950, raios: 0.65, ondas: 3, tremor: 0.17, bloom: 0.8, suspense: 1.0, aneis: 1, arco: 0.3, galaxia: 0 },
  MITICA: { particulas: 1300, raios: 0.8, ondas: 3, tremor: 0.23, bloom: 0.85, suspense: 1.35, aneis: 2, arco: 0.45, galaxia: 0 },
  GALACTICA: { particulas: 1800, raios: 0.55, ondas: 4, tremor: 0.3, bloom: 0.9, suspense: 1.8, aneis: 3, arco: 1.0, galaxia: 1 },
};

export const VERT_UV = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const VERT_FUNDO = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
  }
`;

const RUIDO = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float ruido(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * ruido(p); p *= 2.03; a *= 0.5; }
    return v;
  }
`;

const SDF = /* glsl */ `
  float caixa(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
`;

export const FRAG_CARTA = /* glsl */ `
  uniform sampler2D mapa;
  uniform vec3 cor, cor2;
  uniform float tempo, proporcao, borda, holo, arco, clarao, dissolver, inclinacao;
  varying vec2 vUv;
  ${RUIDO} ${SDF}
  void main() {
    vec2 p = (vUv - 0.5) * vec2(proporcao, 1.0);
    float d = caixa(p, vec2(proporcao, 1.0) * 0.5, 0.045);
    float aa = max(fwidth(d), 1e-4);
    float alfa = 1.0 - smoothstep(-aa, aa, d);
    if (alfa < 0.01) discard;

    vec3 c = texture2D(mapa, vUv).rgb * 0.96;

    // reflexo holográfico que varre a carta
    float diag = vUv.x * 0.8 + vUv.y * 0.55;
    float faixa = pow(max(0.0, sin((diag - tempo * 0.22 + inclinacao) * 5.0)), 14.0);
    vec3 irid = 0.5 + 0.5 * cos(6.2831 * (diag * 1.3 + tempo * 0.12 + inclinacao + vec3(0.0, 0.33, 0.67)));
    c += mix(cor2, irid, arco) * faixa * holo * 0.42;
    float brilhinho = step(0.985, hash(floor(vUv * vec2(90.0, 126.0))));
    c += irid * brilhinho * faixa * holo * arco * 2.0;

    // borda energizada
    float linha = smoothstep(-0.028, -0.004, d);
    c += mix(cor, cor2, 0.5 + 0.5 * sin(tempo * 3.0 + vUv.y * 8.0)) * linha * borda * 2.2;

    c = mix(c, cor2 * 2.4, clarao);

    // desintegração em energia
    if (dissolver > 0.0) {
      float n = fbm(vUv * vec2(6.0, 8.0));
      n = mix(n, length(p) * 1.2, 0.25);
      float corte = dissolver * 1.15 - 0.05;
      if (n < corte) discard;
      c += cor2 * (1.0 - smoothstep(corte, corte + 0.09, n)) * 4.0;
    }
    gl_FragColor = vec4(c, alfa);
  }
`;

export const FRAG_AURA = /* glsl */ `
  uniform vec3 cor;
  uniform float forca, proporcao, tempo;
  varying vec2 vUv;
  ${RUIDO} ${SDF}
  void main() {
    vec2 p = (vUv - 0.5) * vec2(proporcao + 0.8, 1.8);
    float d = caixa(p, vec2(proporcao, 1.0) * 0.5, 0.05);
    float n = 0.65 + 0.7 * fbm(p * 5.0 + vec2(0.0, -tempo * 1.4));
    float g = exp(-max(d, 0.0) * 11.0) * smoothstep(0.38, 0.05, d) * step(0.0, d) * n;
    gl_FragColor = vec4(cor * g * forca * 1.5, 1.0);
  }
`;

export const FRAG_NUCLEO = /* glsl */ `
  uniform vec3 cor, cor2;
  uniform float forca, tempo;
  varying vec2 vUv;
  ${RUIDO}
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    // rotação espiral em coordenadas cartesianas evita costura em -pi/+pi
    float swirl = r * 4.5 - tempo * 2.2;
    float cs = cos(swirl), sn = sin(swirl);
    vec2 sp = mat2(cs, -sn, sn, cs) * p;
    float giro = fbm(sp * 3.6 + vec2(-tempo * 0.6, tempo * 0.4));
    float miolo = exp(-r * r * 38.0) * 3.0;
    float halo = exp(-r * 5.5) * (0.4 + 1.3 * giro);
    float v = (miolo + halo) * smoothstep(1.0, 0.55, r) * forca;
    gl_FragColor = vec4(mix(cor, cor2, clamp(miolo / 3.0, 0.0, 1.0)) * v, 1.0);
  }
`;

export const FRAG_FEIXE = /* glsl */ `
  uniform vec3 cor;
  uniform float forca, tempo, semente;
  varying vec2 vUv;
  ${RUIDO}
  void main() {
    // subtrair tempo faz o pulso fluir da carta (vUv.x=0) até o núcleo (vUv.x=1)
    float onda = (ruido(vec2(vUv.x * 9.0 - tempo * 7.0, semente)) - 0.5) * 0.55 * sin(vUv.x * 3.1416);
    float y = abs(vUv.y - 0.5 - onda);
    float v = exp(-y * 38.0) * 1.8 + exp(-y * 9.0) * 0.35;
    v *= smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.7, vUv.x) * smoothstep(0.5, 0.3, abs(vUv.y - 0.5));
    v *= 0.6 + 0.7 * ruido(vec2(vUv.x * 6.0 - tempo * 9.0, semente + 4.0));
    gl_FragColor = vec4(cor * v * forca, 1.0);
  }
`;

export const FRAG_RAIOS = /* glsl */ `
  uniform vec3 cor, cor2;
  uniform float forca, tempo, arco;
  varying vec2 vUv;
  ${RUIDO}
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p), a = atan(p.y, p.x) / 6.2831 + 0.5;
    // sin/cos evitam a emenda onde o ângulo dá a volta
    float ang = a * 6.2831;
    vec2 c1 = vec2(cos(ang + tempo * 0.12), sin(ang + tempo * 0.12));
    vec2 c2 = vec2(cos(ang - tempo * 0.09), sin(ang - tempo * 0.09));
    float feixes = pow(ruido(c1 * 9.0), 3.0) + 0.6 * pow(ruido(c2 * 17.0 + 7.0), 4.0);
    float v = feixes * exp(-r * 2.4) * smoothstep(1.0, 0.5, r) * forca * 2.4;
    vec3 irid = 0.5 + 0.5 * cos(6.2831 * (a * 2.0 + tempo * 0.1 + vec3(0.0, 0.33, 0.67)));
    vec3 c = mix(cor, cor2, ruido(c1 * 3.0));
    gl_FragColor = vec4(mix(c, irid, arco * 0.55) * v, 1.0);
  }
`;

export const FRAG_ONDA = /* glsl */ `
  uniform vec3 cor;
  uniform float forca;
  varying vec2 vUv;
  void main() {
    float r = length(vUv * 2.0 - 1.0);
    float v = exp(-abs(r - 0.88) * 42.0) * 2.0 + smoothstep(0.4, 0.88, r) * step(r, 0.88) * 0.2;
    gl_FragColor = vec4(cor * v * forca * step(r, 1.0), 1.0);
  }
`;

export const FRAG_FUNDO = /* glsl */ `
  uniform vec3 cor, cor2;
  uniform float forca, tempo, aspecto, galaxia;
  varying vec2 vUv;
  ${RUIDO}
  void main() {
    vec2 p = (vUv - 0.5) * vec2(aspecto, 1.0);
    float r = length(p);
    vec3 c = vec3(0.0025, 0.003, 0.009);
    c += cor * exp(-r * 3.2) * 0.09 * forca;
    float n = fbm(p * 2.6 + vec2(tempo * 0.04, -tempo * 0.025));
    c += cor * pow(n, 3.0) * 0.07 * forca;
    c += mix(cor, cor2, fbm(p * 1.7 - tempo * 0.03)) * pow(fbm(p * 3.5 + n * 2.0), 3.0) * 0.55 * galaxia;
    c *= 1.0 - 0.55 * smoothstep(0.35, 1.0, r);
    gl_FragColor = vec4(c, 1.0);
  }
`;

// Partículas calculadas inteiramente na GPU. modo: 0 poeira, 1 sucção, 2 explosão, 3 galáxia
export const VERT_PARTICULAS = /* glsl */ `
  attribute vec4 semente;
  uniform float tempo, escala, forca, idade, tamanho;
  uniform int modo;
  uniform vec3 cor, cor2;
  varying vec3 vCor;
  varying float vAlfa;
  void main() {
    vec3 pos = vec3(0.0);
    float a = semente.x * 6.2831, alfa = 1.0, tam = 0.5 + semente.w;
    vec3 c = mix(cor, cor2, semente.z);
    if (modo == 0) {
      pos = vec3((semente.x - 0.5) * 18.0,
                 mod(semente.y * 14.0 + tempo * (0.1 + semente.w * 0.35), 14.0) - 7.0,
                 -6.0 + semente.z * 7.5);
      alfa = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(tempo * (1.0 + semente.w * 3.0) + a * 5.0), 3.0);
      tam *= 0.7;
    } else if (modo == 1) {
      float k = fract(semente.y + tempo * (0.35 + semente.w * 0.5));
      float raio = (1.0 - k * k) * (2.0 + semente.z * 3.5);
      float ang = a + k * 3.5;
      pos = vec3(cos(ang) * raio, sin(ang) * raio, (semente.w - 0.5) * 1.5 * (1.0 - k));
      alfa = smoothstep(0.0, 0.25, k) * smoothstep(1.0, 0.85, k);
    } else if (modo == 2) {
      float elev = (semente.y - 0.5) * 3.1416;
      vec3 dir = vec3(cos(a) * cos(elev), sin(a) * cos(elev), sin(elev) * 0.45);
      float vel = 2.0 + pow(semente.z, 2.0) * 13.0;
      pos = dir * vel * (1.0 - exp(-idade * 2.2)) / 2.2;
      pos.y -= idade * idade * 0.25 * semente.w;
      float vida = 0.8 + semente.w * 1.8;
      alfa = idade < 0.0 ? 0.0 : 1.0 - smoothstep(vida * 0.4, vida, idade);
      tam *= 1.4;
    } else {
      float raio = 0.4 + pow(semente.y, 0.7) * 6.0;
      float braco = floor(semente.x * 4.0) * 1.5708;
      float ang = braco + raio * 0.95 - tempo * (0.55 / (0.6 + raio * 0.3)) + (semente.z - 0.5) * 0.9;
      pos = vec3(cos(ang) * raio, sin(ang) * raio, (semente.w - 0.5) * 0.5);
      c = mix(cor2, cor, smoothstep(0.5, 4.5, raio)) + step(0.93, semente.w) * 0.8;
      alfa = smoothstep(6.4, 3.5, raio);
      tam *= 0.9;
    }
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    vCor = c;
    vAlfa = alfa * forca;
    gl_PointSize = vAlfa > 0.002 ? clamp(tamanho * tam * escala / max(-mv.z, 0.1), 0.0, 64.0) : 0.0;
  }
`;

export const FRAG_PARTICULAS = /* glsl */ `
  varying vec3 vCor;
  varying float vAlfa;
  void main() {
    if (vAlfa <= 0.002) discard;
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0) discard;
    float v = smoothstep(1.0, 0.0, r);
    gl_FragColor = vec4(vCor * (v * v * 2.2) * vAlfa, 1.0);
  }
`;
