"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { MonthIndex, WallpaperPack } from "@/types";
import { MONTH_NAMES } from "@/lib/dates";
import { exportWallpaperPackZip } from "@/lib/pack-export";
import { importWallpaperPackZip } from "@/lib/pack-import";
import { usePackStore } from "@/stores/pack-store";
import { usePreferenceStore } from "@/stores/preference-store";

export function LibraryView() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const prefs = usePreferenceStore((s) => s.prefs);
  const setActivePack = usePreferenceStore((s) => s.setActivePack);

  const defaultPacks = usePackStore((s) => s.defaultPacks);
  const customPacks = usePackStore((s) => s.customPacks);
  const resolveCoverUrl = usePackStore((s) => s.resolveCoverUrl);
  const resolveWallpaperUrl = usePackStore((s) => s.resolveWallpaperUrl);
  const duplicatePack = usePackStore((s) => s.duplicatePack);
  const deleteCustomPack = usePackStore((s) => s.deleteCustomPack);
  const loadPacks = usePackStore((s) => s.loadPacks);

  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "updated" | "slots">("name");
  const [inspectPack, setInspectPack] = useState<WallpaperPack | null>(null);
  const [inspectThumbs, setInspectThumbs] = useState<Partial<Record<MonthIndex, string>>>({});
  const [importing, setImporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const allPacks = useMemo(
    () => [...defaultPacks, ...customPacks],
    [defaultPacks, customPacks]
  );

  useEffect(() => {
    let cancelled = false;
    async function resolveCovers() {
      const map: Record<string, string> = {};
      for (const pack of allPacks) {
        const url = await resolveCoverUrl(pack);
        if (url) map[pack.id] = url;
      }
      if (!cancelled) setCoverUrls(map);
    }
    void resolveCovers();
    return () => {
      cancelled = true;
    };
  }, [allPacks, resolveCoverUrl]);

  useEffect(() => {
    if (!inspectPack) return;
    let cancelled = false;
    async function loadThumbs() {
      const map: Partial<Record<MonthIndex, string>> = {};
      for (let m = 0; m < 12; m++) {
        const month = m as MonthIndex;
        const url = await resolveWallpaperUrl(inspectPack!.wallpapers[month], true);
        if (url) map[month] = url;
      }
      if (!cancelled) setInspectThumbs(map);
    }
    void loadThumbs();
    return () => {
      cancelled = true;
    };
  }, [inspectPack, resolveWallpaperUrl]);

  const filterAndSort = (list: WallpaperPack[]) => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? list.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            p.culturalTheme.toLowerCase().includes(q)
        )
      : list;

    return [...filtered].sort((a, b) => {
      if (sortBy === "updated") return b.updatedAt.localeCompare(a.updatedAt);
      if (sortBy === "slots") {
        return Object.keys(b.wallpapers).length - Object.keys(a.wallpapers).length;
      }
      return a.name.localeCompare(b.name);
    });
  };

  const recentPacks = useMemo(
    () =>
      prefs.recentPackIds
        .map((id) => allPacks.find((p) => p.id === id))
        .filter((p): p is WallpaperPack => Boolean(p)),
    [prefs.recentPackIds, allPacks]
  );

  const completedCustom = filterAndSort(
    customPacks.filter((p) => p.status === "complete")
  );
  const draftCustom = filterAndSort(customPacks.filter((p) => p.status === "draft"));
  const culturalDefaults = filterAndSort(defaultPacks);

  const handleApply = (pack: WallpaperPack) => {
    if (pack.status !== "complete") return;
    setActivePack(pack.id);
    router.push("/");
  };

  const handleExportZip = async (pack: WallpaperPack) => {
    setStatusMessage(`Packaging "${pack.name}"...`);
    try {
      const blob = await exportWallpaperPackZip(pack);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${pack.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setStatusMessage(`Exported "${pack.name}" archive.`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Export failed.");
    }
  };

  const handleImportZip = async (file: File) => {
    setImporting(true);
    setStatusMessage(null);
    try {
      const imported = await importWallpaperPackZip(file);
      await loadPacks();
      setStatusMessage(`Imported "${imported.name}" (${Object.keys(imported.wallpapers).length}/12 months).`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  };

  const renderPackGrid = (packs: WallpaperPack[]) => (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
      {packs.map((pack) => {
        const filled = Object.keys(pack.wallpapers).length;
        const isActive = pack.id === prefs.activePackId;
        const cover = coverUrls[pack.id];

        return (
          <article
            key={pack.id}
            className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#161921] transition hover:border-white/25"
          >
            <div className="relative aspect-[16/9] overflow-hidden bg-white/5">
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cover}
                  alt={`${pack.name} cover`}
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-white/40">
                  No cover image yet
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#161921] via-transparent to-transparent" />
              <div className="absolute left-3 top-3 flex items-center gap-1.5">
                <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white/85 backdrop-blur-md">
                  {pack.type === "default" ? "Curated" : pack.status}
                </span>
                <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] tabular-nums text-white/80 backdrop-blur-md">
                  {filled}/12 months
                </span>
              </div>
              {isActive && (
                <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-amber-300 px-2.5 py-0.5 text-[10px] font-semibold text-[#101216]">
                  <Check className="h-3 w-3" /> Active
                </span>
              )}
            </div>

            <div className="flex flex-1 flex-col justify-between p-5">
              <div>
                <div className="text-[11px] uppercase tracking-[0.15em] text-white/45">
                  {pack.culturalTheme}
                </div>
                <h3 className="mt-1 font-cormorant text-2xl font-medium text-white">
                  {pack.name}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-white/60">
                  {pack.description || "Custom twelve-month wallpaper collection."}
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                <button
                  type="button"
                  disabled={pack.status !== "complete"}
                  onClick={() => handleApply(pack)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    pack.status === "complete"
                      ? isActive
                        ? "bg-white/15 text-white"
                        : "bg-white text-[#101216] hover:bg-white/90"
                      : "cursor-not-allowed bg-white/10 text-white/40"
                  }`}
                >
                  {isActive ? "In Use" : pack.status === "complete" ? "Apply" : "Needs 12 Months"}
                </button>

                <button
                  type="button"
                  onClick={() => setInspectPack(pack)}
                  title="Preview all 12 months"
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10"
                >
                  <Eye className="h-3.5 w-3.5" /> Preview
                </button>

                {pack.type === "custom" && (
                  <Link
                    href={`/studio?packId=${encodeURIComponent(pack.id)}`}
                    className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => void duplicatePack(pack.id)}
                  title="Duplicate into custom collection"
                  aria-label={`Duplicate ${pack.name}`}
                  className="rounded-full border border-white/10 p-1.5 text-white/65 hover:bg-white/10 hover:text-white"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => void handleExportZip(pack)}
                  title="Export ZIP archive"
                  aria-label={`Export ${pack.name} ZIP`}
                  className="rounded-full border border-white/10 p-1.5 text-white/65 hover:bg-white/10 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>

                {pack.type === "custom" && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete custom collection "${pack.name}"?`)) {
                        void deleteCustomPack(pack.id);
                      }
                    }}
                    title="Delete custom collection"
                    aria-label={`Delete ${pack.name}`}
                    className="ml-auto rounded-full border border-red-400/20 p-1.5 text-red-300/80 hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0f1116] px-5 pb-20 pt-24 text-[#f5f2eb] sm:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="mb-10 flex flex-col justify-between gap-6 border-b border-white/10 pb-8 md:flex-row md:items-end">
          <div>
            <p className="text-xs uppercase tracking-[0.24em] text-white/50">
              Curated &amp; Personal Archives
            </p>
            <h1 className="mt-1 font-cormorant text-4xl font-normal tracking-wide sm:text-5xl">
              Wallpaper Library
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-white/60">
              Explore regional cultural collections, revisit your custom packs, or import a portable Stilldays archive.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/45" />
              <input
                type="search"
                placeholder="Search collections..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-full border border-white/15 bg-white/5 py-1.5 pl-8 pr-4 text-xs placeholder:text-white/40 focus:border-white/35 focus:outline-none"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "name" | "updated" | "slots")}
              aria-label="Sort collections"
              className="rounded-full border border-white/15 bg-[#171a22] px-3 py-1.5 text-xs focus:outline-none"
            >
              <option value="name">Sort: Name</option>
              <option value="updated">Sort: Recently updated</option>
              <option value="slots">Sort: Completeness</option>
            </select>

            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportZip(file);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-medium hover:bg-white/15"
            >
              <Upload className="h-3.5 w-3.5" />
              {importing ? "Importing..." : "Import ZIP"}
            </button>

            <Link
              href="/studio"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#101216] hover:bg-white/90"
            >
              <Plus className="h-3.5 w-3.5" /> New Pack
            </Link>
          </div>
        </header>

        {statusMessage && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs">
            <span>{statusMessage}</span>
            <button type="button" onClick={() => setStatusMessage(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="space-y-12">
          <section>
            <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-white/55">
              Default Cultural Collections
            </h2>
            {renderPackGrid(culturalDefaults)}
          </section>

          {completedCustom.length > 0 && (
            <section>
              <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-white/55">
                My Collections
              </h2>
              {renderPackGrid(completedCustom)}
            </section>
          )}

          {draftCustom.length > 0 && (
            <section>
              <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-white/55">
                Draft Collections
              </h2>
              {renderPackGrid(draftCustom)}
            </section>
          )}

          {recentPacks.length > 0 && (
            <section>
              <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-white/55">
                Recently Used
              </h2>
              {renderPackGrid(recentPacks)}
            </section>
          )}
        </div>
      </div>

      {/* 12-Month Collection Preview Modal */}
      {inspectPack && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${inspectPack.name} preview`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setInspectPack(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-white/15 bg-[#14171f] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 className="font-cormorant text-3xl font-medium">
                  {inspectPack.name}
                </h2>
                <p className="mt-1 text-xs text-white/60">{inspectPack.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectPack(null)}
                aria-label="Close pack preview"
                className="rounded-full p-1.5 text-white/65 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {MONTH_NAMES.map((name, idx) => {
                const month = idx as MonthIndex;
                const slot = inspectPack.wallpapers[month];
                const url = inspectThumbs[month];
                return (
                  <div
                    key={name}
                    className="overflow-hidden rounded-xl border border-white/10 bg-white/5"
                  >
                    <div className="aspect-video bg-black/40">
                      {url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={url}
                          alt={slot?.title ?? name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[11px] text-white/35">
                          Empty
                        </div>
                      )}
                    </div>
                    <div className="px-3 py-2">
                      <div className="text-xs font-medium">{name}</div>
                      <div className="truncate text-[11px] text-white/50">
                        {slot?.title ?? "Unassigned"}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
