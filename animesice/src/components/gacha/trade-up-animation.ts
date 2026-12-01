import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import {
  GACHA_RARITY_COLORS,
  GACHA_RARITY_LABELS,
  GACHA_TIERS,
  type GachaTier,
} from "./trade-up-helpers";

const CARD_HEIGHT = 2.4;
const CARD_RATIO = 3 / 4;
const PHASE_DURATIONS: Record<Exclude<TradeUpPhase, "final">, number> = {
  entrada: 1.35,
  carga: 2.4,
  fusao: 1.15,
  suspense: 0.8,
  revelacao: 1.8,
};

export type TradeUpPhase =
  | "entrada"
  | "carga"
  | "fusao"
  | "suspense"
  | "revelacao"
  | "final";

export interface TradeUpCardVisual {
  imagem: string | null;
  nome: string;
  raridade: GachaTier;
  condicao: string;
  foil: string;
  imagemOculta?: boolean;
}

export interface TradeUpResultVisual {
  imagem: string | null;
  nome: string;
  imagemOculta?: boolean;
}

export interface TradeUpAnimationOptions {
  container: HTMLElement;
  movimentoReduzido: boolean;
  aoMudarFase?: (
    fase: TradeUpPhase,
    info: { origem: GachaTier; destino: GachaTier },
  ) => void;
}

interface AnimationExecution {
  origem: GachaTier;
  destino: GachaTier;
  fases: Exclude<TradeUpPhase, "final">[];
  fase: TradeUpPhase;
  tempoFase: number;
  tempoTotal: number;
  assetsProntos: boolean;
  resultadoPronto: boolean;
  pular: boolean;
  resultado: TradeUpResultVisual | null;
  resolver: (resultado: TradeUpResultVisual) => void;
  rejeitar: (erro: Error) => void;
  texturas: THREE.Texture[];
}

interface CardMesh {
  group: THREE.Group;
  front: THREE.Mesh;
  back: THREE.Mesh;
  frontMaterial: THREE.MeshBasicMaterial;
  backMaterial: THREE.MeshBasicMaterial;
}

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));
const easeOut = (value: number) => 1 - (1 - clamp(value)) ** 3;
const easeIn = (value: number) => clamp(value) ** 3;
const mix = (start: number, end: number, value: number) =>
  start + (end - start) * value;

function rarityFromIndex(index: number): GachaTier {
  return GACHA_TIERS[index] ?? "RARA";
}

