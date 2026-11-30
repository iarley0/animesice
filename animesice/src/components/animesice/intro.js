/**
 * Intro pixel art da logo, em Three.js.
 *
 *   import { tocarIntro } from './intro.js';
 *   await tocarIntro({ esperar: carregarMeuSite() });
 *
 * A cena é desenhada em baixa resolução e ampliada por um fator inteiro,
 * sem suavização: cada pixel virtual vira um quadrado exato na tela.
 */
import * as THREE from 'three';

const PADRAO = {
  container: '#intro',     // seletor ou elemento; é criado se não existir
  fundo: '#080C12',        // cor de fundo do tema
  alturaLogo: 96,          // altura da logo em pixels virtuais (menor = mais "pixelado")
  fps: 30,                 // quadros por segundo da animação (12 a 60)
  esperar: null,           // Promise: a intro só sai quando ela terminar
  maxEspera: 10,           // segundos: sai mesmo que "esperar" não termine
  permitirPular: true,     // clique ou tecla pula a intro
};

const CHAVE_EXECUCAO = '__animesiceIntroExecution';

// Polígonos medidos na logo original (grade de 500x500), de trás para a frente.
const PECAS = {
  chifreE: { pivo: [175, 288], faces: [
    ['#00828F', [112.5,100, 187.3,200, 198,251.25, 172.5,294, 149.7,273.25]],
    ['#00B8D4', [112.5,100, 162.5,212.8, 149.7,273.25]],
  ]},
  chifreD: { pivo: [325, 288], faces: [
    ['#0091EA', [400,125, 364,293, 294,346, 300.5,290, 312.5,225.3]],
    ['#3FC4FF', [400,125, 350,250, 312.5,225.3]],
  ]},
  centro: { pivo: [250, 237], faces: [
    ['#00E5FF', [250,50, 250,425, 175.5,287.75]],
    ['#83FFFF', [250,50, 325,287.5, 250,425]],
    ['#DFF7F9', [250,50, 250,425, 230.25,287.25]],
  ]},
  blocoE: { pivo: [156, 345], faces: [
    ['#00AFFE', [175.5,287.75, 212.2,375.2, 137.8,400, 100,324.7]],
    ['#83FFFF', [175.5,287.75, 149.75,337.8, 100,324.7]],
  ]},
  blocoD: { pivo: [344, 356], faces: [
    ['#0091EA', [325,287.5, 412.5,300, 350.2,424.7, 275.3,400.2, 301,342.2]],
    ['#DFF7F9', [325,287.5, 412.5,300, 362.75,337.55]],
  ]},
};
const CENTRO = [250, 237];
const ALTURA_ORIGINAL = 375;

// Linha do tempo (segundos)
const T_IMPACTO = 1.75;
const T_FIM = 2.9;
const T_SAIDA = 0.7;

