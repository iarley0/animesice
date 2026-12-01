// Abertura em Three.js: fragmentos de gelo formam um cristal, ele se estilhaça
// e os fragmentos passam a desenhar os capítulos do site.

export type ShowcaseScene = {
  setPaused: (paused: boolean) => void;
  goTo: (chapter: number) => void;
  /** Pula a abertura. */
  skip: () => void;
  dispose: () => void;
};

export type ShowcaseOptions = {
  animate: boolean;
  playIntro: boolean;
  signal: AbortSignal;
  onReveal: () => void;
  onChapter: (chapter: number) => void;
  onLive: (live: boolean) => void;
};

export const SHATTER_AT = 2.5; // segundos até o cristal estilhaçar
const SETTLED_AT = 5; // fim da abertura
const HOLD = 5.2; // tempo em cada capítulo
const MORPH = 1.7; // duração da transformação

const common = /* glsl */ `
  uniform float time, flash;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
`;

const shardVertex = /* glsl */ `
  ${common}
  attribute vec3 t0, t1, t2, t3, core, start;
  attribute vec4 seed;              // x, y, z: aleatórios; w: 1 = fragmento solto
  uniform float intro, from, to, morph, shapeScale, burst, scroll, aspect;
  uniform vec3 center;
  uniform vec2 pointer;             // posição do ponteiro no plano z = 0
  uniform float pointerOn;
  varying vec3 vNormal, vWorld;
  varying float vSeed, vHeat, vFade, vFormed;

  vec3 shape(float i) { return i < 0.5 ? t0 : i < 1.5 ? t1 : i < 2.5 ? t2 : t3; }

  mat3 spin(vec3 axis, float a) {
    float s = sin(a), c = cos(a), o = 1.0 - c;
    return mat3(
      o * axis.x * axis.x + c,          o * axis.x * axis.y + axis.z * s, o * axis.z * axis.x - axis.y * s,
      o * axis.x * axis.y - axis.z * s, o * axis.y * axis.y + c,          o * axis.y * axis.z + axis.x * s,
      o * axis.z * axis.x + axis.y * s, o * axis.y * axis.z - axis.x * s, o * axis.z * axis.z + c);
  }

  void main() {
    float s = seed.x;
    float loose = seed.w;

    // Transformação entre capítulos, com atraso diferente por fragmento
    float k = clamp(morph * 1.6 - seed.y * 0.6, 0.0, 1.0);
    k = k * k * (3.0 - 2.0 * k);
    float arc = sin(k * 3.14159);
    vec3 local = mix(shape(from), shape(to), k);
    local += vec3(cos(s * 40.0), sin(s * 71.0), sin(s * 23.0)) * arc * 0.38;
    float turn = sin(time * 0.35) * 0.32;
    local.xz = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * local.xz;
    local += 0.008 * vec3(sin(time * 1.3 + s * 60.0), cos(time * 1.1 + s * 33.0), 0.0);
    vec3 settled = center + local * shapeScale;

    // Fragmentos soltos flutuam por toda a cena
    vec3 drift = vec3(
      (hash(s * 11.0) - 0.5) * 14.0 * max(aspect, 0.8),
      mod(hash(s * 17.0) * 12.0 - time * (0.08 + seed.z * 0.18), 12.0) - 6.0,
      -7.0 + hash(s * 29.0) * 11.0);
    settled = mix(settled, drift, loose);

    // Abertura: chegada em espiral, carga e explosão
    float gather = clamp((intro - seed.y * 0.9) / 1.25, 0.0, 1.0);
    gather = 1.0 - pow(1.0 - gather, 3.0);
    float swirl = (1.0 - gather) * 3.2 + intro * 0.55;
    vec3 held = mix(start, core, gather);
    held.xz = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl)) * held.xz;
    float charge = smoothstep(1.7, ${SHATTER_AT.toFixed(1)}, intro);
    held *= 1.0 - charge * 0.16;
    held += charge * 0.045 * vec3(sin(intro * 70.0 + s * 90.0), cos(intro * 63.0 + s * 50.0), 0.0);

    float e = max(intro - ${SHATTER_AT.toFixed(1)}, 0.0);
    vec3 direction = normalize(held + vec3(cos(s * 91.0), sin(s * 53.0), sin(s * 37.0) + 0.25) * 0.8);
    vec3 blown = held + direction * (1.0 - exp(-e * 3.4)) * (3.0 + seed.z * 8.0);
    float settle = smoothstep(0.35 + seed.y * 0.7, 1.7 + seed.y * 0.75, e);
    vec3 position3 = intro < ${SHATTER_AT.toFixed(1)} ? held : mix(blown, settled, settle);

    // Clique: pulso de estilhaços
    position3 += normalize(position3 - center + vec3(0.001)) * burst * (0.4 + seed.z * 1.8) * (1.0 - loose);

    // O ponteiro afasta o gelo (medido no plano da tela)
    float planeScale = (cameraPosition.z - position3.z) / cameraPosition.z;
    vec2 away = position3.xy - pointer * planeScale;
    float near = exp(-dot(away, away) * 2.6) * pointerOn * settle;
    position3.xy += normalize(away + vec2(0.001)) * near * 0.55;
    position3.z += near * (seed.z - 0.2) * 0.9;

    // Rolagem: a forma se desfaz em direção à câmera
    position3 += (vec3(cos(s * 19.0), sin(s * 47.0), seed.z * 2.0)) * scroll * scroll * 3.0;

    float size = mix(0.022 + pow(seed.z, 5.0) * 0.055, 0.03 + pow(seed.z, 4.0) * 0.14, loose);
    size *= intro < ${SHATTER_AT.toFixed(1)} ? 1.15 : 1.0 + (1.0 - settle) * 0.9;
    vec3 axis = normalize(vec3(sin(s * 12.0), cos(s * 31.0), sin(s * 57.0)));
    float speed = 0.35 + seed.y + (1.0 - settle) * 3.0 + near * 5.0 + arc * 4.0;
    mat3 rotation = spin(axis, s * 40.0 + time * speed * 0.7 + near * 3.0);
    vec3 vertex = rotation * (position * vec3(0.55, 1.5, 0.45) * size) + position3;

    vNormal = rotation * normalize(normal / vec3(0.55, 1.5, 0.45));
    vWorld = vertex;
    vSeed = s;
    vHeat = max(charge * step(intro, ${SHATTER_AT.toFixed(1)}), arc * 0.5) + near * 0.6;
    vFade = mix(1.0, 0.55, loose);
    vFormed = settle * (1.0 - loose) * step(${SHATTER_AT.toFixed(1)}, intro);
    gl_Position = projectionMatrix * viewMatrix * vec4(vertex, 1.0);
  }
`;

