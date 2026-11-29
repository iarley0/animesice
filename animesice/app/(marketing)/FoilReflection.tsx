"use client";

import { useEffect, useRef } from "react";
import { Mesh, Program, Renderer, Triangle, Vec2 } from "ogl";

// A matriz de losangos muda o ângulo da luz em cada faceta do verniz.
const fragment = `
  precision mediump float;
  varying vec2 surface;
  uniform vec2 light;
  void main() {
    vec2 grid = vec2(surface.x + surface.y, surface.x - surface.y) * 14.0;
    vec2 facet = abs(fract(grid) - 0.5);
    float relief = max(facet.x, facet.y);
    float angle = dot(surface - light, vec2(0.83, 0.57)) + relief * 0.1;
    float band = exp(-32.0 * angle * angle);
    vec3 spectrum = 0.56 + 0.44 * cos(16.0 * angle + 2.4 * relief + vec3(0.1, 2.2, 4.3));
    float etch = smoothstep(0.40, 0.49, relief);
    gl_FragColor = vec4(spectrum, band * (0.25 + 0.28 * etch));
  }
`;

export default function FoilReflection() {
  const layer = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const host = layer.current;
    const card = host?.closest("figure");
    if (!host || !card) return;

    const canvas = document.createElement("canvas");
    const attributes = {
      alpha: true,
      depth: false,
      antialias: false,
      premultipliedAlpha: false,
      powerPreference: "low-power",
    } as const;
    if (
      !canvas.getContext("webgl", {
        ...attributes,
        failIfMajorPerformanceCaveat: true,
      })
    )
      return;
    const renderer = new Renderer({
      ...attributes,
      canvas,
      webgl: 1,
      width: 224,
      height: 312,
    });
    const gl = renderer.gl;
    const geometry = new Triangle(gl);
    const light = new Vec2(0.5, 0.5);
    const program = new Program(gl, {
      vertex: `attribute vec2 position, uv;
        varying vec2 surface;
        void main() { surface = uv; gl_Position = vec4(position, 0.0, 1.0); }`,
      fragment,
      uniforms: { light: { value: light } },
    });
    const mesh = new Mesh(gl, { program, geometry });
    canvas.style.width = canvas.style.height = "100%";
    host.appendChild(canvas);

    let frame = 0;
    let pointer: PointerEvent | undefined;
    function draw() {
      frame = 0;
      if (pointer) {
        const bounds = canvas.getBoundingClientRect();
        light.set(
          (pointer.clientX - bounds.left) / bounds.width,
          1 - (pointer.clientY - bounds.top) / bounds.height,
        );
      }
      if (!gl.isContextLost()) renderer.render({ scene: mesh });
    }
    function track(event: PointerEvent) {
      pointer = event;
      if (!frame) frame = requestAnimationFrame(draw);
    }
    draw();
    card.addEventListener("pointermove", track);
    return () => {
      card.removeEventListener("pointermove", track);
      cancelAnimationFrame(frame);
      program.remove();
      geometry.remove();
      canvas.remove();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return <span className="landing-reflection" aria-hidden="true" ref={layer} />;
}