const rgb = (hex) => new THREE.Vector3(
  ...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
const clamp = (v) => Math.min(1, Math.max(0, v));
const fase = (t, a, b) => clamp((t - a) / (b - a));
const saiCubico = (x) => 1 - (1 - x) ** 3;
const entraCubico = (x) => x ** 3;
const saiComVolta = (x) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
const mistura = (a, b, x) => a + (b - a) * x;
// Pseudoaleatório determinístico
const acaso = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// Arredonda cada vértice para a grade de pixels virtuais
const VERT_PECA = /* glsl */`
  void main() {
    vec4 mundo = modelMatrix * vec4(position, 1.0);
    mundo.xy = floor(mundo.xy + 0.5);
    gl_Position = projectionMatrix * viewMatrix * mundo;
  }`;
const FRAG_PECA = /* glsl */`
  uniform vec3 cor;
  uniform float brilho;
  void main() { gl_FragColor = vec4(mix(cor, vec3(1.0), brilho), 1.0); }`;

const VERT_PIXEL = /* glsl */`
  attribute vec3 cor;
  varying vec3 vCor;
  void main() { vCor = cor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG_PIXEL = /* glsl */`
  varying vec3 vCor;
  void main() { gl_FragColor = vec4(vCor, 0.5); }`;

const VERT_TELA = /* glsl */`
  void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG_TELA = /* glsl */`
  uniform sampler2D cena;
  uniform vec3 fundo;
  uniform float escala, brilhoPos, saida;
  uniform vec2 desloc, centro, tamanho;

  float bayer2(vec2 p) { p = mod(p, 2.0); return mod(2.0 * p.x + 3.0 * p.y, 4.0); }
  float bayer4(vec2 p) { return (4.0 * bayer2(p) + bayer2(floor(p / 2.0)) + 0.5) / 16.0; }

  void main() {
    vec2 p = floor((gl_FragCoord.xy + desloc) / escala);   // pixel virtual
    vec4 c = texelFetch(cena, ivec2(p), 0);
    bool logo = c.a > 0.75;
    vec3 final = c.a > 0.25 ? c.rgb : fundo;

    // faixa de luz diagonal sobre a logo
    if (logo) {
      float d = abs((p.x - centro.x) + (p.y - centro.y) * 0.5 - brilhoPos);
      if (d < 4.0 || (d < 9.0 && mod(p.x + p.y, 2.0) < 1.0)) final = mix(final, vec3(1.0), 0.75);
    }

    // saída em pontilhado: revela o site do centro para as bordas
    if (saida > 0.0) {
      vec2 bloco = floor(p / 4.0);
      float dist = length(bloco * 4.0 - centro) / length(tamanho * 0.5);
      float limite = logo ? 0.6 + 0.38 * bayer4(p)
                          : 0.72 * min(dist, 1.0) + 0.26 * bayer4(bloco);
      if (saida >= limite) { gl_FragColor = vec4(0.0); return; }
      if (!logo && limite - saida < 0.022) final = vec3(0.0, 0.898, 1.0);
    }
    gl_FragColor = vec4(final, 1.0);
  }`;

/** Lote de quadrados de pixel (estrelas, faíscas, rastros). */
class Pixels {
  constructor(max, ordem) {
    this.max = max;
    this.pos = new Float32Array(max * 18);
    this.cor = new Float32Array(max * 18);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('cor', new THREE.BufferAttribute(this.cor, 3));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT_PIXEL, fragmentShader: FRAG_PIXEL,
      depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    });
    this.malha = new THREE.Mesh(this.geo, this.mat);
    this.malha.frustumCulled = false;
    this.malha.renderOrder = ordem;
    this.n = 0;
  }
  por(x, y, tam, c) {
    if (this.n >= this.max) return;
    const a = Math.round(x - tam / 2), b = Math.round(y - tam / 2), d = a + tam, e = b + tam;
    const i = this.n++ * 18;
    this.pos.set([a,b,0, d,b,0, d,e,0, a,b,0, d,e,0, a,e,0], i);
    for (let k = 0; k < 6; k++) this.cor.set([c.x, c.y, c.z], i + k * 3);
  }
  enviar() {
    this.geo.setDrawRange(0, this.n * 6);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.cor.needsUpdate = true;
    this.n = 0;
  }
}