const shardFragment = /* glsl */ `
  ${common}
  varying vec3 vNormal, vWorld;
  varying float vSeed, vHeat, vFade, vFormed;

  // Ambiente imaginário refletido pelo gelo: faixas de luz fria e violeta.
  vec3 environment(vec3 d) {
    vec3 c = mix(vec3(0.02, 0.07, 0.17), vec3(0.20, 0.55, 0.78), smoothstep(-0.7, 0.8, d.y));
    c += vec3(0.62, 1.0, 0.95) * pow(max(dot(d, normalize(vec3(-0.5, 0.7, 0.5))), 0.0), 5.0) * 0.8;
    c += vec3(0.55, 0.35, 1.0) * pow(max(dot(d, normalize(vec3(0.9, -0.1, 0.35))), 0.0), 4.0) * 0.65;
    c += vec3(0.75, 0.95, 1.0) * smoothstep(0.86, 0.99, sin(d.x * 5.0 + d.y * 3.0 + time * 0.25)) * 0.35;
    return c;
  }

  void main() {
    vec3 n = normalize(vNormal);
    vec3 view = normalize(cameraPosition - vWorld);
    if (dot(n, view) < 0.0) n = -n;
    float fresnel = pow(1.0 - max(dot(n, view), 0.0), 2.4);
    vec3 reflected = environment(reflect(-view, n));
    // Refração com leve separação de cores
    vec3 through = vec3(
      environment(refract(-view, n, 0.74)).r,
      environment(refract(-view, n, 0.77)).g,
      environment(refract(-view, n, 0.80)).b);
    vec3 color = mix(through * 0.9 + vec3(0.02, 0.10, 0.18), reflected, 0.35 + fresnel * 0.65);
    color += vec3(0.55, 0.95, 1.0) * fresnel * 0.4;
    float glint = pow(max(dot(reflect(-view, n), normalize(vec3(sin(time * 0.6), 0.55, 0.8))), 0.0), 40.0);
    color += vec3(1.0) * glint * 1.3;
    color += vec3(0.35, 0.85, 0.95) * vHeat * 0.65;
    // Os fragmentos que formam o desenho brilham um pouco mais.
    color += vec3(0.16, 0.42, 0.50) * vFormed * (0.45 + 0.55 * hash(vSeed * 7.0));
    color += vec3(0.55, 0.9, 1.0) * flash * 0.55;
    float fog = smoothstep(-8.0, 1.0, vWorld.z);
    color = mix(vec3(0.03, 0.08, 0.15), color, (0.35 + 0.65 * fog) * vFade);
    gl_FragColor = vec4(color, 1.0);
  }
`;

const backVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy * 2.0, 0.999, 1.0);
  }
`;

const backFragment = /* glsl */ `
  ${common}
  uniform float aspect, intro, wave;
  uniform vec2 glowAt;
  varying vec2 vUv;
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(dot(i, vec2(1.0, 57.0))), b = hash(dot(i + vec2(1, 0), vec2(1.0, 57.0)));
    float c = hash(dot(i + vec2(0, 1), vec2(1.0, 57.0))), d = hash(dot(i + vec2(1), vec2(1.0, 57.0)));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  void main() {
    vec2 p = (vUv - glowAt) * vec2(aspect, 1.0);
    float r = length(p);
    float a = atan(p.y, p.x);
    vec3 color = mix(vec3(0.031, 0.059, 0.102), vec3(0.020, 0.040, 0.085), vUv.y);
    float born = smoothstep(0.2, 2.4, intro);
    color += vec3(0.07, 0.30, 0.40) * exp(-r * r * 5.0) * born;
    color += vec3(0.07, 0.07, 0.24) * exp(-r * 2.1) * born;
    vec2 around = vec2(cos(a), sin(a));
    float rays = pow(noise(around * 5.0 + time * 0.12), 3.0) + 0.5 * pow(noise(around * 13.0 - time * 0.16), 4.0);
    color += vec3(0.24, 0.70, 0.78) * rays * exp(-r * 2.4) * 0.34 * born;
    // Aurora discreta no alto
    float band = vUv.y - 0.76 - 0.09 * sin(vUv.x * 4.0 + time * 0.2) - 0.05 * noise(vec2(vUv.x * 6.0, time * 0.1));
    float veil = exp(-band * band / (band > 0.0 ? 0.016 : 0.0015));
    color += vec3(0.10, 0.42, 0.38) * veil * (0.25 + 0.75 * noise(vec2(vUv.x * 28.0, time * 0.22))) * 0.34 * born;
    // Onda de choque e clarão do estilhaço
    float e = intro - ${SHATTER_AT.toFixed(1)};
    if (e > 0.0 && e < 2.0) {
      float ring = (r - e * 1.5);
      color += vec3(0.55, 0.95, 1.0) * exp(-ring * ring * 220.0) * (1.0 - e / 2.0) * 0.8;
    }
    if (wave < 1.4) {
      float ring = (r - wave);
      color += vec3(0.35, 0.75, 0.90) * exp(-ring * ring * 320.0) * (1.0 - wave / 1.4) * 0.5;
    }
    color += vec3(0.55, 0.88, 1.0) * flash * exp(-r * 2.2) * 0.8;
    color += (hash(dot(gl_FragCoord.xy, vec2(0.067, 0.0058))) - 0.5) / 160.0;
    gl_FragColor = vec4(color, 1.0);
  }
