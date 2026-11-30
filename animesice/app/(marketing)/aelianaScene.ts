export type AelianaScene = {
  setPaused: (paused: boolean) => void;
  dispose: () => void;
};

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Move só as pontas do cabelo. Os pontos estão em coordenadas da arte
// (0 a 1, origem no topo esquerdo); ajuste-os se trocar a imagem.
const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform float time;
  varying vec2 vUv;

  float lock(vec2 p, vec2 center, float radius) {
    vec2 d = (p - center) * vec2(1.0, 1.409);
    return exp(-dot(d, d) / (radius * radius));
  }

  void main() {
    vec2 p = vec2(vUv.x, 1.0 - vUv.y);
    float sway = 0.0;
    sway += lock(p, vec2(0.057, 0.471), 0.104) * sin(time * 1.30);
    sway += lock(p, vec2(0.151, 0.539), 0.104) * sin(time * 1.10 + 1.2);
    sway += lock(p, vec2(0.311, 0.637), 0.075) * sin(time * 1.45 + 2.1) * 0.6;
    sway += lock(p, vec2(0.679, 0.657), 0.085) * sin(time * 1.20 + 3.4) * 0.8;
    sway += lock(p, vec2(0.783, 0.500), 0.094) * sin(time * 1.35 + 4.3);
    vec2 offset = vec2(sway * 0.011, sway * 0.003);
    gl_FragColor = texture2D(map, vUv + offset);
  }
