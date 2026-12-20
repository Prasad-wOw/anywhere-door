"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Layers } from "lucide-react";
import type { AdaptiveTheme, WallpaperPack } from "@/types";

interface PackSelectorProps {
  packs: WallpaperPack[];
  activePack: WallpaperPack;
  theme: AdaptiveTheme;
  onSelect: (packId: string) => void;
}

export function PackSelector({
  packs,
  activePack,
  theme,
  onSelect,
}: PackSelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const selectablePacks = packs.filter((p) => p.status === "complete");

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        title="Switch wallpaper collection"
        className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-3 py-1.5 text-xs font-medium text-white/85 backdrop-blur-md transition hover:bg-black/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-accent)]"
      >
        <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="max-w-[120px] truncate">{activePack.name}</span>
        <ChevronDown className="h-3 w-3 opacity-70" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Wallpaper collections"
          className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-2xl border p-2 shadow-2xl backdrop-blur-xl"
          style={{
            backgroundColor: "var(--sd-surface)",
            borderColor: "var(--sd-surface-border)",
            color: theme.isDarkBackground ? "#f6f3ec" : "#181a1f",
          }}
        >
          <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] opacity-60">
            Wallpaper Collections
          </div>

          <div className="max-h-64 space-y-1 overflow-y-auto">
            {selectablePacks.map((pack) => {
              const selected = pack.id === activePack.id;
              return (
                <button
                  key={pack.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onSelect(pack.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                    selected
                      ? "bg-white/15 font-semibold"
                      : "hover:bg-white/10"
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate">{pack.name}</div>
                    <div className="truncate text-[11px] opacity-60">
                      {pack.culturalTheme}
                    </div>
                  </div>
                  {selected && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: theme.accentColor }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-2 border-t border-white/10 pt-2">
            <Link
              href="/library"
              onClick={() => setOpen(false)}
              className="block rounded-xl px-3 py-1.5 text-center text-xs font-medium opacity-80 transition hover:bg-white/10 hover:opacity-100"
            >
              Browse All Collections &amp; Drafts →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
