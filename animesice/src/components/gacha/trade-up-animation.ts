import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { isOptimizableImageUrl } from "@/lib/url";
import {
  GACHA_RARITY_LABELS,
  GACHA_TIERS,
  type GachaTier,
} from "./trade-up-helpers";
import {
  FRAG_AURA,
  FRAG_CARTA,
  FRAG_FEIXE,
  FRAG_FUNDO,
  FRAG_NUCLEO,
  FRAG_ONDA,
  FRAG_PARTICULAS,
  FRAG_RAIOS,
  TRADE_UP_EFFECTS,
  TRADE_UP_RARITY_PALETTE,
  VERT_FUNDO,
  VERT_PARTICULAS,
  VERT_UV,
  type TradeUpEffectPreset,
  type TradeUpPaletteEntry,
} from "./trade-up-shaders";

const CARD_HEIGHT = 2.4;
const DEFAULT_CARD_RATIO = 3 / 4;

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
  condicao?: string;
  foil?: string;
  edicao?: number;
  imagemOculta?: boolean;
}

export interface TradeUpAnimationOptions {
  container: HTMLElement;
  movimentoReduzido: boolean;
  proporcao?: number;
  aoMudarFase?: (
    fase: TradeUpPhase,
    info: { origem: GachaTier; destino: GachaTier },
  ) => void;
}

interface QualityProfile {
  dprCap: number;
  desiredSamples: number;
  particleScale: number;
}

interface AnimationExecution {
  origem: GachaTier;
  destino: GachaTier;
  origemPaleta: TradeUpPaletteEntry;
  destinoPaleta: TradeUpPaletteEntry;
  fx: TradeUpEffectPreset;
  fase: TradeUpPhase | "carregando";
  t: number;
  total: number;
  giro: number;
  pronto: boolean;
  pular: boolean;
  resultado: TradeUpResultVisual | null;
  resolver: (resultado: TradeUpResultVisual) => void;
  rejeitar: (erro: Error) => void;
  texturas: THREE.Texture[];
}

interface CardRig {
  grupo: THREE.Group;
  frente: THREE.ShaderMaterial;
  verso: THREE.ShaderMaterial;
  aura: THREE.ShaderMaterial;
}

const limitar = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const suave = (t: number) => {
  const x = limitar(t);
  return x * x * (3 - 2 * x);
};
const saiCubico = (t: number) => 1 - Math.pow(1 - limitar(t), 3);
const entraCubico = (t: number) => Math.pow(limitar(t), 3);
const saiElastico = (t: number) => {
  const x = limitar(t);
  const c = 1.4;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};

function detectQualityProfile(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
): QualityProfile {
  try {
    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info") as {
      UNMASKED_RENDERER_WEBGL: number;
    } | null;
    const rendererStr = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? "")
      : String(gl.getParameter(gl.RENDERER) ?? "");
    if (/swiftshader|llvmpipe|software|mesa offscreen|microsoft basic/i.test(rendererStr)) {
      return { dprCap: 1, desiredSamples: 0, particleScale: 0.4 };
    }
  } catch {
    /* fallback abaixo */
  }
  if (typeof window !== "undefined") {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches;
    if (coarse || Math.min(window.innerWidth, window.innerHeight) < 640) {
      return { dprCap: 1.5, desiredSamples: 2, particleScale: 0.7 };
    }
  }
  return { dprCap: 1.75, desiredSamples: 4, particleScale: 1 };
}