`;

const dustVertex = /* glsl */ `
  ${common}
  attribute vec4 seed;
  uniform float intro, pixelRatio, aspect;
  varying float vAlpha;
  void main() {
    vec3 p = vec3(
      (seed.x - 0.5) * 18.0 * max(aspect, 0.8),
      mod(seed.y * 14.0 - time * (0.12 + seed.w * 0.2), 14.0) - 7.0,
      -9.0 + seed.z * 14.0);
    p.x += sin(time * 0.4 + seed.y * 20.0) * 0.18;
    float e = intro - ${SHATTER_AT.toFixed(1)};
    if (e > 0.0) p.xy *= 1.0 + exp(-e * 2.2) * 0.35 * seed.w;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_PointSize = (1.2 + pow(seed.w, 6.0) * 5.0) * pixelRatio * 7.0 / -mv.z;
    vAlpha = (0.2 + 0.8 * pow(0.5 + 0.5 * sin(time * 1.4 + seed.x * 90.0), 3.0)) * smoothstep(0.0, 1.6, intro);
    gl_Position = projectionMatrix * mv;
  }
`;

const dustFragment = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    gl_FragColor = vec4(vec3(0.75, 0.95, 1.0), smoothstep(0.5, 0.0, d) * vAlpha);
  }
`;

// Desenhos dos capítulos, feitos em um canvas de 200 x 200 centrado na origem.
const SHAPES: ((c: CanvasRenderingContext2D) => void)[] = [
  // Floco de neve de seis braços
  (c) => {
    c.lineWidth = 8;
    for (let i = 0; i < 6; i++) {
      c.save();
      c.rotate((i * Math.PI) / 3);
      c.beginPath();
      c.moveTo(0, -12);
      c.lineTo(0, -92);
      for (const [y, length] of [[-42, 26], [-66, 18]]) {
        c.moveTo(-length, y - length * 0.75);
        c.lineTo(0, y);
        c.lineTo(length, y - length * 0.75);
      }
      c.stroke();
      c.restore();
    }
    c.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = (i * Math.PI) / 3;
      c.lineTo(Math.sin(a) * 22, -Math.cos(a) * 22);
    }
    c.stroke();
  },
  // Assistir: play dentro de um anel
  (c) => {
    c.lineWidth = 9;
    c.beginPath();
    c.arc(0, 0, 84, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(-25, -45);
    c.lineTo(50, 0);
    c.lineTo(-25, 45);
    c.closePath();
    c.fill();
  },
  // Colecionar: duas cartas em leque, com uma gema
  (c) => {
    c.lineWidth = 7;
    const card = (x: number, angle: number, gem: boolean) => {
      c.save();
      c.translate(x, 0);
      c.rotate(angle);
      c.globalCompositeOperation = "destination-out";
      c.fillRect(-52, -74, 104, 148);
      c.globalCompositeOperation = "source-over";
      c.beginPath();
      c.roundRect(-47, -69, 94, 138, 10);
      c.stroke();
      if (gem) {
        c.beginPath();
        c.moveTo(0, -42);
        c.lineTo(26, 0);
        c.lineTo(0, 42);
        c.lineTo(-26, 0);
        c.closePath();
        c.fill();
      }
      c.restore();
    };
    card(-30, -0.28, false);
    card(24, 0.13, true);
  },
  // Compartilhar: balões de conversa
  (c) => {
    c.lineWidth = 8;
    c.beginPath();
    c.roundRect(-86, -70, 134, 94, 26);
    c.stroke();
    c.beginPath();
    c.moveTo(-58, 22);
    c.lineTo(-66, 52);
    c.lineTo(-28, 24);
    c.stroke();
    for (const x of [-50, -19, 12]) {
      c.beginPath();
      c.arc(x, -23, 9, 0, Math.PI * 2);
      c.fill();
    }
    c.beginPath();
    c.moveTo(66, -12);
    c.bezierCurveTo(98, -2, 94, 60, 62, 58);
    c.lineTo(70, 84);
    c.lineTo(36, 60);
    c.bezierCurveTo(6, 62, -2, 48, 2, 40);
    c.stroke();
  },
];

