// Mesma escala vertical da ilustração (1000 unidades). Só água, aves e luzes
// são redesenhadas, a no máximo 30 quadros por segundo enquanto a cena aparece.
export function animateWeather(canvas: HTMLCanvasElement, scene: HTMLElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const water = new Image();
  water.src = "/portal/lago.webp";
  let width = 0;
  const measure = () => {
    const scale = Math.min(canvas.clientHeight * devicePixelRatio, 1100) / 1000;
    width = (1000 * canvas.clientWidth) / canvas.clientHeight;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(1000 * scale);
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, 0);
  };
  const size = new ResizeObserver(measure);
  size.observe(canvas);
  measure();

  const ripples = (time: number) => {
    if (!water.naturalWidth) return;
    const span = Math.max(width, 2000);
    const sample = water.naturalHeight / 353;
    for (let y = 2; y < 280; y += 2) {
      const phase = Math.log(y + 40) * 63 - time * 2;
      const wave = Math.sin(phase) + Math.sin(phase * 1.7 + time);
      const shift = wave * (1.2 + y * 0.03);
      ctx.drawImage(
        water,
        0,
        (y + wave * 0.85) * sample,
        water.naturalWidth,
        sample * 2,
        -span / 2 + shift,
        647 + y,
        span,
        2.1,
      );
    }
  };

  const flock = (time: number) => {
    ctx.fillStyle = "#091619";
    for (let i = 0; i < 11; i++) {
      const phase = i * 17.8;
      const x = ((time * 44 + i * 53 + 200) % 1430) - 715;
      const y = 473 + Math.sin(phase) * 39 - Math.sin(x / 122 + phase) * 18;
      const scale = 0.38 + (Math.sin(phase * 3) + 1) * 0.28;
      const beat = Math.cos(time * 6 + phase) * 0.8 + 0.25;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.rotate(0.23 * Math.sin(phase + time));
      ctx.beginPath();
      ctx.moveTo(-16, -beat * 8);
      ctx.quadraticCurveTo(-8, -beat * 10, 0, 0);
      ctx.quadraticCurveTo(7, -beat * 14, 17, -beat * 13);
      ctx.quadraticCurveTo(8, -beat * 10, 2, 2);
      ctx.lineTo(-2, 2);
      ctx.quadraticCurveTo(-8, -beat * 7, -16, -beat * 8);
      ctx.fill();
      ctx.restore();
    }
  };

  const spark = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  spark.addColorStop(0, "#fffade");
  spark.addColorStop(0.18, "#ffc673");
  spark.addColorStop(0.4, "#ff912849");
  spark.addColorStop(1, "#ffa00000");
  const sparks = (time: number) => {
    ctx.fillStyle = spark;
    for (let i = 0; i < 95; i++) {
      const p = i * 31.41;
      const t = (time * (0.032 + (i % 8) * 0.004) + i * 0.173) % 1;
      const x = width * Math.sin(p * 4.17) * 0.49 + 75 * Math.sin(p + t * 5);
      const y = 955 - t * 723 + 55 * Math.cos(p + t * 8);
      const r = i % 9 ? 3 + (i % 5) : 10;
      ctx.save();
      ctx.globalAlpha = Math.sin(t * Math.PI) * (0.65 + 0.35 * Math.cos(i + t * 24));
      ctx.translate(x, y);
      ctx.scale(r, r);
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
  };

  let last = 0,
    time = 0,
    frame = 0;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    if (now - last < 1000 / 30) return;
    time += Math.min(now - last, 60) / 1000;
    last = now;
    ctx.clearRect(-width / 2, 0, width, 1000);
    ripples(time);
    flock(time);
    sparks(time);
  };
  const viewport = new IntersectionObserver(([{ isIntersecting }]) => {
    cancelAnimationFrame(frame);
    if (isIntersecting) frame = requestAnimationFrame(draw);
  });
  viewport.observe(scene);
  return () => {
    size.disconnect();
    viewport.disconnect();
    cancelAnimationFrame(frame);
    ctx.clearRect(-width / 2, 0, width, 1000);
  };
}
