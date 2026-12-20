"use client";

import { useEffect, useRef } from "react";
import type { AmbientEffectType } from "@/types";

interface AmbientEffectsProps {
  effect: AmbientEffectType;
  enabled: boolean;
  reducedMotion: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  angle: number;
  spin: number;
}

export function AmbientEffects({
  effect,
  enabled,
  reducedMotion,
}: AmbientEffectsProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled || reducedMotion || effect === "none") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const count =
      effect === "rain" ? 75 : effect === "snow" ? 55 : effect === "leaves" ? 18 : 28;

    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx:
        effect === "rain"
          ? -1.6
          : effect === "leaves"
            ? 0.4 + Math.random() * 0.8
            : (Math.random() - 0.5) * 0.4,
      vy:
        effect === "rain"
          ? 7 + Math.random() * 4
          : effect === "snow"
            ? 0.5 + Math.random() * 0.9
            : effect === "glow" || effect === "dust"
              ? -0.25 + Math.random() * 0.5
              : 0.8 + Math.random() * 0.9,
      size:
        effect === "rain"
          ? 14 + Math.random() * 12
          : effect === "leaves"
            ? 5 + Math.random() * 5
            : 1.5 + Math.random() * 2.5,
      alpha: 0.16 + Math.random() * 0.35,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.03,
    }));

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.angle += p.spin;

        if (p.y > canvas.height + 20) {
          p.y = -20;
          p.x = Math.random() * canvas.width;
        }
        if (p.y < -20) p.y = canvas.height + 15;
        if (p.x > canvas.width + 20) p.x = -20;
        if (p.x < -20) p.x = canvas.width + 20;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        if (effect === "rain") {
          ctx.strokeStyle = "rgba(215, 238, 244, 0.7)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 4, p.y + p.size);
          ctx.stroke();
        } else if (effect === "leaves") {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = "rgba(229, 165, 92, 0.75)";
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (effect === "glow") {
          ctx.fillStyle = "rgba(255, 219, 148, 0.85)";
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 1.3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [effect, enabled, reducedMotion]);

  if (!enabled || reducedMotion || effect === "none") {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10"
    />
  );
}