// Sorteia pontos dentro do desenho. Devolve coordenadas de -1 a 1.
function sample(draw: (c: CanvasRenderingContext2D) => void, count: number, random: () => number) {
  const size = 240;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.translate(size / 2, size / 2);
  c.scale(size / 200, size / 200);
  c.strokeStyle = c.fillStyle = "#fff";
  c.lineCap = c.lineJoin = "round";
  draw(c);
  const data = c.getImageData(0, 0, size, size).data;
  const filled: number[] = [];
  for (let i = 0; i < size * size; i++) if (data[i * 4 + 3] > 128) filled.push(i);
  const points = new Float32Array(count * 3);
  // Passo regular pela lista evita buracos e aglomerados.
  const step = filled.length / count;
  for (let i = 0; i < count; i++) {
    const pixel = filled[Math.floor((i + random()) * step) % filled.length];
    points[i * 3] = (((pixel % size) + random()) / size) * 2 - 1;
    points[i * 3 + 1] = 1 - ((Math.floor(pixel / size) + random()) / size) * 2;
    points[i * 3 + 2] = (random() - 0.5) * 0.16;
  }
  // Embaralha para que cada fragmento viaje para um lugar diferente.
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    for (let axis = 0; axis < 3; axis++) {
      const temp = points[i * 3 + axis];
      points[i * 3 + axis] = points[j * 3 + axis];
      points[j * 3 + axis] = temp;
    }
  }
  return points;
}