function loadRawImage(
  src: string,
  crossOrigin?: string,
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    if (crossOrigin) image.crossOrigin = crossOrigin;
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

async function loadImageWithProxy(
  src: string | null | undefined,
): Promise<HTMLImageElement | null> {
  if (!src) return null;
  if (src.startsWith("http") && isOptimizableImageUrl(src)) {
    const proxied = `/_next/image?url=${encodeURIComponent(src)}&w=640&q=85`;
    const viaProxy = await loadRawImage(proxied);
    if (viaProxy) return viaProxy;
    return loadRawImage(src, "anonymous");
  }
  return loadRawImage(src, src.startsWith("http") ? "anonymous" : undefined);
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  w: number,
  h: number,
) {
  const natW = image.naturalWidth || image.width || w;
  const natH = image.naturalHeight || image.height || h;
  const scale = Math.max(w / natW, h / natH);
  const drawW = natW * scale;
  const drawH = natH * scale;
  ctx.drawImage(image, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawPillBadge(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  textColor: string,
  borderColor: string,
  align: "left" | "right",
) {
  ctx.font = '700 20px system-ui, -apple-system, "Segoe UI", sans-serif';
  const padX = 12;
  const pillH = 34;
  const pillW = Math.ceil(ctx.measureText(label).width) + padX * 2;
  const left = align === "right" ? x - pillW : x;

  roundedRectPath(ctx, left, y, pillW, pillH, 9);
  ctx.fillStyle = "rgba(6, 9, 18, 0.84)";
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(label, align === "right" ? x - padX : x + padX, y + pillH / 2 + 1);
}

function fitEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (maxWidth <= 20) return "";
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function makeFrontTexture(
  image: HTMLImageElement | null,
  card: {
    raridade: GachaTier;
    nome: string;
    condicao: string;
    foil: string;
    imagemOculta?: boolean;
  },
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  const w = 600;
  const h = 800;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("TradeUp: contexto 2D indisponível.");

  const paleta = TRADE_UP_RARITY_PALETTE[card.raridade];
  const tierIdx = Math.max(0, GACHA_TIERS.indexOf(card.raridade));

  if (image && !card.imagemOculta) {
    ctx.save();
    if (card.foil === "GOLD") {
      ctx.filter = "sepia(0.85) saturate(1.55) contrast(1.06) brightness(0.94)";
    } else if (card.foil === "INK") {
      ctx.filter = "grayscale(1) contrast(1.28) brightness(0.72)";
    }
    drawCover(ctx, image, w, h);
    ctx.restore();
  } else {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#101628");
    bg.addColorStop(0.55, "#080b14");
    bg.addColorStop(1, "#141c33");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w / 2, h * 0.44, 10, w / 2, h * 0.44, w * 0.56);
    glow.addColorStop(0, `${paleta.cor}aa`);
    glow.addColorStop(0.48, `${paleta.cor}28`);
    glow.addColorStop(1, `${paleta.cor}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const sides = 3 + tierIdx;
    const rings: Array<[number, string]> = [
      [154, paleta.cor],
      [96, paleta.cor2],
      [44, "#ffffff"],
    ];
    for (const [radius, color] of rings) {
      ctx.beginPath();
      for (let i = 0; i < sides; i += 1) {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
        const px = w / 2 + Math.cos(a) * radius;
        const py = h * 0.44 + Math.sin(a) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = `${color}40`;
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.fill();
      ctx.stroke();
    }

    if (card.imagemOculta) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = paleta.cor2;
      ctx.font = '800 56px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillText("???", w / 2, h * 0.44);
    }
  }

  // Vinheta sutil topo/base para leitura nítida dos selos sem escurecer o centro
  const topScrim = ctx.createLinearGradient(0, 0, 0, 140);
  topScrim.addColorStop(0, "rgba(4, 7, 14, 0.72)");
  topScrim.addColorStop(1, "rgba(4, 7, 14, 0)");
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, w, 140);

  const bottomScrim = ctx.createLinearGradient(0, h - 180, 0, h);
  bottomScrim.addColorStop(0, "rgba(4, 7, 14, 0)");
  bottomScrim.addColorStop(1, "rgba(4, 7, 14, 0.86)");
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, h - 180, w, 180);

  // Moldura interna arredondada alinhada ao SDF de FRAG_CARTA
  ctx.save();
  ctx.globalAlpha = 0.48;
  roundedRectPath(ctx, 16, 16, w - 32, h - 32, 22);
  ctx.strokeStyle = paleta.cor2;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Selos superiores dentro da margem segura do canto arredondado
  drawPillBadge(
    ctx,
    GACHA_RARITY_LABELS[card.raridade],
    28,
    28,
    paleta.cor2,
    `${paleta.cor}88`,
    "left",
  );

  const foilUpper = card.foil.trim().toUpperCase();
  if (foilUpper && foilUpper !== "NORMAL") {
    drawPillBadge(
      ctx,
      foilUpper,
      w - 28,
      28,
      "#f4f7ff",
      "rgba(255, 255, 255, 0.36)",
      "right",
    );
  }

  const condClean = card.condicao.trim();
  let reservedRight = 28;
  if (condClean) {
    drawPillBadge(
      ctx,
      condClean,
      w - 28,
      h - 62,
      "#f4f7ff",
      "rgba(255, 255, 255, 0.28)",
      "right",
    );
    ctx.font = '700 20px system-ui, -apple-system, "Segoe UI", sans-serif';
    reservedRight += Math.ceil(ctx.measureText(condClean).width) + 38;
  }

  const nome = card.nome.trim();
  if (nome) {
    ctx.font = '700 24px system-ui, -apple-system, "Segoe UI", sans-serif';
    const fitted = fitEllipsis(ctx, nome, w - 28 - reservedRight);
    if (fitted) {
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "#f7f9ff";
      ctx.fillText(fitted, 28, h - 45);
      ctx.shadowBlur = 0;
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function makeBackTexture(
  image: HTMLImageElement | null,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  const w = 600;
  const h = 800;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("TradeUp: contexto 2D indisponível.");

  if (image) {
    drawCover(ctx, image, w, h);
    ctx.save();
    ctx.globalAlpha = 0.35;
    roundedRectPath(ctx, 16, 16, w - 32, h - 32, 22);
    ctx.strokeStyle = "#38e8da";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  } else {
    const bg = ctx.createLinearGradient(60, 0, w - 60, h);
    bg.addColorStop(0, "#111834");
    bg.addColorStop(0.52, "#070a14");
    bg.addColorStop(1, "#132944");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w / 2, h / 2, 12, w / 2, h / 2, w * 0.52);
    glow.addColorStop(0, "rgba(56, 232, 218, 0.32)");
    glow.addColorStop(1, "rgba(56, 232, 218, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    roundedRectPath(ctx, 26, 26, w - 52, h - 52, 20);
    ctx.strokeStyle = "rgba(56, 232, 218, 0.45)";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.strokeStyle = "rgba(116, 168, 255, 0.35)";
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i += 1) {
      ctx.rotate(Math.PI / 6);
      const size = 210 - i * 16;
      ctx.strokeRect(-size / 2, -size / 2, size, size);
    }
    ctx.restore();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(216, 252, 255, 0.9)";
    ctx.font = '800 44px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText("ANIMESICE", w / 2, h / 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

export class TradeUpAnimation {
  private readonly container: HTMLElement;
  private readonly reducedMotion: boolean;
  private readonly proporcao: number;
  private readonly onPhase?: TradeUpAnimationOptions["aoMudarFase"];
  private readonly renderer: THREE.WebGLRenderer;
  private readonly flashEl: HTMLDivElement;
  private readonly quality: QualityProfile;
  private readonly anisotropy: number;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;

  private readonly cor = new THREE.Color();
  private readonly cor2 = new THREE.Color();
  private readonly origemCor = new THREE.Color();
  private readonly origemCor2 = new THREE.Color();
  private readonly destinoCor = new THREE.Color();
  private readonly destinoCor2 = new THREE.Color();
  private readonly vazia: THREE.DataTexture;

  private readonly fundo: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly raios: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly nucleo: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly feixes: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private readonly ondas: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private readonly aneis: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  private readonly poeira: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly succao: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly explosao: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly galaxia: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly cartas: CardRig[];
  private readonly nova: CardRig;

  private readonly pointerTarget = new THREE.Vector2();
  private readonly pointerCurrent = new THREE.Vector2();
  private readonly resizeObserver: ResizeObserver;

  private execution: AnimationExecution | null = null;
  private hasPlayed = false;
  private frameId = 0;
  private previousFrame = 0;
  private disposed = false;
  private contextLost = false;
  private rx = 3.1;
  private ry = 2.25;
  private yFinal = 0.68;
  private revealScale = 1.3;
  private ringScale = 2.2;
  private distancia = 8.5;
  private lastCorHex = "";
  private lastCor2Hex = "";

  constructor(options: TradeUpAnimationOptions) {
    this.container = options.container;
    this.reducedMotion = options.movimentoReduzido;
    this.proporcao = options.proporcao ?? DEFAULT_CARD_RATIO;
    this.onPhase = options.aoMudarFase;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    this.renderer.domElement.className =
      "pointer-events-none absolute inset-0 block h-full w-full";
    this.container.appendChild(this.renderer.domElement);

    this.flashEl = document.createElement("div");
    this.flashEl.setAttribute("aria-hidden", "true");
    this.flashEl.style.cssText =
      "position:absolute;inset:0;pointer-events:none;opacity:0;mix-blend-mode:screen;background:radial-gradient(circle at 50% 44%,#fff 0%,var(--tu-cor,#38e8da) 38%,transparent 80%)";
    this.container.appendChild(this.flashEl);

    const gl = this.renderer.getContext();
    this.quality = detectQualityProfile(gl);
    const maxSamples = this.renderer.capabilities.isWebGL2
      ? Number(gl.getParameter((gl as WebGL2RenderingContext).MAX_SAMPLES) || 0)
      : 0;
    const samples = Math.min(this.quality.desiredSamples, maxSamples);
    this.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.45, 0.95);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.vazia = new THREE.DataTexture(new Uint8Array([20, 20, 30, 255]), 1, 1);
    this.vazia.needsUpdate = true;

    const cores = () => ({ cor: { value: this.cor }, cor2: { value: this.cor2 } });
    const u = <T,>(value: T): THREE.IUniform<T> => ({ value });

    const createAdditive = (
      fragmentShader: string,
      uniforms: Record<string, THREE.IUniform>,
      extra: { depthTest?: boolean; side?: number } = {},
    ) =>
      new THREE.ShaderMaterial({
        vertexShader: VERT_UV,
        fragmentShader,
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        ...extra,
      });

    const plano = new THREE.PlaneGeometry(1, 1);
    const addMesh = <M extends THREE.Material>(
      mat: M,
      order: number,
      geo: THREE.BufferGeometry = plano,
    ): THREE.Mesh<THREE.BufferGeometry, M> => {
      const mesh = new THREE.Mesh<THREE.BufferGeometry, M>(geo, mat);
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      return mesh;
    };

    this.fundo = addMesh(
      new THREE.ShaderMaterial({
        vertexShader: VERT_FUNDO,
        fragmentShader: FRAG_FUNDO,
        uniforms: {
          ...cores(),
          forca: u(1),
          tempo: u(0),
          aspecto: u(1),
          galaxia: u(0),
        },
        depthTest: false,
        depthWrite: false,
      }),
      -10,
    );

    this.raios = addMesh(
      createAdditive(FRAG_RAIOS, {
        ...cores(),
        forca: u(0),
        tempo: u(0),
        arco: u(0),
      }),
      -6,
    );
    this.raios.position.set(0, 0.3, -1.6);
    this.raios.scale.setScalar(15);

    this.nucleo = addMesh(
      createAdditive(
        FRAG_NUCLEO,
        { ...cores(), forca: u(0), tempo: u(0) },
        { depthTest: false },
      ),
      5,
    );

    const geoFeixe = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
    this.feixes = [0, 1, 2, 3].map((i) =>
      addMesh(
        createAdditive(FRAG_FEIXE, {
          cor: { value: this.cor2 },
          forca: u(0),
          tempo: u(0),
          semente: u(i * 7.3),
        }),
        -2,
        geoFeixe,
      ),
    );

    this.ondas = [0, 1, 2, 3].map(() =>
      addMesh(
        createAdditive(
          FRAG_ONDA,
          { cor: { value: this.cor2 }, forca: u(0) },
          { depthTest: false },
        ),
        6,
      ),
    );

    const geoAnel = new THREE.TorusGeometry(1, 0.008, 6, 128);
    this.aneis = [0, 1, 2].map(() =>
      addMesh(
        new THREE.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
        3,
        geoAnel,
      ),
    );

    const createParticles = (
      modo: number,
      baseCount: number,
      tamanho: number,
      order: number,
    ) => {
      const qtd = Math.max(16, Math.round(baseCount * this.quality.particleScale));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(qtd * 3), 3),
      );
      const sementes = new Float32Array(qtd * 4);
      for (let i = 0; i < sementes.length; i += 1) sementes[i] = Math.random();
      geo.setAttribute("semente", new THREE.BufferAttribute(sementes, 4));
      const points = new THREE.Points(
        geo,
        new THREE.ShaderMaterial({
          vertexShader: VERT_PARTICULAS,
          fragmentShader: FRAG_PARTICULAS,
          uniforms: {
            ...cores(),
            tempo: u(0),
            escala: u(1),
            forca: u(0),
            idade: u(-1),
            tamanho: u(tamanho),
            modo: u(modo),
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      points.frustumCulled = false;
      points.renderOrder = order;
      this.scene.add(points);
      return points;
    };

    this.poeira = createParticles(0, 700, 0.06, -5);
    this.succao = createParticles(1, 900, 0.07, 4);
    this.explosao = createParticles(2, 1800, 0.09, 4);
    this.galaxia = createParticles(3, 5000, 0.06, -4);
    this.galaxia.position.set(0, 0.25, -2.4);
    this.galaxia.rotation.set(-0.75, 0.25, 0);

    const L = this.proporcao;
    const geoCarta = new THREE.PlaneGeometry(CARD_HEIGHT * L, CARD_HEIGHT);
    const geoAura = new THREE.PlaneGeometry(
      CARD_HEIGHT * (L + 0.8),
      CARD_HEIGHT * 1.8,
    );
    const createCardRig = (): CardRig => {
      const grupo = new THREE.Group();
      const makeFace = () =>
        new THREE.ShaderMaterial({
          vertexShader: VERT_UV,
          fragmentShader: FRAG_CARTA,
          transparent: true,
          side: THREE.FrontSide,
          uniforms: {
            ...cores(),
            mapa: u<THREE.Texture>(this.vazia),
            tempo: u(0),
            proporcao: u(L),
            borda: u(0),
            holo: u(0),
            arco: u(0),
            clarao: u(0),
            dissolver: u(0),
            inclinacao: u(0),
          },
        });
      const frente = makeFace();
      const verso = makeFace();
      const mf = new THREE.Mesh(geoCarta, frente);
      const mv = new THREE.Mesh(geoCarta, verso);
      mv.rotation.y = Math.PI;
      const auraMat = createAdditive(
        FRAG_AURA,
        {
          cor: { value: this.cor },
          forca: u(0),
          proporcao: u(L),
          tempo: u(0),
        },
        { side: THREE.DoubleSide },
      );
      const aura = new THREE.Mesh(geoAura, auraMat);
      aura.position.z = -0.01;
      aura.renderOrder = 1;
      mf.renderOrder = 2;
      mv.renderOrder = 2;
      grupo.visible = false;
      grupo.add(aura, mf, mv);
      this.scene.add(grupo);
      return { grupo, frente, verso, aura: auraMat };
    };

    this.cartas = [0, 1, 2, 3].map(createCardRig);
    this.nova = createCardRig();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.renderer.domElement.addEventListener(
      "webglcontextlost",
      this.onContextLost,
      false,
    );
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.onVisibilityChange);
    }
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
        origemPaleta: TRADE_UP_RARITY_PALETTE[raridade],
        destinoPaleta: TRADE_UP_RARITY_PALETTE[destination],
        fx: TRADE_UP_EFFECTS[destination],
        fase: "carregando",
        t: 0,
        total: 0,
        giro: 0,
        pronto: false,
        pular: false,
        resultado: null,
        resolver: resolve,
        rejeitar: reject,
        texturas: [],
      };
      this.hasPlayed = true;
      this.execution = execution;
      this.origemCor.set(execution.origemPaleta.cor);
      this.origemCor2.set(execution.origemPaleta.cor2);
      this.destinoCor.set(execution.destinoPaleta.cor);
      this.destinoCor2.set(execution.destinoPaleta.cor2);
      this.pointerTarget.set(0, 0);
      this.pointerCurrent.set(0, 0);
      this.applyColors(0);
      this.resize();
      this.draw(execution, 0);
      this.composer.render();
      this.startLoop();

      const onFailure = (cause: unknown) => this.failExecution(execution, cause);

      void Promise.all([
        loadImageWithProxy(verso),
        ...cartas.map((card) =>
          card.imagemOculta ? Promise.resolve(null) : loadImageWithProxy(card.imagem),
        ),
      ])
        .then(([backImage, ...frontImages]) => {
          if (this.execution !== execution || this.disposed) return;
          const backTex = makeBackTexture(backImage, this.anisotropy);
          execution.texturas.push(backTex);
          for (let i = 0; i < cartas.length; i += 1) {
            const frontTex = makeFrontTexture(
              frontImages[i] ?? null,
              cartas[i]!,
              this.anisotropy,
            );
            execution.texturas.push(frontTex);
            this.cartas[i]!.frente.uniforms.mapa.value = frontTex;
            this.cartas[i]!.verso.uniforms.mapa.value = backTex;
          }
          this.nova.verso.uniforms.mapa.value = backTex;
          if (execution.fase === "final") {
            if (!this.contextLost) {
              this.draw(execution, 0);
              this.composer.render();
            }
          } else if (execution.pronto && (execution.pular || this.reducedMotion)) {
            this.revealImmediately(execution);
          } else {
            this.setPhase(execution, "entrada");
          }
        })
        .catch(onFailure);

      void Promise.resolve(resultado)
        .then(async (value) => {
          if (!value) throw new Error("TradeUp: resultado vazio.");
          const artImage = value.imagemOculta
            ? null
            : await loadImageWithProxy(value.imagem);
          if (this.execution !== execution || this.disposed) return;
          const resultTex = makeFrontTexture(
            artImage,
            {
              raridade: destination,
              nome: value.nome,
              condicao: value.condicao ?? "",
              foil: value.foil ?? "NORMAL",
              imagemOculta: value.imagemOculta,
            },
            this.anisotropy,
          );
          execution.texturas.push(resultTex);
          this.nova.frente.uniforms.mapa.value = resultTex;
          execution.resultado = value;
          execution.pronto = true;
          if (this.reducedMotion || execution.pular) {
            this.revealImmediately(execution);
          }
        })
        .catch(onFailure);
    });
  }

  pular() {
    const execution = this.execution;
    if (!execution || execution.fase === "final") return;
    execution.pular = true;
    if (execution.pronto) this.revealImmediately(execution);
  }

  continuar() {
    const execution = this.execution;
    if (!execution || execution.fase !== "final" || !execution.resultado) return;
    this.execution = null;
    this.stopLoop();
    this.clearExecutionTextures(execution);
    execution.resolver(execution.resultado);
  }

  setPointer(nx: number, ny: number) {
    this.pointerTarget.set(limitar(nx, -1, 1), limitar(ny, -1, 1));
  }

  resetPointer() {
    this.pointerTarget.set(0, 0);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.onVisibilityChange);
    }
    this.renderer.domElement.removeEventListener(
      "webglcontextlost",
      this.onContextLost,
    );
    if (this.execution) {
      this.failExecution(
        this.execution,
        new Error("TradeUp: animação cancelada."),
      );
    }
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        geometries.add(obj.geometry);
        for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) {
          materials.add(m);
        }
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    this.vazia.dispose();
    this.composer.passes.forEach((pass) => pass.dispose?.());
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.flashEl.remove();
    this.renderer.domElement.remove();
  }

  private readonly onContextLost = (event: Event) => {
    event.preventDefault();
    this.contextLost = true;
    this.stopLoop();
    if (this.execution) {
      this.failExecution(
        this.execution,
        new Error("TradeUp: o contexto WebGL foi interrompido."),
      );
    }
  };

  private readonly onVisibilityChange = () => {
    if (typeof document === "undefined") return;
    if (document.hidden) {
      this.stopLoop();
    } else if (
      this.execution &&
      !this.disposed &&
      !this.contextLost &&
      !(this.reducedMotion && this.execution.fase === "final")
    ) {
      this.startLoop();
    }
  };

  private resize() {
    if (this.disposed) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.dprCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    const aspecto = w / h;
    this.camera.aspect = aspecto;
    this.camera.updateProjectionMatrix();

    // Órbita mais estreita e alta em telas retrato; eleva carta final acima do HUD
    const t = suave((aspecto - 0.6) / 0.8);
    this.rx = mix(1.7, 3.1, t);
    this.ry = mix(2.7, 2.25, t);
    this.yFinal = mix(0.76, 0.68, t);
    this.revealScale = mix(1.18, 1.3, t);
    this.ringScale = mix(1.92, 2.2, t);
    this.raios.position.y = this.yFinal * 0.55;
    this.galaxia.position.y = this.yFinal * 0.45;

    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.distancia = Math.max(
      (this.ry + 1.45) / tan,
      (this.rx + 0.85) / (tan * aspecto),
    );
    this.fundo.material.uniforms.aspecto.value = aspecto;
    const escala = (h * dpr) / (2 * tan);
    for (const p of [this.poeira, this.succao, this.explosao, this.galaxia]) {
      p.material.uniforms.escala.value = escala;
    }
    if (this.execution && !this.contextLost) {
      this.draw(this.execution, 0);
      this.composer.render();
    }
  }

  private startLoop() {
    if (this.frameId || this.disposed || this.contextLost) return;
    if (this.reducedMotion && this.execution?.fase === "final") return;
    this.previousFrame = performance.now();
    this.frameId = requestAnimationFrame(this.tick);
  }

  private stopLoop() {
    if (!this.frameId) return;
    cancelAnimationFrame(this.frameId);
    this.frameId = 0;
  }

  private readonly tick = (now: number) => {
    this.frameId = 0;
    if (this.disposed || this.contextLost) return;
    const maxDt = this.quality.desiredSamples === 0 ? 0.1 : 0.05;
    const dt = Math.min((now - this.previousFrame) / 1000, maxDt);
    this.previousFrame = now;

    const e = this.execution;
    if (e) {
      e.total += dt;
      if (e.fase !== "carregando") {
        e.t += dt;
        this.advancePhases(e);
      }
      this.draw(e, dt);
      this.composer.render();
    }
    if (!this.disposed && !this.contextLost && this.execution) {
      if (!(this.reducedMotion && this.execution.fase === "final")) {
        this.frameId = requestAnimationFrame(this.tick);
      }
    }
  };

  private durationOf(e: AnimationExecution, fase: TradeUpPhase): number {
    if (fase === "entrada") return 1.35;
    if (fase === "carga") return 2.4;
    if (fase === "fusao") return 1.15;
    if (fase === "suspense") return e.fx.suspense;
    if (fase === "revelacao") return 1.8;
    return 1;
  }

  private advancePhases(e: AnimationExecution) {
    if (e.fase === "final" || e.fase === "carregando") return;
    if (e.pronto && (e.pular || this.reducedMotion)) {
      this.revealImmediately(e);
      return;
    }
    if (e.t < this.durationOf(e, e.fase)) return;
    if (e.fase === "entrada") this.setPhase(e, "carga");
    else if (e.fase === "carga") {
      if (e.pronto) this.setPhase(e, "fusao");
    } else if (e.fase === "fusao") this.setPhase(e, "suspense");
    else if (e.fase === "suspense") this.setPhase(e, "revelacao");
    else if (e.fase === "revelacao") this.setPhase(e, "final");
  }

  private revealImmediately(execution: AnimationExecution) {
    if (!execution.pronto || this.disposed || execution.fase === "final") return;
    execution.fase = "final";
    execution.t = 10;
    this.draw(execution, 0);
    if (!this.contextLost) this.composer.render();
    try {
      this.onPhase?.("final", {
        origem: execution.origem,
        destino: execution.destino,
      });
    } catch (err) {
      console.error("TradeUp: falha no callback de fase.", err);
    }
    if (this.reducedMotion) this.stopLoop();
  }

  private setPhase(execution: AnimationExecution, fase: TradeUpPhase) {
    execution.fase = fase;
    execution.t = 0;
    try {
      this.onPhase?.(fase, {
        origem: execution.origem,
        destino: execution.destino,
      });
    } catch (err) {
      console.error("TradeUp: falha no callback de fase.", err);
    }
  }

  private applyColors(k: number) {
    this.cor.copy(this.origemCor).lerp(this.destinoCor, k);
    this.cor2.copy(this.origemCor2).lerp(this.destinoCor2, k);
    const hex1 = "#" + this.cor.getHexString();
    const hex2 = "#" + this.cor2.getHexString();
    if (hex1 !== this.lastCorHex) {
      this.lastCorHex = hex1;
      this.container.style.setProperty("--tu-cor", hex1);
    }
    if (hex2 !== this.lastCor2Hex) {
      this.lastCor2Hex = hex2;
      this.container.style.setProperty("--tu-cor2", hex2);
    }
  }

  private draw(e: AnimationExecution, dt: number) {
    const { fase, t, total, fx } = e;
    const dur = fase === "carregando" || fase === "final" ? 1 : this.durationOf(e, fase);
    const k = fase === "carregando" ? 0 : limitar(t / (dur || 1));
    const revelando = fase === "revelacao" || fase === "final";
    const pos =
      fase === "revelacao"
        ? t
        : fase === "final"
          ? this.durationOf(e, "revelacao") + t
          : -1;
    const calmo = this.reducedMotion;

    const transicao = revelando ? 1 : fase === "suspense" ? suave(k * 1.25) : 0;
    this.applyColors(transicao);

    // Suaviza o movimento do ponteiro para inclinação 3D responsiva
    const pointerEase = 1 - Math.exp(-Math.max(dt, 0.016) * 10);
    this.pointerCurrent.x += (this.pointerTarget.x - this.pointerCurrent.x) * pointerEase;
    this.pointerCurrent.y += (this.pointerTarget.y - this.pointerCurrent.y) * pointerEase;

    // ---- 4 cartas originais ----
    const omega =
      fase === "carga"
        ? mix(0.15, 2.4, k * k)
        : fase === "fusao"
          ? mix(2.4, 12, k * k)
          : 0;
    e.giro += omega * dt;
    const base = [0.75 * Math.PI, 0.25 * Math.PI, 1.25 * Math.PI, 1.75 * Math.PI];
    const escalaBase = 0.82;

    this.cartas.forEach((c, i) => {
      const g = c.grupo;
      const visivel = fase === "entrada" || fase === "carga" || fase === "fusao";
      g.visible = visivel;
      (this.feixes[i]!.material as THREE.ShaderMaterial).uniforms.forca!.value = 0;
      if (!visivel) return;

      const a = base[i]! + e.giro;
      const aperto = fase === "fusao" ? 1 - entraCubico(k) : 1;
      let x = Math.cos(a) * this.rx * aperto;
      let y = Math.sin(a) * this.ry * aperto;
      let z = i * 0.015;
      let escala = escalaBase;
      let ry = Math.sin(total * 1.6 + i * 1.7) * 0.18;
      let rz = Math.sin(total * 1.1 + i * 2.3) * 0.05;

      if (fase === "entrada") {
        const ke = limitar((t - i * 0.14) / 0.85);
        const s = saiElastico(ke);
        x *= mix(3.2, 1, s);
        y *= mix(3.2, 1, s);
        z += mix(3, 0, saiCubico(ke));
        ry += (1 - saiCubico(ke)) * Math.PI * 2;
        rz += (1 - saiCubico(ke)) * (i % 2 ? 1.2 : -1.2);
        g.visible = ke > 0;
      } else if (fase === "carga") {
        const tremor = k * k * 0.035;
        x += Math.sin(total * 53 + i * 9) * tremor;
        y += Math.cos(total * 47 + i * 5) * tremor;
        this.linkBeam(
          i,
          x,
          y,
          suave((t - 0.35 - i * 0.18) / 0.5) * (0.35 + 0.75 * k),
          total,
        );
      } else {
        escala *= mix(1, 0.25, entraCubico(k));
        rz += entraCubico(k) * (i % 2 ? 3 : -3);
        this.linkBeam(i, x, y, 1.2 * (1 - k), total);
      }

      g.position.set(x, y, z);
      g.rotation.set(0, ry, rz);
      g.scale.setScalar(escala);

      const energia = fase === "carga" ? k : fase === "fusao" ? 1 : 0;
      for (const m of [c.frente, c.verso]) {
        const un = m.uniforms;
        un.tempo!.value = total + i;
        un.borda!.value = 0.15 + energia * 0.85;
        un.holo!.value = 0.5;
        un.clarao!.value = fase === "fusao" ? entraCubico(k) * 0.6 : 0;
        un.dissolver!.value = fase === "fusao" ? suave((k - 0.45) / 0.55) : 0;
      }
      c.aura.uniforms.forca!.value =
        (0.25 + energia * 0.8) * (fase === "fusao" ? 1 - k : 1);
      c.aura.uniforms.tempo!.value = total + i;
    });

    // ---- núcleo de energia ----
    let nForca = 0;
    let nEscala = 1;
    if (fase === "carga") {
      nForca = 0.25 + k * 0.75;
      nEscala = 1.2 + k * 2;
    } else if (fase === "fusao") {
      nForca = 1 + k * 0.7;
      nEscala = 3.2 + k * 2;
    } else if (fase === "suspense") {
      const pulso = Math.pow(Math.abs(Math.sin(t * t * 9)), 2);
      nForca = 1.1 + pulso * 0.6 + k * 0.5;
      nEscala =
        mix(5.2, 2.2, saiCubico(k * 1.6)) +
        pulso * 0.7 +
        entraCubico((k - 0.82) / 0.18) * 7;
    } else if (revelando) {
      nForca = 1.5 * Math.exp(-pos * 3.5);
      nEscala = 8 + pos * 6;
    }
    this.nucleo.visible = nForca > 0.005;
    const nucleoUniforms = (this.nucleo.material as THREE.ShaderMaterial).uniforms;
    nucleoUniforms.forca!.value = nForca;
    nucleoUniforms.tempo!.value = total;
    this.nucleo.scale.setScalar(nEscala);

    // ---- partículas ----
    const pUniforms = (p: THREE.Points) =>
      (p.material as THREE.ShaderMaterial).uniforms;
    pUniforms(this.poeira).tempo!.value = total;
    pUniforms(this.poeira).forca!.value = 0.35 + (revelando ? fx.raios * 0.5 : 0);

    const succaoUniforms = pUniforms(this.succao);
    succaoUniforms.tempo!.value = total * (fase === "fusao" ? 1.5 : 1);
    succaoUniforms.forca!.value = calmo
      ? 0
      : fase === "carga"
        ? suave(k * 1.5) * 0.8
        : fase === "fusao"
          ? 1
          : fase === "suspense"
            ? 1 - k * 0.4
            : 0;
    this.succao.visible = Number(succaoUniforms.forca!.value) > 0;

    this.explosao.visible = revelando && !calmo;
    const maxExplosion = this.explosao.geometry.getAttribute("semente").count;
    const scaledParticles = Math.min(
      maxExplosion,
      Math.round(fx.particulas * this.quality.particleScale),
    );
    this.explosao.geometry.setDrawRange(0, scaledParticles);
    pUniforms(this.explosao).idade!.value = pos;
    pUniforms(this.explosao).forca!.value = 1;

    this.galaxia.visible = revelando && fx.galaxia > 0;
    pUniforms(this.galaxia).tempo!.value = total;
    pUniforms(this.galaxia).forca!.value = suave(pos / 1.6) * 0.75;
    this.galaxia.scale.setScalar(mix(0.2, 1, saiCubico(pos / 2.2)));

    // ---- fundo e raios ----
    const uf = (this.fundo.material as THREE.ShaderMaterial).uniforms;
    uf.tempo!.value = total;
    uf.forca!.value =
      fase === "suspense" ? 1 - 0.8 * Math.sin(k * Math.PI) : revelando ? 1.2 : 0.8;
    uf.galaxia!.value = fx.galaxia * suave(pos / 1.5);

    const ur = (this.raios.material as THREE.ShaderMaterial).uniforms;
    ur.tempo!.value = total;
    ur.arco!.value = fx.arco;
    ur.forca!.value = revelando
      ? fx.raios * suave(pos / 0.5) * (1 + 0.8 * Math.exp(-pos * 1.5))
      : 0;
    this.raios.visible = revelando;

    // ---- ondas de choque ----
    this.ondas.forEach((o, i) => {
      const q = (pos - i * 0.17) / 1.05;
      o.visible = !calmo && revelando && i < fx.ondas && q > 0 && q < 1;
      if (!o.visible) return;
      o.scale.setScalar(0.5 + saiCubico(q) * (13 + i * 2));
      (o.material as THREE.ShaderMaterial).uniforms.forca!.value = (1 - q) * (1 - q);
    });

    // ---- carta nova ----
    const nova = this.nova;
    nova.grupo.visible = revelando;
    const yFinal = this.yFinal;
    if (revelando) {
      const s = saiElastico(pos / 0.9);
      const vira = saiCubico((pos - 0.15) / 1.45);
      const idle = suave((pos - 1.4) / 0.8);
      const px = calmo ? 0 : this.pointerCurrent.x;
      const py = calmo ? 0 : this.pointerCurrent.y;
      const balanco = calmo ? 0 : idle;
      const foilUpper = (e.resultado?.foil ?? "NORMAL").trim().toUpperCase();
      const effectiveArco =
        foilUpper === "PRISM"
          ? Math.max(fx.arco, 0.9)
          : foilUpper === "HOLO"
            ? Math.max(fx.arco, 0.55)
            : fx.arco;
      const holoBoost =
        foilUpper === "PRISM" ? 0.2 : foilUpper === "HOLO" ? 0.15 : 0;

      nova.grupo.scale.setScalar(Math.max(0.001, s) * this.revealScale);
      nova.grupo.position.set(
        0,
        yFinal + Math.sin(total * 1.5) * 0.07 * balanco,
        0.2,
      );
      nova.grupo.rotation.set(
        py * 0.22 * idle,
        (1 - vira) * Math.PI * 3 +
          (px * 0.35 + Math.sin(total * 0.8) * 0.12 * balanco) * idle,
        0,
      );
      for (const m of [nova.frente, nova.verso]) {
        const u = m.uniforms;
        u.tempo!.value = total;
        u.borda!.value = 0.3 + 0.9 * Math.exp(-pos * 1.2);
        u.holo!.value = 0.35 + fx.arco * 0.55 + holoBoost;
        u.arco!.value = effectiveArco;
        u.clarao!.value = calmo ? 0 : Math.exp(-pos * 5);
        u.inclinacao!.value = nova.grupo.rotation.y * 0.6;
      }
      nova.aura.uniforms.forca!.value = (0.55 + fx.raios * 0.5) * suave(pos / 0.4);
      nova.aura.uniforms.tempo!.value = total;
    }

    // ---- anéis orbitando a carta ----
    this.aneis.forEach((anel, i) => {
      anel.visible = revelando && i < fx.aneis && pos > 0.8;
      if (!anel.visible) return;
      anel.position.set(0, yFinal, 0.2);
      anel.scale.setScalar(
        (this.ringScale + i * 0.25) * saiElastico((pos - 0.8 - i * 0.15) / 0.8),
      );
      const giro = calmo ? 0 : total;
      anel.rotation.set(
        1.28 + Math.sin(giro * 0.5 + i * 2) * 0.18,
        Math.sin(giro * 0.35 + i * 2.1) * 0.5 + (i - 1) * 0.5,
        0,
      );
      const mat = anel.material as THREE.MeshBasicMaterial;
      mat.color.copy(i === 1 ? this.cor2 : this.cor).multiplyScalar(1.5);
      mat.opacity = suave((pos - 0.8) / 0.6) * 0.8;
    });

    // ---- câmera, tremor, clarão e bloom ----
    let tremor = 0;
    if (!calmo) {
      if (fase === "fusao") tremor = fx.tremor * 0.5 * k * k;
      else if (fase === "suspense") tremor = fx.tremor * 0.7 * k * k;
      else if (revelando) tremor = fx.tremor * 1.4 * Math.exp(-pos * 4);
    }
    const zoom =
      fase === "suspense"
        ? 1 - 0.09 * suave(k)
        : revelando
          ? mix(0.91, 1, saiCubico(pos / 0.8))
          : 1;
    this.camera.position.set(
      Math.sin(total * 71) * tremor,
      Math.cos(total * 59) * tremor,
      this.distancia * zoom,
    );
    this.camera.rotation.set(0, 0, Math.sin(total * 43) * tremor * 0.03);

    this.flashEl.style.opacity =
      !calmo && revelando ? (0.95 * Math.exp(-pos * 4.5)).toFixed(3) : "0";
    this.bloom.strength =
      fx.bloom * (revelando ? 0.75 + 0.9 * Math.exp(-pos * 2.5) : 0.9);
  }

  private linkBeam(
    i: number,
    x: number,
    y: number,
    forca: number,
    tempo: number,
  ) {
    const f = this.feixes[i]!;
    f.rotation.z = Math.atan2(-y, -x);
    f.position.set(x, y, -0.15);
    f.scale.set(Math.max(0.001, Math.hypot(x, y)), 0.75, 1);
    const uniforms = (f.material as THREE.ShaderMaterial).uniforms;
    uniforms.forca!.value = this.reducedMotion ? 0 : forca;
    uniforms.tempo!.value = tempo;
  }

  private clearExecutionTextures(execution: AnimationExecution) {
    for (const c of [...this.cartas, this.nova]) {
      c.frente.uniforms.mapa!.value = this.vazia;
      c.verso.uniforms.mapa!.value = this.vazia;
    }
    execution.texturas.forEach((t) => t.dispose());
    execution.texturas.length = 0;
  }

  private failExecution(execution: AnimationExecution, cause: unknown) {
    if (this.execution !== execution) return;
    this.execution = null;
    this.stopLoop();
    this.clearExecutionTextures(execution);
    const err =
      cause instanceof Error
        ? cause
        : new Error("Não foi possível animar o Trade-up.");
    execution.rejeitar(err);
  }
}