function executarIntro(opcoes = {}) {
  const o = { ...PADRAO, ...opcoes };
  let el = typeof o.container === 'string' ? document.querySelector(o.container) : o.container;
  const criado = !el;

  if (!el) {
    el = document.createElement('div');
    el.id = 'intro';
    document.body.appendChild(el);
  }
  el.dataset.iniciada = '1';
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, {
    position: 'fixed', inset: '0', zIndex: '99999', overflow: 'hidden',
    background: o.fundo, touchAction: 'none',
  });

  let pronto = !o.esperar;
  if (o.esperar) {
    Promise.resolve(o.esperar)
      .catch((erro) => console.error('[intro] "esperar" falhou:', erro))
      .finally(() => { pronto = true; });
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false });
  } catch (erro) {
    console.warn('[intro] WebGL indisponível:', erro);
    if (criado) el.remove();
    document.documentElement.removeAttribute('data-intro-pending');
    return Promise.resolve();
  }
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;image-rendering:pixelated';
  el.appendChild(canvas);

  const reduzido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const cena = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, -1000, 1000);

  // ---------- peças da logo ----------
  const s = o.alturaLogo / ALTURA_ORIGINAL;
  const paraPixel = (x, y) => [Math.round((x - CENTRO[0]) * s), Math.round((CENTRO[1] - y) * s)];
  const pecas = {};
  let ordem = 1;
  for (const [nome, { pivo, faces }] of Object.entries(PECAS)) {
    const grupo = new THREE.Group();
    const [px, py] = paraPixel(...pivo);
    const materiais = faces.map(([hex, pts]) => {
      const v = [];
      for (let i = 0; i < pts.length; i += 2) {
        const [x, y] = paraPixel(pts[i], pts[i + 1]);
        v.push(new THREE.Vector2(x - px, y - py));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(v);
      geo.setIndex(THREE.ShapeUtils.triangulateShape(v, []).flat());
      const mat = new THREE.ShaderMaterial({
        vertexShader: VERT_PECA, fragmentShader: FRAG_PECA,
        uniforms: { cor: { value: rgb(hex) }, brilho: { value: 0 } },
        depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      });
      const malha = new THREE.Mesh(geo, mat);
      malha.renderOrder = ordem++;
      malha.frustumCulled = false;
      grupo.add(malha);
      return mat;
    });
    cena.add(grupo);
    pecas[nome] = { grupo, materiais, px, py };
  }

  const atras = new Pixels(300, 0);
  const frente = new Pixels(400, 100);
  cena.add(atras.malha, frente.malha);

  const COR = {
    branco: rgb('#DFF7F9'), claro: rgb('#83FFFF'), ciano: rgb('#00E5FF'),
    azul: rgb('#0091EA'), escuro: rgb('#12466b'),
  };
  const PALETA = [COR.branco, COR.claro, COR.ciano, COR.azul];

  // ---------- passagem final (ampliação inteira) ----------
  const alvo = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false,
  });
  const tela = new THREE.ShaderMaterial({
    vertexShader: VERT_TELA, fragmentShader: FRAG_TELA,
    uniforms: {
      cena: { value: alvo.texture }, fundo: { value: rgb(o.fundo) },
      escala: { value: 1 }, brilhoPos: { value: -9999 }, saida: { value: 0 },
      desloc: { value: new THREE.Vector2() }, centro: { value: new THREE.Vector2() },
      tamanho: { value: new THREE.Vector2() },
    },
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  });
  const cenaTela = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), tela);
  cenaTela.add(quad);

  let vw = 1, vh = 1, cx = 0, cy = 0, sujo = true;
  function redimensionar() {
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(1, Math.round(el.clientWidth * dpr));
    const H = Math.max(1, Math.round(el.clientHeight * dpr));
    const escala = Math.max(1, Math.floor(Math.min(W, H) / (o.alturaLogo * 1.75)));
    vw = Math.ceil(W / escala);
    vh = Math.ceil(H / escala);
    cx = Math.floor(vw / 2);
    cy = Math.floor(vh / 2);
    renderer.setSize(W, H, false);
    canvas.style.width = `${W / dpr}px`;
    canvas.style.height = `${H / dpr}px`;
    alvo.setSize(vw, vh);
    camera.right = vw;
    camera.top = vh;
    camera.updateProjectionMatrix();
    const u = tela.uniforms;
    u.escala.value = escala;
    u.desloc.value.set(Math.floor((vw * escala - W) / 2), Math.floor((vh * escala - H) / 2));
    u.centro.value.set(cx, cy);
    u.tamanho.value.set(vw, vh);
    sujo = true;
  }
  window.addEventListener('resize', redimensionar);
  redimensionar();

  // ---------- animação: tudo é função do tempo ----------
  function posicaoBloco(lado, t) {
    const x = entraCubico(fase(t, 1.3, T_IMPACTO));
    const p = pecas[lado < 0 ? 'blocoE' : 'blocoD'];
    return [
      mistura(p.px + lado * vw * 0.55, p.px, x),
      mistura(p.py - vh * 0.4, p.py, x),
      x,
    ];
  }

  function desenhar(t, saida, aguardando) {
    const u = o.alturaLogo / 96; // proporção dos efeitos
    const dt = t - T_IMPACTO;
    let ox = cx, oy = cy;
    if (!reduzido) {
      if (dt >= 0 && dt < 0.3) { // tremor do impacto
        const f = Math.floor(t * 30), amp = 4 * u * (1 - dt / 0.3);
        ox += Math.round((acaso(f) - 0.5) * amp);
        oy += Math.round((acaso(f + 50) - 0.5) * amp * 2);
      }
      if (t > 2.2) oy += Math.round(Math.sin((t - 2.2) * 3) * 1.4); // flutuação
    }

    const impacto = dt >= 0 ? 1 - fase(dt, 0, 0.35) : 0;
    const piscar = (v) => Math.ceil(clamp(v) * 4) / 4; // brilho em degraus

    const pose = (nome, visivel, x, y, sx, sy, rz, ry, brilho) => {
      const p = pecas[nome];
      p.grupo.visible = visivel;
      p.grupo.position.set(ox + x, oy + y, 0);
      p.grupo.scale.set(sx, sy, 1);
      p.grupo.rotation.set(0, ry, rz);
      for (const m of p.materiais) m.uniforms.brilho.value = piscar(Math.max(brilho, impacto * 0.9));
    };

    // cristal central: nasce como um feixe e se abre
    const sobe = saiCubico(fase(t, 0.42, 0.72));
    const abre = fase(t, 0.75, 1.15);
    const c = pecas.centro;
    pose('centro', t >= 0.42, c.px, c.py,
      abre > 0 ? mistura(0.03, 1, saiComVolta(abre)) : 0.03, Math.max(0.02, sobe),
      0, 0, 1 - fase(t, 0.75, 1.2));

    // chifres saem de trás do cristal
    for (const [nome, lado] of [['chifreE', -1], ['chifreD', 1]]) {
      const p = pecas[nome];
      const k = fase(t, 0.98, 1.45), e = saiComVolta(k);
      pose(nome, t >= 0.98, mistura(p.px * 0.3, p.px, e), p.py,
        mistura(0.2, 1, e), mistura(0.2, 1, e), lado * 0.9 * (1 - e), 0, 1 - k);
    }

    // blocos voam de fora e batem no lugar
    for (const [nome, lado] of [['blocoE', -1], ['blocoD', 1]]) {
      const [x, y, k] = posicaoBloco(lado, t);
      pose(nome, t >= 1.3, x, y, 1, 1, lado * (1 - k) * 2.5, (1 - k) * Math.PI * 2, 0);
      if (!reduzido && t > 1.32 && t < T_IMPACTO + 0.2) { // rastro
        for (let i = 1; i <= 14; i++) {
          const antes = t - i * 0.014;
          if (antes < 1.3 || antes > T_IMPACTO) continue;
          const [rx, ry] = posicaoBloco(lado, antes);
          const j = (acaso(i * 7 + lado) - 0.5) * 18 * u;
          atras.por(ox + rx + j, oy + ry - j * 0.6, i < 5 ? 3 : i < 9 ? 2 : 1, PALETA[Math.min(3, i >> 2)]);
        }
      }
    }

    // estrelas de fundo
    for (let i = 0; i < 70; i++) {
      const pisca = Math.sin(t * (2 + acaso(i + 9) * 4) + i);
      if (pisca < -0.2) continue;
      const x = Math.floor(acaso(i) * vw), y = Math.floor((acaso(i + 100) * vh + t * (2 + (i % 3) * 2)) % vh);
      atras.por(x + 0.5, y + 0.5, 1, pisca > 0.85 ? COR.azul : COR.escuro);
    }

    // semente: um ponto de luz em cruz
    if (t < 0.55) {
      const braco = Math.floor(fase(t, 0.05, 0.42) * 7 * u);
      if (t > 0.3 || Math.floor(t * 14) % 2 === 0) {
        frente.por(cx, cy, 2, COR.branco);
        for (let i = 2; i <= braco; i++) {
          const cor = i < braco / 2 ? COR.claro : COR.ciano;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) frente.por(cx + dx * i + 0.5, cy + dy * i + 0.5, 1, cor);
        }
      }
    }

    if (!reduzido && dt >= 0) {
      // anel de pixels
      if (dt < 0.55) {
        const raio = (20 + saiCubico(dt / 0.55) * 100) * u;
        for (let i = 0; i < 80; i++) {
          if (dt > 0.3 && i % 2) continue;
          const a = (i / 80) * Math.PI * 2;
          frente.por(cx + Math.cos(a) * raio, cy + Math.sin(a) * raio * 0.75, dt < 0.2 ? 2 : 1, dt < 0.25 ? COR.claro : COR.azul);
        }
      }
      // faíscas
      for (let i = 0; i < 90; i++) {
        const vida = 0.35 + acaso(i + 3) * 0.6;
        if (dt > vida) continue;
        const lado = i % 2 ? 1 : -1;
        const a = (acaso(i + 1) - 0.5) * 2.6 + (lado < 0 ? Math.PI : 0);
        const v = (35 + acaso(i + 2) * 110) * u;
        const freio = (1 - Math.exp(-dt * 3)) / 3;
        frente.por(
          cx + lado * 26 * u + Math.cos(a) * v * freio,
          cy - 13 * u + Math.sin(a) * v * freio - 55 * u * dt * dt,
          dt < vida * 0.4 ? 2 : 1, PALETA[i % 4]);
      }
    }

    // cintilações nas pontas
    [[250, 50], [112, 100], [400, 125], [412, 300]].forEach(([x, y], i) => {
      const k = (t - 2.25 - i * 0.17) % 1.6;
      if (k < 0 || k > 0.3) return;
      const [px, py] = paraPixel(x, y);
      const r = Math.round(Math.sin((k / 0.3) * Math.PI) * 4 * u);
      for (let d = 0; d <= r; d++)
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
          frente.por(ox + px + dx * d + 0.5, oy + py + dy * d + 0.5, 1, COR.branco);
    });

    // três pontinhos enquanto o site carrega
    if (aguardando) {
      for (let i = 0; i < 3; i++) {
        const ativo = Math.floor(t * 5) % 3 === i;
        frente.por(cx + (i - 1) * 7, cy - o.alturaLogo * 0.68, 3, ativo ? COR.claro : COR.escuro);
      }
    }

    const varre = (t - 2.1) % 1.8;
    tela.uniforms.brilhoPos.value = !reduzido && t > 2.1 && varre < 0.55
      ? mistura(-o.alturaLogo, o.alturaLogo, varre / 0.55) : -9999;
    tela.uniforms.saida.value = saida;

    atras.enviar();
    frente.enviar();
    renderer.setRenderTarget(alvo);
    renderer.render(cena, camera);
    renderer.setRenderTarget(null);
    renderer.render(cenaTela, camera);
  }

  // ---------- laço principal ----------
  return new Promise((resolver) => {
    let t = reduzido ? 2.2 : 0; // tempo da pose
    let decorrido = 0, anterior = null, inicioSaida = null, quadroAnterior = -1, raf = 0, encerrada = false;

    const pular = (evento) => {
      if (!o.permitirPular) return;
      if (evento instanceof KeyboardEvent && (evento.altKey || evento.ctrlKey || evento.metaKey)) return;
      evento.preventDefault();
      evento.stopImmediatePropagation();
      t = Math.max(t, T_FIM);
    };
    el.addEventListener('pointerdown', pular);
    window.addEventListener('keydown', pular, true);

    function terminar() {
      if (encerrada) return;
      encerrada = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', redimensionar);
      el.removeEventListener('pointerdown', pular);
      window.removeEventListener('keydown', pular, true);
      canvas.removeEventListener('webglcontextlost', perderContexto);
      cena.traverse((obj) => { obj.geometry?.dispose(); obj.material?.dispose(); });
      quad.geometry.dispose();
      tela.dispose();
      alvo.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (criado) {
        el.remove();
      } else {
        el.replaceChildren();
        el.style.cssText = '';
        delete el.dataset.iniciada;
      }
      resolver();
    }

    function perderContexto(evento) {
      evento.preventDefault();
      terminar();
    }
    canvas.addEventListener('webglcontextlost', perderContexto, { once: true });

    function quadro(agora) {
      try {
        // limita o salto: se a aba ficar oculta, a animação continua de onde parou
        const delta = anterior === null ? 0 : Math.min(0.1, (agora - anterior) / 1000);
        anterior = agora;
        decorrido += delta;
        if (!reduzido) t += delta;
        const fimDaPose = reduzido ? decorrido >= 0.8 : t >= T_FIM;
        const liberado = pronto || decorrido >= o.maxEspera;
        if (inicioSaida === null && fimDaPose && liberado) {
          inicioSaida = decorrido;
          el.style.pointerEvents = 'none';
        }
        const saida = inicioSaida === null ? 0 : (decorrido - inicioSaida) / T_SAIDA;
        if (saida >= 1) return terminar();

        const n = Math.floor(decorrido * o.fps);
        if (n !== quadroAnterior || sujo) {
          quadroAnterior = n;
          sujo = false;
          if (reduzido) {
            desenhar(t, 0, !liberado);
            if (saida > 0) el.style.opacity = String(1 - saida);
          } else {
            desenhar(Math.floor(t * o.fps) / o.fps, saida, fimDaPose && !liberado);
            if (saida > 0) el.style.background = 'transparent';
          }
        }
        raf = requestAnimationFrame(quadro);
      } catch (erro) {
        console.warn('[intro] Falha ao reproduzir:', erro);
        terminar();
      }
    }
    raf = requestAnimationFrame(quadro);
  });
}

export function tocarIntro(opcoes = {}) {
  window[CHAVE_EXECUCAO] ??= Promise.resolve().then(() => executarIntro(opcoes));
  return window[CHAVE_EXECUCAO];
}
