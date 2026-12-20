"use client";

import { useEffect, useState } from "react";
import type { AdaptiveTheme } from "@/types";

interface WallpaperCanvasProps {
  imageUrl: string | null;
  theme: AdaptiveTheme;
  zoom?: number;
  reducedMotion?: boolean;
  animationSpeed?: "calm" | "snappy";
}

export function WallpaperCanvas({
  imageUrl,
  theme,
  zoom = 1,
  reducedMotion = false,
  animationSpeed = "calm",
}: WallpaperCanvasProps) {
  const [displayedUrl, setDisplayedUrl] = useState<string | null>(imageUrl);
  const [incomingUrl, setIncomingUrl] = useState<string | null>(null);
  const [incomingReady, setIncomingReady] = useState(false);

  useEffect(() => {
    if (!imageUrl || imageUrl === displayedUrl) return;

    // On initial mount (no previous image), display immediately without a 600ms delay
    if (!displayedUrl) {
      setDisplayedUrl(imageUrl);
      return;
    }

    let cancelled = false;
    const loader = new Image();
    loader.decoding = "async";
    loader.onload = () => {
      if (cancelled) return;
      setIncomingUrl(imageUrl);
      // Trigger crossfade on next frame
      requestAnimationFrame(() => {
        if (!cancelled) setIncomingReady(true);
      });
    };
    loader.onerror = () => {
      if (!cancelled) setDisplayedUrl(imageUrl);
    };
    loader.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl, displayedUrl]);

  useEffect(() => {
    if (!incomingReady || !incomingUrl) return;
    const ms = reducedMotion ? 20 : animationSpeed === "snappy" ? 360 : 620;
    const timer = setTimeout(() => {
      setDisplayedUrl(incomingUrl);
      setIncomingUrl(null);
      setIncomingReady(false);
    }, ms);
    return () => clearTimeout(timer);
  }, [incomingReady, incomingUrl, reducedMotion, animationSpeed]);

  const objectPosition = `${theme.wallpaperFocalPoint.x}% ${theme.wallpaperFocalPoint.y}%`;
  const durationClass = reducedMotion
    ? "duration-0"
    : animationSpeed === "snappy"
      ? "duration-300"
      : "duration-700";

  const transformStyle =
    zoom > 1 ? { transform: `scale(${zoom})`, transformOrigin: objectPosition } : undefined;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ backgroundColor: theme.backgroundColor }}
    >
      {/* Fallback atmospheric canvas if image is still loading or absent */}
      <div
        className="absolute inset-0 transition-colors duration-700"
        style={{
          background: `radial-gradient(circle at ${objectPosition}, ${theme.secondaryColor}44 0%, ${theme.backgroundColor} 78%)`,
        }}
      />

      {displayedUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={displayedUrl}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full select-none object-cover"
          style={{ objectPosition, ...transformStyle }}
        />
      )}

      {incomingUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={incomingUrl}
          alt=""
          draggable={false}
          className={`ease-atmospheric absolute inset-0 h-full w-full select-none object-cover transition-opacity ${durationClass} ${
            incomingReady ? "opacity-100" : "opacity-0"
          }`}
          style={{ objectPosition, ...transformStyle }}
        />
      )}
    </div>
  );
}