export async function mountShowcaseScene(
  canvas: HTMLCanvasElement,
  options: ShowcaseOptions,
): Promise<ShowcaseScene | null> {
  const [THREE, { EffectComposer }, { RenderPass }, { UnrealBloomPass }] = await Promise.all([
    import("three"),
    import("three/addons/postprocessing/EffectComposer.js"),
    import("three/addons/postprocessing/RenderPass.js"),
    import("three/addons/postprocessing/UnrealBloomPass.js"),
  ]);
  if (options.signal.aborted) return null;

  const small = window.innerWidth <= 700;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  // As cores dos shaders já saem prontas para a tela.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  const DISTANCE = 9;

  const uniforms = {
    time: { value: 0 },
    intro: { value: options.playIntro && options.animate ? 0 : 20 },
    flash: { value: 0 },
    from: { value: 0 },
    to: { value: 0 },
    morph: { value: 1 },
    shapeScale: { value: 2 },
    center: { value: new THREE.Vector3() },
    glowAt: { value: new THREE.Vector2(0.5, 0.5) },
    pointer: { value: new THREE.Vector2() },
    pointerOn: { value: 0 },
    burst: { value: 0 },
    wave: { value: 9 },
    scroll: { value: 0 },
    aspect: { value: 1 },
    pixelRatio: { value: 1 },
  };

  let state = 99;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;

  // Fragmentos
  const shaped = small ? 1500 : 3200;
  const loose = small ? 90 : 220;
  const count = shaped + loose;
  const gem = new THREE.OctahedronGeometry(1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", gem.attributes.position);
  geometry.setAttribute("normal", gem.attributes.normal);
  geometry.instanceCount = count;
  const attribute = (name: string, data: Float32Array, itemSize: number) =>
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(data, itemSize));
  SHAPES.forEach((draw, i) => {
    const data = new Float32Array(count * 3);
    data.set(sample(draw, shaped, random));
    attribute(`t${i}`, data, 3);
  });
  const core = new Float32Array(count * 3);
  const start = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    // Cristal central: superfície de um octaedro alongado
    let a = random();
    let b = random();
    if (a + b > 1) [a, b] = [1 - a, 1 - b];
    const sign = () => (random() < 0.5 ? -1 : 1);
    const depth = 0.9 + random() * 0.14;
    core.set([a * sign() * 1.05 * depth, b * sign() * 1.75 * depth, (1 - a - b) * sign() * 1.05 * depth], i * 3);
    const angle = random() * Math.PI * 2;
    const radius = 6 + random() * 9;
    start.set([Math.cos(angle) * radius, (random() - 0.5) * 11, Math.sin(angle) * radius * 0.7], i * 3);
    seed.set([random(), random(), random(), i >= shaped ? 1 : 0], i * 4);
  }
  attribute("core", core, 3);
  attribute("start", start, 3);
  attribute("seed", seed, 4);

  const shardMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: shardVertex,
    fragmentShader: shardFragment,
    side: THREE.DoubleSide,
  });
  const shards = new THREE.Mesh(geometry, shardMaterial);
  shards.frustumCulled = false;
  scene.add(shards);

  const quad = new THREE.PlaneGeometry(1, 1);
  const backMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: backVertex,
    fragmentShader: backFragment,
    depthWrite: false,
  });
  const back = new THREE.Mesh(quad, backMaterial);
  back.frustumCulled = false;
  back.renderOrder = -1;
  scene.add(back);

  const dustCount = small ? 450 : 1100;
  const dustSeed = new Float32Array(dustCount * 4).map(random);
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(dustCount * 3), 3));
  dustGeometry.setAttribute("seed", new THREE.BufferAttribute(dustSeed, 4));
  const dustMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: dustVertex,
    fragmentShader: dustFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(dustGeometry, dustMaterial);
  dust.frustumCulled = false;
  scene.add(dust);

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: small ? 0 : 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.45, 0.74);
  composer.addPass(bloom);

  let width = 1;
  let height = 1;
  let quality = 1;
  const pointer = { x: 0, y: 0, on: false };
  const tilt = new THREE.Vector2();
  let burstAge = 99;

  const draw = () => {
    const t = uniforms.intro.value;
    const since = t - SHATTER_AT;
    uniforms.flash.value = since >= 0 ? Math.exp(-since * 5.5) * (small ? 0.24 : 0.42) : 0;
    uniforms.burst.value = Math.sin(Math.min(burstAge / 1.1, 1) * Math.PI) * Math.exp(-burstAge * 1.4) * 1.6;
    uniforms.wave.value = burstAge * 1.2;
    // Câmera: aproxima durante a abertura, treme no impacto e depois acompanha o ponteiro.
    const approach = 1 - Math.pow(1 - Math.min(t / SHATTER_AT, 1), 2);
    const shake = since >= 0 ? Math.exp(-since * 5) * 0.14 : 0;
    camera.position.set(
      tilt.x * 0.45 + Math.sin(t * 61) * shake,
      tilt.y * 0.3 + Math.cos(t * 53) * shake,
      DISTANCE + (1 - approach) * 5,
    );
    camera.lookAt(0, 0, 0);
    bloom.strength = 0.5 + uniforms.flash.value * 0.5;
    composer.render();
  };

  const resize = () => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    width = box.width;
    height = box.height;
    const ratio = Math.min(window.devicePixelRatio, small ? 1.4 : 1.5) * quality;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    const aspect = width / height;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    uniforms.aspect.value = aspect;
    uniforms.pixelRatio.value = ratio;
    // Onde o desenho fica: à direita em telas largas, no alto em telas estreitas.
    const viewH = 2 * DISTANCE * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const viewW = viewH * aspect;
    let x = 0.74;
    let y = 0.52;
    let size = Math.min(viewH * 0.34, viewW * 0.215);
    if (width <= 700) {
      x = 0.5;
      y = 0.7;
      size = Math.min(viewH * 0.2, viewW * 0.43);
      // Telas muito estreitas: o texto sobe, então o desenho encolhe.
      if (width <= 360) {
        y = 0.76;
        size = viewH * 0.145;
      }
    } else if (width <= 1100) {
      x = 0.73;
      y = 0.63;
      size = Math.min(viewH * 0.27, viewW * 0.25);
    }
    uniforms.center.value.set((x - 0.5) * viewW, (y - 0.5) * viewH, 0);
    uniforms.shapeScale.value = size;
    // O brilho começa no centro e acompanha o desenho depois do estilhaço.
    glowTarget.set(x, y);
    moveGlow();
    draw();
  };

  const glowTarget = new THREE.Vector2(0.5, 0.5);
  const moveGlow = () => {
    const k = THREE.MathUtils.smoothstep(uniforms.intro.value, SHATTER_AT + 0.4, SETTLED_AT);
    uniforms.glowAt.value.set(
      THREE.MathUtils.lerp(0.5, glowTarget.x, k),
      THREE.MathUtils.lerp(0.5, glowTarget.y, k),
    );
  };

  // Capítulos
  let held = 0;
  let revealed = false;
  const goTo = (chapter: number) => {
    if (chapter === uniforms.to.value) return;
    uniforms.from.value = uniforms.to.value;
    uniforms.to.value = chapter;
    uniforms.morph.value = options.animate ? 0 : 1;
    held = 0;
    options.onChapter(chapter);
    if (!options.animate) draw();
  };
  const reveal = () => {
    if (revealed || uniforms.intro.value < SHATTER_AT + 0.15) return;
    revealed = true;
    options.onReveal();
  };

  const step = (delta: number) => {
    uniforms.time.value += delta;
    uniforms.intro.value += delta;
    reveal();
    moveGlow();
    burstAge += delta;
    if (uniforms.intro.value > SETTLED_AT) {
      uniforms.morph.value = Math.min(uniforms.morph.value + delta / MORPH, 1);
      held += delta;
      if (held > HOLD) goTo((uniforms.to.value + 1) % SHAPES.length);
    }
    const k = 1 - Math.exp(-delta * 5);
    const settled = uniforms.intro.value > SETTLED_AT;
    tilt.x += ((pointer.on && settled ? pointer.x : 0) - tilt.x) * k * 0.5;
    tilt.y += ((pointer.on && settled ? pointer.y : 0) - tilt.y) * k * 0.5;
    uniforms.pointerOn.value += ((pointer.on ? 1 : 0) - uniforms.pointerOn.value) * k;
    const halfH = DISTANCE * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    uniforms.pointer.value.x += (pointer.x * halfH * camera.aspect - uniforms.pointer.value.x) * k * 1.6;
    uniforms.pointer.value.y += (pointer.y * halfH - uniforms.pointer.value.y) * k * 1.6;
    uniforms.scroll.value = Math.min(Math.max(window.scrollY / height, 0), 1);
  };

  let frame = 0;
  let last = 0;
  let paused = false;
  let visible = true;
  let lost = false;
  let slow = 0;
  let frames = 0;

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const elapsed = last ? (now - last) / 1000 : 0;
    last = now;
    // Reduz a resolução se o aparelho não acompanhar.
    if (elapsed) {
      slow += elapsed > 0.028 ? 1 : 0;
      if (++frames === 90) {
        if (slow > 55 && quality > 0.55) {
          quality *= 0.75;
          resize();
        }
        frames = slow = 0;
      }
    }
    step(elapsed);
    draw();
  };
  const sync = () => {
    cancelAnimationFrame(frame);
    last = 0;
    if (options.animate && !paused && visible && !lost && !document.hidden) frame = requestAnimationFrame(tick);
  };

  const locate = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - box.left) / box.width) * 2 - 1;
    pointer.y = 1 - ((event.clientY - box.top) / box.height) * 2;
    return Math.abs(pointer.y) <= 1;
  };
  const onMove = (event: PointerEvent) => {
    pointer.on = locate(event) && event.pointerType === "mouse";
  };
  const onLeave = () => (pointer.on = false);
  const onDown = (event: PointerEvent) => {
    if ((event.target as Element).closest("a, button")) return;
    if (locate(event) && uniforms.intro.value > SETTLED_AT) burstAge = 0;
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  visibility.observe(canvas);
  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    options.onLive(false);
    options.onReveal();
    sync();
  };
  const onRestored = () => {
    lost = false;
    draw();
    options.onLive(true);
    sync();
  };
  const area = canvas.closest("section") ?? canvas;
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pointermove", onMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);
  area.addEventListener("pointerdown", onDown as EventListener);

  if (!options.animate) uniforms.time.value = 3;
  resize();
  options.onLive(true);
  reveal();
  sync();

  return {
    setPaused(next) {
      paused = next;
      sync();
    },
    goTo(chapter) {
      if (uniforms.intro.value < SETTLED_AT) uniforms.intro.value = SETTLED_AT;
      reveal();
      goTo(chapter);
    },
    skip() {
      uniforms.intro.value = Math.max(uniforms.intro.value, SETTLED_AT);
      reveal();
      moveGlow();
      draw();
    },
    dispose() {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibility.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      area.removeEventListener("pointerdown", onDown as EventListener);
      [geometry, gem, shardMaterial, quad, backMaterial, dustGeometry, dustMaterial, bloom, composer, target, renderer].forEach(
        (item) => item.dispose(),
      );
      renderer.forceContextLoss();
    },
  };
}