`;

// Posições relativas ao retângulo da arte: x e y em frações (0 = centro).
const CRYSTALS = [
  { x: -0.58, y: 0.27, z: 70, size: 0.034 },
  { x: -0.66, y: -0.08, z: -140, size: 0.05 },
  { x: -0.5, y: -0.31, z: 120, size: 0.022 },
  { x: -0.36, y: 0.43, z: -220, size: 0.04 },
  { x: 0.55, y: 0.34, z: -90, size: 0.048 },
  { x: 0.62, y: 0.02, z: 100, size: 0.028 },
  { x: 0.5, y: -0.27, z: -180, size: 0.036 },
  { x: 0.33, y: 0.46, z: 60, size: 0.018 },
];

// Cores chapadas, como os cristais do vestido.
const GEM_COLORS = [0x8ff6ff, 0x27c3ff, 0x0b8fe0, 0x9df3ed, 0x0673c9, 0x55d6ff];

export async function mountAelianaScene(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  signal: AbortSignal,
  onLive: (live: boolean) => void,
): Promise<AelianaScene | null> {
  const [THREE] = await Promise.all([import("three"), image.decode()]);
  if (signal.aborted) return null;

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 10, 6000);
  const disposables: { dispose: () => void }[] = [renderer];
  const keep = <T extends { dispose: () => void }>(item: T) => {
    disposables.push(item);
    return item;
  };

  // Personagem
  const texture = keep(new THREE.Texture(image));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.premultiplyAlpha = true;
  texture.needsUpdate = true;
  const uniforms = { map: { value: texture }, time: { value: 0 } };
  const character = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(1, 1)),
    keep(
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
      }),
    ),
  );
  scene.add(character);

  // Floco de seis pontas atrás dela, desenhado só com linhas
  const points: number[] = [];
  const segment = (a: number, r1: number, b: number, r2: number) =>
    points.push(Math.cos(a) * r1, Math.sin(a) * r1, 0, Math.cos(b) * r2, Math.sin(b) * r2, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const next = a + Math.PI / 3;
    segment(a, 0.22, a, 1);
    for (const [from, to, spread] of [
      [0.5, 0.68, 0.13],
      [0.72, 0.86, 0.08],
    ]) {
      segment(a, from, a + spread, to);
      segment(a, from, a - spread, to);
    }
    segment(a, 0.38, next, 0.38);
    segment(a, 0.92, next, 0.92);
  }
  const haloGeometry = keep(new THREE.BufferGeometry());
  haloGeometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  const halo = new THREE.LineSegments(
    haloGeometry,
    keep(
      new THREE.LineBasicMaterial({
        color: 0x9df3ed,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
    ),
  );
  halo.renderOrder = -2;
  scene.add(halo);

  // Cristais
  const gemGeometry = keep(new THREE.OctahedronGeometry(1));
  const colors: number[] = [];
  const color = new THREE.Color();
  for (let face = 0; face < 8; face++) {
    color.setHex(GEM_COLORS[face % GEM_COLORS.length]);
    for (let v = 0; v < 3; v++) colors.push(color.r, color.g, color.b);
  }
  gemGeometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const gemMaterial = keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
  const gems = CRYSTALS.map(() => {
    const gem = new THREE.Mesh(gemGeometry, gemMaterial);
    scene.add(gem);
    return gem;
  });

  // Neve
  const SNOW = window.innerWidth <= 700 ? 70 : 160;
  const seeds = new Float32Array(SNOW * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const snowGeometry = keep(new THREE.BufferGeometry());
  const snowPositions = new THREE.BufferAttribute(new Float32Array(SNOW * 3), 3);
  snowGeometry.setAttribute("position", snowPositions);
  const dot = document.createElement("canvas");
  dot.width = dot.height = 32;
  const context = dot.getContext("2d")!;
  const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);
  const snow = new THREE.Points(
    snowGeometry,
    keep(
      new THREE.PointsMaterial({
        map: keep(new THREE.CanvasTexture(dot)),
        size: 6,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      }),
    ),
  );
  snow.renderOrder = 2;
  snow.frustumCulled = false;
  scene.add(snow);

  let width = 1;
  let height = 1;
  let distance = 1;
  // Retângulo da arte, em pixels, com origem no centro do canvas.
  const rect = { x: 0, y: 0, w: 1, h: 1 };

  const resize = () => {
    const box = canvas.getBoundingClientRect();
    const img = image.getBoundingClientRect();
    if (!box.width || !box.height) return;
    width = box.width;
    height = box.height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, width <= 700 ? 1.5 : 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    distance = height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.updateProjectionMatrix();

    // Reproduz object-fit: contain + object-position: bottom center.
    const scale = Math.min(img.width / image.naturalWidth, img.height / image.naturalHeight);
    rect.w = image.naturalWidth * scale;
    rect.h = image.naturalHeight * scale;
    rect.x = img.left - box.left + img.width / 2 - width / 2;
    rect.y = height / 2 - (img.bottom - box.top) + rect.h / 2;
  };

  const pointer = { x: 0, y: 0 };
  const eased = { x: 0, y: 0 };
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  };

  const draw = (time: number) => {
    uniforms.time.value = time;
    camera.position.set(eased.x * 22, -eased.y * 14, distance);
    camera.lookAt(0, 0, 0);

    // Respiração ancorada na base
    const breath = 1 + Math.sin(time * 1.6) * 0.0035;
    character.scale.set(rect.w, rect.h * breath, 1);
    character.position.set(rect.x, rect.y + (rect.h * (breath - 1)) / 2, 0);
    character.rotation.y = eased.x * 0.05;

    halo.position.set(rect.x, rect.y + rect.h * 0.12, -260);
    halo.scale.setScalar(rect.h * 0.62);
    halo.rotation.z = time * 0.025;

    gems.forEach((gem, i) => {
      const c = CRYSTALS[i];
      const depth = (distance - c.z) / distance;
      const spread = width <= 1000 ? 0.82 : 1;
      gem.position.set(
        rect.x + c.x * rect.w * spread * depth,
        rect.y + c.y * rect.h * depth + Math.sin(time * 0.7 + i * 1.7) * rect.h * 0.012,
        c.z,
      );
      const size = c.size * rect.h;
      gem.scale.set(size * 0.48, size, size * 0.4);
      gem.rotation.set(0.15, time * (0.35 + (i % 3) * 0.12) + i, Math.sin(i * 2.4) * 0.45);
    });

    for (let i = 0; i < SNOW; i++) {
      const [sx, sy, sz] = [seeds[i * 3], seeds[i * 3 + 1], seeds[i * 3 + 2]];
      const fall = (sy + time * (0.015 + sz * 0.025)) % 1;
      snowPositions.setXYZ(
        i,
        (sx - 0.5) * width * 1.2 + Math.sin(time * 0.5 + i) * 14,
        (0.5 - fall) * height * 1.2,
        sz * 360 - 280,
      );
    }
    snowPositions.needsUpdate = true;
    renderer.render(scene, camera);
  };

  let frame = 0;
  let last = 0;
  let elapsed = 0;
  let paused = false;
  let visible = true;
  let lost = false;

  const tick = (now: number) => {
    const delta = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    elapsed += delta;
    const k = 1 - Math.exp(-delta * 4);
    eased.x += (pointer.x - eased.x) * k;
    eased.y += (pointer.y - eased.y) * k;
    draw(elapsed);
    frame = requestAnimationFrame(tick);
  };

  // Só gasta GPU quando o topo está na tela e a aba está ativa.
  const sync = () => {
    cancelAnimationFrame(frame);
    last = 0;
    if (!paused && visible && !lost && !document.hidden) frame = requestAnimationFrame(tick);
  };

  const resizeObserver = new ResizeObserver(() => {
    resize();
    draw(elapsed);
  });
  resizeObserver.observe(canvas);
  resizeObserver.observe(image);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  visibility.observe(canvas);
  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    onLive(false);
    sync();
  };
  const onRestored = () => {
    lost = false;
    texture.needsUpdate = true;
    draw(elapsed);
    onLive(true);
    sync();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pointermove", onPointer, { passive: true });

  resize();
  draw(0);
  onLive(true);
  sync();

  return {
    setPaused(next) {
      paused = next;
      sync();
    },
    dispose() {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibility.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", onPointer);
      disposables.forEach((item) => item.dispose());
    },
  };
}