function loadImage(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function drawCover(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;
  context.drawImage(
    image,
    (width - drawWidth) / 2,
    (height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
}

function drawBadge(
  context: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  color: string,
  align: CanvasTextAlign,
) {
  context.font = "700 26px sans-serif";
  const paddingX = 12;
  const width = context.measureText(label).width + paddingX * 2;
  const left = align === "right" ? x - width : x;
  context.fillStyle = "rgba(8, 12, 18, 0.88)";
  context.fillRect(left, y, width, 42);
  context.fillStyle = color;
  context.textAlign = align;
  context.textBaseline = "middle";
  context.fillText(label, align === "right" ? x - paddingX : x + paddingX, y + 21);
}

function makeFrontTexture(
  image: HTMLImageElement | null,
  card: TradeUpCardVisual,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 750;
  canvas.height = 1000;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não foi possível gerar a textura da carta.");

  const color = GACHA_RARITY_COLORS[card.raridade];
  if (image) {
    drawCover(context, image, canvas.width, canvas.height);
  } else {
    const fill = context.createLinearGradient(0, 0, canvas.width, canvas.height);
    fill.addColorStop(0, "#15243a");
    fill.addColorStop(1, "#080c12");
    context.fillStyle = fill;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#38E8DA";
    context.font = "700 74px sans-serif";
    context.fillText(card.imagemOculta ? "???" : "sem arte", 375, 500);
  }

  const vignette = context.createLinearGradient(0, 0, 0, canvas.height);
  vignette.addColorStop(0, "rgba(4, 7, 12, 0.48)");
  vignette.addColorStop(0.2, "transparent");
  vignette.addColorStop(0.74, "transparent");
  vignette.addColorStop(1, "rgba(4, 7, 12, 0.56)");
  context.fillStyle = vignette;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.strokeStyle = color;
  context.lineWidth = 12;
  context.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  drawBadge(context, GACHA_RARITY_LABELS[card.raridade], 24, 24, color, "left");
  if (card.foil !== "NORMAL") {
    drawBadge(context, card.foil, canvas.width - 24, 24, "#E8EEF7", "right");
  }
  drawBadge(context, card.condicao, canvas.width - 24, canvas.height - 66, "#E8EEF7", "right");

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeBackTexture(image: HTMLImageElement | null): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 750;
  canvas.height = 1000;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não foi possível gerar a textura do verso.");

  if (image) {
    drawCover(context, image, canvas.width, canvas.height);
  } else {
    const fill = context.createLinearGradient(100, 0, 650, 1000);
    fill.addColorStop(0, "#101d30");
    fill.addColorStop(0.55, "#080c12");
    fill.addColorStop(1, "#172f48");
    context.fillStyle = fill;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const glow = context.createRadialGradient(375, 500, 10, 375, 500, 370);
    glow.addColorStop(0, "rgba(56, 232, 218, 0.3)");
    glow.addColorStop(1, "transparent");
    context.fillStyle = glow;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "rgba(56, 232, 218, 0.4)";
    context.lineWidth = 4;
    context.strokeRect(46, 46, 658, 908);
    context.strokeStyle = "rgba(255, 255, 255, 0.1)";
    context.strokeRect(56, 56, 638, 888);
    context.fillStyle = "rgba(8, 12, 18, 0.3)";
    context.fillRect(57, 57, 636, 886);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "rgba(56, 232, 218, 0.9)";
    context.font = "700 66px sans-serif";
    context.fillText("ANIMESICE", 375, 500);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não foi possível gerar a luz da animação.");
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,255,255,0.95)");
  gradient.addColorStop(0.18, "rgba(255,255,255,0.5)");
  gradient.addColorStop(0.48, "rgba(255,255,255,0.12)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class TradeUpAnimation {
  private readonly container: HTMLElement;
  private readonly reducedMotion: boolean;
  private readonly onPhase?: TradeUpAnimationOptions["aoMudarFase"];
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly sourceCards: CardMesh[] = [];
  private readonly resultCard: CardMesh;
  private readonly core: THREE.Mesh;
  private readonly coreGlow: THREE.Sprite;
  private readonly particles: THREE.Points;
  private readonly rings: THREE.Mesh[] = [];
  private readonly background: THREE.Mesh;
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.Material>();
  private readonly textures = new Set<THREE.Texture>();
  private readonly resizeObserver: ResizeObserver;
  private execution: AnimationExecution | null = null;
  private hasPlayed = false;
  private frameId = 0;
  private previousFrame = 0;
  private disposed = false;
  private contextLost = false;
  private resultColor = new THREE.Color("#38E8DA");
  private sourceColor = new THREE.Color("#38E8DA");

  constructor(options: TradeUpAnimationOptions) {
    this.container = options.container;
    this.reducedMotion = options.movimentoReduzido;
    this.onPhase = options.aoMudarFase;
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    this.renderer.domElement.className =
      "pointer-events-none absolute inset-0 h-full w-full";
    this.container.appendChild(this.renderer.domElement);

    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.72, 0.45, 0.9);
    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.camera.position.z = 11;
    const uniforms = {
      time: { value: 0 },
      color: { value: this.sourceColor },
      targetColor: { value: this.resultColor },
    };
    const backgroundGeometry = new THREE.PlaneGeometry(1, 1);
    const backgroundMaterial = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float time;
        uniform vec3 color;
        uniform vec3 targetColor;
        void main() {
          vec2 point = (vUv - 0.5) * vec2(1.0, 1.25);
          float radius = length(point);
          float nebula = exp(-radius * 4.0) * (0.65 + 0.35 * sin(time * 0.4));
          float stars = step(0.997, fract(sin(dot(floor(vUv * 120.0), vec2(12.9898, 78.233))) * 43758.5453));
          vec3 shade = mix(color, targetColor, 0.28);
          vec3 base = vec3(0.003, 0.006, 0.014) + shade * nebula * 0.16;
          base += vec3(stars * 0.16);
          gl_FragColor = vec4(base, 1.0);
        }
      `,
      depthWrite: false,
      depthTest: false,
    });
    this.background = new THREE.Mesh(backgroundGeometry, backgroundMaterial);
    this.background.position.z = -7;
    this.background.renderOrder = -10;
    this.scene.add(this.background);
    this.geometries.add(backgroundGeometry);
    this.materials.add(backgroundMaterial);

    const glowTexture = makeGlowTexture();
    this.textures.add(glowTexture);
    this.coreGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: this.sourceColor,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.coreGlow.scale.set(4.5, 4.5, 1);
    this.coreGlow.position.z = 0.05;
    this.scene.add(this.coreGlow);
    this.materials.add(this.coreGlow.material);

    const coreGeometry = new THREE.SphereGeometry(0.35, 32, 24);
    const coreMaterial = new THREE.MeshBasicMaterial({
      color: "#F4FFFF",
      transparent: true,
      opacity: 0.9,
    });
    this.core = new THREE.Mesh(coreGeometry, coreMaterial);
    this.core.renderOrder = 5;
    this.scene.add(this.core);
    this.geometries.add(coreGeometry);
    this.materials.add(coreMaterial);

    const particleGeometry = new THREE.BufferGeometry();
    const positions = new Float32Array(1500 * 3);
    const seeds = new Float32Array(1500);
    for (let index = 0; index < seeds.length; index += 1) {
      seeds[index] = Math.random();
      const angle = Math.random() * Math.PI * 2;
      const radius = 2 + Math.random() * 6;
      positions[index * 3] = Math.cos(angle) * radius;
      positions[index * 3 + 1] = Math.sin(angle) * radius;
      positions[index * 3 + 2] = (Math.random() - 0.5) * 2;
    }
    particleGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );
    particleGeometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 1));
    const particleMaterial = new THREE.PointsMaterial({
      color: this.sourceColor,
      size: 0.045,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.particles = new THREE.Points(particleGeometry, particleMaterial);
    this.particles.renderOrder = 2;
    this.scene.add(this.particles);
    this.geometries.add(particleGeometry);
    this.materials.add(particleMaterial);

    for (let index = 0; index < 3; index += 1) {
      const geometry = new THREE.TorusGeometry(1, 0.008, 6, 96);
      const material = new THREE.MeshBasicMaterial({
        color: this.resultColor,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(geometry, material);
      ring.visible = false;
      this.scene.add(ring);
      this.rings.push(ring);
      this.geometries.add(geometry);
      this.materials.add(material);
    }

    const cardGeometry = new THREE.PlaneGeometry(
      CARD_HEIGHT * CARD_RATIO,
      CARD_HEIGHT,
    );
    this.geometries.add(cardGeometry);
    this.resultCard = this.makeCard(cardGeometry);
    this.resultCard.group.visible = false;
    this.scene.add(this.resultCard.group);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.renderer.domElement.addEventListener(
      "webglcontextlost",
      this.onContextLost,
      false,
    );
    this.resize();
  }

  play({
    raridade,
    cartas,
    resultado,
    verso,
  }: {
    raridade: GachaTier;
    cartas: TradeUpCardVisual[];
    resultado: Promise<TradeUpResultVisual> | TradeUpResultVisual;
    verso?: string | null;
  }): Promise<TradeUpResultVisual> {
    const fail = (message: string) =>
      Promise.reject(new Error(`TradeUp: ${message}`));
    Promise.resolve(resultado).catch(() => {});
    if (this.disposed) return fail("a instância já foi descartada.");
    if (this.execution) return fail("já existe uma animação em andamento.");
    if (this.hasPlayed) return fail("esta instância já foi utilizada.");
    const rarityIndex = GACHA_TIERS.indexOf(raridade);
    const destination = GACHA_TIERS[rarityIndex + 1];
    if (!destination) return fail("cartas Galácticas não podem fazer trade up.");
    if (cartas.length !== 4) return fail("envie exatamente 4 cartas.");

    return new Promise((resolve, reject) => {
      const execution: AnimationExecution = {
        origem: raridade,
        destino: destination,
        fases: ["entrada", "carga", "fusao", "suspense", "revelacao"],
        fase: "entrada",
        tempoFase: 0,
        tempoTotal: 0,
        assetsProntos: false,
        resultadoPronto: false,
        pular: false,
        resultado: null,
        resolver: resolve,
        rejeitar: reject,
        texturas: [],
      };
      this.hasPlayed = true;
      this.execution = execution;
      this.resetScene(raridade, destination);
      this.startLoop();

      void Promise.all([
        loadImage(verso ?? null),
        ...cartas.map((card) => loadImage(card.imagem)),
      ])
        .then(([backImage, ...frontImages]) => {
          if (this.execution !== execution) return;
          const backTexture = makeBackTexture(backImage);
          execution.texturas.push(backTexture);
          for (let index = 0; index < cartas.length; index += 1) {
            const frontTexture = makeFrontTexture(
              frontImages[index] ?? null,
              cartas[index]!,
            );
            execution.texturas.push(frontTexture);
            this.sourceCards[index]!.frontMaterial.map = frontTexture;
            this.sourceCards[index]!.frontMaterial.needsUpdate = true;
            this.sourceCards[index]!.backMaterial.map = backTexture;
            this.sourceCards[index]!.backMaterial.needsUpdate = true;
          }
          this.resultCard.backMaterial.map = backTexture;
          this.resultCard.backMaterial.needsUpdate = true;
          execution.assetsProntos = true;
          this.setPhase(execution, "entrada");
        })
        .catch((cause: unknown) => this.failExecution(execution, cause));

      void Promise.resolve(resultado)
        .then(async (value) => {
          if (!value) throw new Error("resultado vazio.");
          const image = await loadImage(value.imagem);
          if (this.execution !== execution) return;
          const texture = makeFrontTexture(image, {
            ...value,
            raridade: destination,
            condicao: "",
            foil: "NORMAL",
          });
          execution.texturas.push(texture);
          this.resultCard.frontMaterial.map = texture;
          this.resultCard.frontMaterial.needsUpdate = true;
          execution.resultado = value;
          execution.resultadoPronto = true;
          if (this.reducedMotion || execution.pular) this.revealImmediately(execution);
        })
        .catch((cause: unknown) => this.failExecution(execution, cause));
    });
  }

  pular() {
    const execution = this.execution;
    if (!execution || execution.fase === "final") return;
    execution.pular = true;
    if (execution.resultadoPronto) this.revealImmediately(execution);
  }

  continuar() {
    const execution = this.execution;
    if (!execution || execution.fase !== "final" || !execution.resultado) return;
    this.execution = null;
    this.stopLoop();
    this.disposeExecutionTextures(execution);
    execution.resolver(execution.resultado);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.execution) {
      this.failExecution(
        this.execution,
        new Error("TradeUp: animação cancelada."),
      );
    }
    this.stopLoop();
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener(
      "webglcontextlost",
      this.onContextLost,
    );
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
        this.geometries.add(object.geometry);
      }
      if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
        const material = object.material;
        for (const item of Array.isArray(material) ? material : [material]) {
          this.materials.add(item);
        }
      }
    });
    this.textures.forEach((texture) => texture.dispose());
    this.materials.forEach((material) => material.dispose());
    this.geometries.forEach((geometry) => geometry.dispose());
    this.composer.dispose();
    this.composer.passes.forEach((pass) => pass.dispose?.());
    this.renderer.dispose();
    if (this.contextLost) this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private readonly onContextLost = (event: Event) => {
    event.preventDefault();
    this.contextLost = true;
    if (this.execution) {
      this.failExecution(
        this.execution,
        new Error("TradeUp: o contexto WebGL foi interrompido."),
      );
    }
  };

  private makeCard(geometry: THREE.PlaneGeometry): CardMesh {
    const frontMaterial = new THREE.MeshBasicMaterial({
      color: "#FFFFFF",
      map: null,
      side: THREE.DoubleSide,
    });
    const backMaterial = new THREE.MeshBasicMaterial({
      color: "#FFFFFF",
      map: null,
      side: THREE.DoubleSide,
    });
    const front = new THREE.Mesh(geometry, frontMaterial);
    const back = new THREE.Mesh(geometry, backMaterial);
    back.rotation.y = Math.PI;
    back.position.z = -0.01;
    const group = new THREE.Group();
    group.add(front, back);
    return { group, front, back, frontMaterial, backMaterial };
  }

  private resetScene(source: GachaTier, target: GachaTier) {
    this.sourceCards.forEach((card) => {
      this.scene.remove(card.group);
    });
    this.sourceCards.length = 0;
    const cardGeometry = this.resultCard.front.geometry as THREE.PlaneGeometry;
    for (let index = 0; index < 4; index += 1) {
      const card = this.makeCard(cardGeometry);
      this.sourceCards.push(card);
      this.scene.add(card.group);
    }
    this.sourceColor.set(GACHA_RARITY_COLORS[source]);
    this.resultColor.set(GACHA_RARITY_COLORS[target]);
    (this.core.material as THREE.MeshBasicMaterial).color.copy(this.resultColor);
    this.coreGlow.material.color.copy(this.sourceColor);
    (this.particles.material as THREE.PointsMaterial).color.copy(this.sourceColor);
    const uniforms = (this.background.material as THREE.ShaderMaterial).uniforms;
    uniforms.color.value = this.sourceColor;
    uniforms.targetColor.value = this.resultColor;
    const targetIndex = GACHA_TIERS.indexOf(target);
    this.rings.forEach((ring, index) => {
      ring.visible = index < Math.max(0, targetIndex - 2);
      (ring.material as THREE.MeshBasicMaterial).color.copy(this.resultColor);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0;
    });
    this.resultCard.group.visible = false;
  }

  private resize() {
    if (this.disposed) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const distance = this.camera.position.z - this.background.position.z;
    const visibleHeight =
      2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * distance;
    this.background.scale.set(visibleHeight * this.camera.aspect, visibleHeight, 1);
    this.composer.render();
  }

  private startLoop() {
    if (this.frameId) return;
    this.previousFrame = performance.now();
    this.frameId = requestAnimationFrame(this.renderFrame);
  }

  private stopLoop() {
    if (!this.frameId) return;
    cancelAnimationFrame(this.frameId);
    this.frameId = 0;
  }

  private readonly renderFrame = (now: number) => {
    if (this.disposed || this.contextLost) return;
    const delta = Math.min((now - this.previousFrame) / 1000, 0.05);
    this.previousFrame = now;
    this.update(delta);
    this.composer.render();
    this.frameId = requestAnimationFrame(this.renderFrame);
  };

  private update(delta: number) {
    const execution = this.execution;
    const elapsed = execution?.tempoTotal ?? 0;
    const phaseElapsed = execution?.tempoFase ?? 0;
    if (execution?.assetsProntos && execution.fase !== "final") {
      execution.tempoTotal += delta;
      execution.tempoFase += delta;
      if (execution.fase === "carga" && execution.tempoFase >= PHASE_DURATIONS.carga) {
        if (execution.resultadoPronto) this.nextPhase(execution);
      } else if (
        execution.fase !== "carga" &&
        execution.tempoFase >= PHASE_DURATIONS[execution.fase]
      ) {
        this.nextPhase(execution);
      }
    }

    const phase = execution?.fase ?? "entrada";
    const phaseProgress = execution
      ? clamp(phaseElapsed / (PHASE_DURATIONS[phase as keyof typeof PHASE_DURATIONS] || 1))
      : 0;
    const targetIndex = execution ? GACHA_TIERS.indexOf(execution.destino) : 0;
    const now = elapsed + delta;
    const orbitAngle =
      phase === "carga"
        ? phaseElapsed * mix(0.15, 2.4, phaseProgress * phaseProgress)
        : phase === "fusao"
          ? 2.4 * 2.4 + phaseElapsed * 4.5
          : 0;
    const orbitRadius = phase === "fusao" ? 1 - easeIn(phaseProgress) : 1;
    const layoutScale = clamp(this.camera.aspect, 0.58, 1);
    const horizontalScale = Math.min(1, this.camera.aspect);

    this.sourceCards.forEach((card, index) => {
      const angle = index * Math.PI * 0.5 - Math.PI / 2 + orbitAngle;
      const entryProgress = phase === "entrada"
        ? easeOut(clamp(phaseElapsed / 0.85 - index * 0.12))
        : 1;
      const scale = phase === "entrada"
        ? mix(0.48, 1, entryProgress)
        : phase === "fusao"
          ? mix(1, 0.12, easeIn(phaseProgress))
          : phase === "suspense" || phase === "revelacao" || phase === "final"
            ? 0
            : 1;
      card.group.visible = phase !== "suspense" && phase !== "revelacao" && phase !== "final";
      card.group.position.set(
        Math.cos(angle) * 2.9 * horizontalScale * orbitRadius,
        Math.sin(angle) * 2.15 * layoutScale * orbitRadius,
        index * 0.025,
      );
      card.group.rotation.set(
        Math.sin(now * 0.6 + index) * 0.08,
        Math.sin(now * 0.9 + index * 1.7) * 0.16,
        Math.sin(now + index * 2.2) * 0.035,
      );
      card.group.scale.setScalar(Math.max(0.001, scale * layoutScale));
    });

    const pulse =
      phase === "suspense" ? 1 + Math.abs(Math.sin(phaseElapsed * 7)) * 0.45 : 1;
    this.core.scale.setScalar(
      phase === "carga"
        ? 1.2 + phaseProgress * 1.7
        : phase === "fusao"
          ? 3 + phaseProgress * 1.5
          : phase === "suspense"
            ? mix(4.5, 1.4, phaseProgress) * pulse
            : phase === "revelacao"
              ? mix(4, 0.1, easeOut(phaseProgress))
              : phase === "final"
                ? 0.001
                : 1,
    );
    this.coreGlow.scale.setScalar(this.core.scale.x * 2.8);
    this.coreGlow.material.opacity =
      phase === "final" ? 0 : phase === "revelacao" ? 1 - phaseProgress : 0.32;
    this.coreGlow.material.color.copy(
      phase === "revelacao" || phase === "final"
        ? this.resultColor
        : this.sourceColor,
    );

    const particleGeometry = this.particles.geometry;
    const positions = particleGeometry.getAttribute("position") as THREE.BufferAttribute;
    const seeds = particleGeometry.getAttribute("seed") as THREE.BufferAttribute;
    for (let index = 0; index < positions.count; index += 1) {
      const seed = seeds.getX(index);
      const angle = seed * Math.PI * 2 + now * (phase === "fusao" ? 0.9 : 0.12);
      const radius =
        phase === "fusao"
          ? mix(6.5, 0.6, phaseProgress) * (0.25 + (index % 9) / 12)
          : phase === "revelacao"
            ? mix(1, 8, easeOut(phaseProgress)) * (0.25 + (index % 11) / 12)
            : 2 + (index % 100) / 16;
      positions.setXYZ(
        index,
        Math.cos(angle) * radius,
        Math.sin(angle) * radius,
        Math.sin(now + seed * 12) * 1.2,
      );
    }
    positions.needsUpdate = true;
    (this.particles.material as THREE.PointsMaterial).color.copy(
      phase === "revelacao" || phase === "final"
        ? this.resultColor
        : this.sourceColor,
    );
    (this.particles.material as THREE.PointsMaterial).opacity =
      phase === "final" ? 0.42 : phase === "revelacao" ? 1 - phaseProgress * 0.25 : 0.72;

    this.rings.forEach((ring, index) => {
      const ringMaterial = ring.material as THREE.MeshBasicMaterial;
      const progress = phase === "revelacao"
        ? clamp((phaseProgress - index * 0.12) / 0.76)
        : phase === "final"
          ? 1
          : 0;
      ring.visible = targetIndex >= 3 && progress > 0 && progress < 1;
      ring.position.set(0, 0, -0.12 - index * 0.04);
      ring.scale.setScalar(0.3 + easeOut(progress) * (4 + index * 1.6));
      ring.rotation.set(1.28, Math.sin(now * 0.3 + index) * 0.5, now * 0.35);
      ringMaterial.opacity = (1 - progress) * 0.76;
    });

    const revealProgress = phase === "revelacao"
      ? phaseProgress
      : phase === "final"
        ? 1
        : 0;
    this.resultCard.group.visible = revealProgress > 0 || phase === "final";
    if (this.resultCard.group.visible) {
      const lift = easeOut(revealProgress);
      const flip = easeOut(clamp((phaseElapsed - 0.15) / 1.45));
      this.resultCard.group.scale.setScalar(
        phase === "final" ? 1.38 : Math.max(0.001, easeOut(revealProgress / 0.52) * 1.38),
      );
      this.resultCard.group.position.set(
        0,
        mix(-0.15, 0.55, lift) + Math.sin(now * 1.5) * 0.07 * (phase === "final" ? 1 : lift),
        0.3,
      );
      this.resultCard.group.rotation.set(
        phase === "final" ? 0 : Math.sin(now * 0.7) * 0.08,
        phase === "final" ? 0 : (1 - flip) * Math.PI * 3 + Math.sin(now * 0.8) * 0.08,
        0,
      );
    }

    const backgroundUniforms = (this.background.material as THREE.ShaderMaterial).uniforms;
    backgroundUniforms.time.value = now;
    this.bloom.strength = 0.5 + targetIndex * 0.07 + (phase === "revelacao" ? 0.35 : 0);
    if (!this.reducedMotion && phase === "revelacao") {
      const shake = (1 - phaseProgress) * (0.025 + targetIndex * 0.012);
      this.camera.position.x = Math.sin(now * 71) * shake;
      this.camera.position.y = Math.cos(now * 59) * shake;
    } else {
      this.camera.position.x = 0;
      this.camera.position.y = 0;
    }
  }

  private nextPhase(execution: AnimationExecution) {
    if (execution.pular && execution.resultadoPronto) {
      this.revealImmediately(execution);
      return;
    }
    const currentIndex = execution.fases.indexOf(execution.fase as Exclude<TradeUpPhase, "final">);
    const next = execution.fases[currentIndex + 1];
    if (next) {
      this.setPhase(execution, next);
      return;
    }
    if (execution.resultadoPronto) this.setPhase(execution, "final");
  }

  private revealImmediately(execution: AnimationExecution) {
    if (!execution.resultadoPronto) return;
    this.sourceCards.forEach((card) => {
      card.group.visible = false;
      card.group.scale.setScalar(0.001);
    });
    this.core.scale.setScalar(0.001);
    this.setPhase(execution, "final");
    this.composer.render();
  }

  private setPhase(execution: AnimationExecution, phase: TradeUpPhase) {
    execution.fase = phase;
    execution.tempoFase = 0;
    try {
      this.onPhase?.(phase, {
        origem: execution.origem,
        destino: execution.destino,
      });
    } catch (error) {
      console.error("TradeUp: falha no callback de fase.", error);
    }
  }

  private failExecution(execution: AnimationExecution, cause: unknown) {
    if (this.execution !== execution) return;
    this.execution = null;
    this.stopLoop();
    this.disposeExecutionTextures(execution);
    const error =
      cause instanceof Error ? cause : new Error("Não foi possível animar o Trade-up.");
    execution.rejeitar(error);
  }

  private disposeExecutionTextures(execution: AnimationExecution) {
    execution.texturas.forEach((texture) => texture.dispose());
    execution.texturas.length = 0;
  }
}
