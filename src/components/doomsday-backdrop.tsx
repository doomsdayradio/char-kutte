"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "./cloth-motion";

const AMBIENT = ["#b9855f", "#c99a72", "#d6ae86", "#e0c09b"];
const SMOKE = ["#b84f18", "#d97824", "#e9a13a", "#f0bd64", "#cf6930"];
const TICKS = Array.from({ length: 72 }, (_, index) => index);

export default function DoomsdayBackdrop() {
  const stage = useRef<HTMLDivElement>(null);
  const smoke = useRef<HTMLDivElement>(null);
  const dust = useRef<HTMLCanvasElement>(null);
  const still = useReducedMotion();
  // Floating dust and pointer-driven smoke, as on doomsday.radio. Both stand still for reduced motion.
  useEffect(() => {
    const host = stage.current;
    const canvas = dust.current;
    const context = canvas?.getContext("2d");
    if (!host || !canvas || !context) return;
    let width = 1; let height = 1; let frame = 0; let last = 0;
    const resize = () => { width = canvas.width = host.clientWidth || 1; height = canvas.height = host.clientHeight || 1; };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    const particles = Array.from({ length: 72 }, () => ({
      x: Math.random() * width, y: Math.random() * height, r: Math.random() * 1.8 + 0.3,
      dx: (Math.random() - 0.5) * 0.25, dy: Math.random() * 0.15 + 0.05, o: Math.random() * 0.35 + 0.05,
    }));
    const draw = (now: number) => {
      if (!still && now - last < 1000 / 30) { frame = requestAnimationFrame(draw); return; }
      last = now;
      context.clearRect(0, 0, width, height);
      for (const p of particles) {
        context.beginPath(); context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        context.fillStyle = `rgba(200,170,130,${p.o})`; context.fill();
        if (still) continue;
        p.x += p.dx; p.y += p.dy;
        if (p.y > height + 10) { p.y = -10; p.x = Math.random() * width; }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
      }
      if (!still) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    let stopFluid = () => {};
    const target = smoke.current;
    if (!still && target) {
      let cancelled = false;
      import("webgl-fluid-enhanced").then(({ default: Fluid }) => {
        if (cancelled) return;
        try {
          const fluid = new Fluid(target);
          target.style.position = "absolute";
          target.style.inset = "0";
          fluid.setConfig({
            simResolution: 80, dyeResolution: 384, densityDissipation: 0.42, velocityDissipation: 0.32, pressure: 0.7, pressureIterations: 12,
            curl: 3, splatRadius: 0.2, splatForce: 520, shading: false, colorful: false, colorPalette: AMBIENT, hover: false,
            transparent: true, brightness: 0.28, bloom: false, sunrays: false,
          });
          fluid.start();
          let lastX = 0; let lastY = 0; let lastSpray = 0; let hasLast = false;
          const move = (event: PointerEvent) => {
            const rect = target.getBoundingClientRect();
            const x = event.clientX - rect.left; const y = event.clientY - rect.top;
            const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
            if (!inside || event.buttons !== 0) { hasLast = false; return; }
            const dx = hasLast ? x - lastX : 0; const dy = hasLast ? y - lastY : 0;
            lastX = x; lastY = y; hasLast = true;
            if (event.timeStamp - lastSpray < 60 || Math.hypot(dx, dy) < 0.5) return;
            lastSpray = event.timeStamp;
            fluid.setConfig({ colorPalette: [SMOKE[Math.floor(event.timeStamp / 400) % SMOKE.length]], brightness: 0.12, splatRadius: 0.1 });
            fluid.splatAtLocation(x * (window.devicePixelRatio || 1), y, dx * 0.42, -dy * 0.42);
          };
          window.addEventListener("pointermove", move, { passive: true });
          stopFluid = () => { window.removeEventListener("pointermove", move); fluid.stop(); target.replaceChildren(); };
        } catch {
          // Without WebGL the map, dust and stains still carry the backdrop.
        }
      }).catch(() => {
        // A failed chunk load leaves the map, dust and stains in place.
      });
      const cancel = () => { cancelled = true; };
      const previous = stopFluid;
      stopFluid = () => { cancel(); previous(); };
    }
    return () => { cancelAnimationFrame(frame); observer.disconnect(); stopFluid(); };
  }, [still]);
  return (
    <div className="backdrop" ref={stage} aria-hidden="true">
      <div className="backdrop-map" />
      <div className="backdrop-smoke" ref={smoke} />
      <canvas className="backdrop-dust" ref={dust} />
      <div className="backdrop-rust rust-a" /><div className="backdrop-rust rust-b" /><div className="backdrop-rust rust-c" />
      <div className="backdrop-dial">
        <div className="dial-ring" /><div className="dial-ring" /><div className="dial-ring" />
        <div className="dial-wave" /><div className="dial-wave" /><div className="dial-wave" /><div className="dial-wave" />
        <svg className="dial-ticks" viewBox="-380 -380 760 760">
          {TICKS.map((index) => <line key={index} x1="0" x2="0" y1="-380" y2={index % 6 === 0 ? -360 : -368} stroke={index % 6 === 0 ? "rgba(180,75,47,.55)" : "rgba(180,75,47,.35)"} transform={`rotate(${index * 5})`} />)}
        </svg>
      </div>
      <div className="backdrop-glitch" /><div className="backdrop-glitch" /><div className="backdrop-glitch" />
      <div className="backdrop-corner tl" /><div className="backdrop-corner tr" /><div className="backdrop-corner bl" /><div className="backdrop-corner br" />
      <div className="backdrop-noise" />
      <div className="backdrop-scanlines" />
      <div className="backdrop-vignette" />
      <div className="kutte-ground-shadow" />
    </div>
  );
}
