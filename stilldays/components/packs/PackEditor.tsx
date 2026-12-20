"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Download,
  FolderPlus,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import type {
  AdaptiveTheme,
  MonthIndex,
  PackCategory,
  TypographyProfileId,
  WallpaperPack,
} from "@/types";
import { adaptiveCanvas } from "@/engine/adaptive-canvas";
import { getDefaultFallbackTheme } from "@/engine/theme-generator";
import { MONTH_NAMES } from "@/lib/dates";
import { exportWallpaperPackZip } from "@/lib/pack-export";
import { importWallpaperPackZip } from "@/lib/pack-import";
import { usePackStore } from "@/stores/pack-store";
import { usePreferenceStore } from "@/stores/preference-store";
import { MonthUploadSlot } from "./MonthUploadSlot";

interface StagedBulkFile {
  id: string;
  file: File;
  previewUrl: string;
  assignedMonth: MonthIndex | "";
}

export function PackEditor() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const packIdParam = searchParams.get("packId");

  const bulkInputRef = useRef<HTMLInputElement | null>(null);
  const zipInputRef = useRef<HTMLInputElement | null>(null);

  const customPacks = usePackStore((s) => s.customPacks);
  const createCustomPack = usePackStore((s) => s.createCustomPack);
  const updateCustomPack = usePackStore((s) => s.updateCustomPack);
  const uploadMonthWallpaper = usePackStore((s) => s.uploadMonthWallpaper);
  const reassignMonthWallpaper = usePackStore((s) => s.reassignMonthWallpaper);
  const setCoverFromMonth = usePackStore((s) => s.setCoverFromMonth);
  const resolveWallpaperUrl = usePackStore((s) => s.resolveWallpaperUrl);
  const loadPacks = usePackStore((s) => s.loadPacks);

  const setActivePack = usePreferenceStore((s) => s.setActivePack);

  const [activePackId, setActivePackId] = useState<string | null>(packIdParam);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creator, setCreator] = useState("Personal Studio");
  const [category, setCategory] = useState<PackCategory>("personal");
  const [culturalTheme, setCulturalTheme] = useState("Custom Editorial");
  const [typographyProfile, setTypographyProfile] =
    useState<TypographyProfileId>("editorial-serif");

  const [thumbUrls, setThumbUrls] = useState<Partial<Record<MonthIndex, string>>>({});
  const [uploadingMonths, setUploadingMonths] = useState<Record<number, boolean>>({});
  const [stagedFiles, setStagedFiles] = useState<StagedBulkFile[]>([]);
  const [inspectMonth, setInspectMonth] = useState<MonthIndex | null>(null);
  const [inspectFullUrl, setInspectFullUrl] = useState<string | null>(null);
  const [inspectTheme, setInspectTheme] = useState<AdaptiveTheme>(
    getDefaultFallbackTheme(true)
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const editingPack: WallpaperPack | undefined = useMemo(
    () => customPacks.find((p) => p.id === activePackId),
    [customPacks, activePackId]
  );

  // Sync pack selector or URL query param
  useEffect(() => {
    if (packIdParam) {
      setActivePackId(packIdParam);
    }
  }, [packIdParam]);

  useEffect(() => {
    if (!editingPack) return;
    setName(editingPack.name);
    setDescription(editingPack.description);
    setCreator(editingPack.creator);
    setCategory(editingPack.category);
    setCulturalTheme(editingPack.culturalTheme);
    setTypographyProfile(editingPack.typographyProfile);
  }, [editingPack]);

  // Resolve thumbnails for the 12 slots
  useEffect(() => {
    if (!editingPack) {
      setThumbUrls({});
      return;
    }
    let cancelled = false;
    async function resolveSlots() {
      const next: Partial<Record<MonthIndex, string>> = {};
      for (let m = 0; m < 12; m++) {
        const month = m as MonthIndex;
        const url = await resolveWallpaperUrl(editingPack!.wallpapers[month], true);
        if (url) next[month] = url;
      }
      if (!cancelled) setThumbUrls(next);
    }
    void resolveSlots();
    return () => {
      cancelled = true;
    };
  }, [editingPack, resolveWallpaperUrl]);

  // Resolve full preview + live adaptive theme for inspected slot
  useEffect(() => {
    if (inspectMonth === null || !editingPack) return;
    const slot = editingPack.wallpapers[inspectMonth];
    if (!slot) return;
    const controller = new AbortController();

    async function runPreview() {
      const url = await resolveWallpaperUrl(slot, false);
      if (!url || controller.signal.aborted) return;
      setInspectFullUrl(url);
      try {
        const theme = await adaptiveCanvas.analyzeWallpaper({
          imageSrc: url,
          contentHash: slot!.contentHash,
          viewportWidth: 1440,
          viewportHeight: 900,
          focalPointX: slot!.focalPointX,
          focalPointY: slot!.focalPointY,
          typographyProfile: editingPack!.typographyProfile,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setInspectTheme(theme);
      } catch {
        // Ignore aborted
      }
    }
    void runPreview();
    return () => controller.abort();
  }, [inspectMonth, editingPack, resolveWallpaperUrl]);

  const ensurePackExists = async (): Promise<WallpaperPack> => {
    if (editingPack) return editingPack;
    const created = await createCustomPack({
      name: name.trim() || "Untitled Collection",
      description,
      creator,
      category,
      culturalTheme,
      typographyProfile,
    });
    setActivePackId(created.id);
    return created;
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim()) {
      setErrorMsg("Please enter a pack name.");
      return;
    }
    if (editingPack) {
      await updateCustomPack({
        ...editingPack,
        name: name.trim(),
        description: description.trim(),
        creator: creator.trim() || "Personal Studio",
        category,
        culturalTheme: culturalTheme.trim() || "Custom Editorial",
        typographyProfile,
      });
      setStatusMsg("Pack details saved.");
    } else {
      const created = await createCustomPack({
        name,
        description,
        creator,
        category,
        culturalTheme,
        typographyProfile,
      });
      setActivePackId(created.id);
      setStatusMsg(`Draft "${created.name}" created. Upload 12 monthly wallpapers below.`);
    }
  };

  const handleUploadSingle = async (month: MonthIndex, file: File) => {
    setErrorMsg(null);
    setUploadingMonths((prev) => ({ ...prev, [month]: true }));
    try {
      const pack = await ensurePackExists();
      await uploadMonthWallpaper(pack.id, month, file);
      setStatusMsg(`Uploaded ${MONTH_NAMES[month]} wallpaper.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingMonths((prev) => ({ ...prev, [month]: false }));
    }
  };

  // Bulk upload stages files for explicit month assignment instead of silently assuming file order
  const handleStageBulkFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const existingFilled = new Set(
      Object.keys(editingPack?.wallpapers ?? {}).map(Number)
    );
    const availableMonths: MonthIndex[] = [];
    for (let m = 0; m < 12; m++) {
      if (!existingFilled.has(m)) availableMonths.push(m as MonthIndex);
    }

    const nextStaged: StagedBulkFile[] = Array.from(files)
      .slice(0, 12)
      .map((file, idx) => {
        // Check if filename contains a month name for helpful default suggestion
        const lower = file.name.toLowerCase();
        const detected = MONTH_NAMES.findIndex((mn) =>
          lower.includes(mn.toLowerCase()) || lower.includes(mn.slice(0, 3).toLowerCase())
        );
        const suggested =
          detected >= 0
            ? (detected as MonthIndex)
            : availableMonths[idx] ?? "";

        return {
          id: crypto.randomUUID(),
          file,
          previewUrl: URL.createObjectURL(file),
          assignedMonth: suggested,
        };
      });

    setStagedFiles(nextStaged);
  };

  const handleConfirmBulkUpload = async () => {
    setErrorMsg(null);
    const assigned = stagedFiles.filter((f) => f.assignedMonth !== "");
    if (assigned.length === 0) {
      setErrorMsg("Assign at least one image to a month before confirming.");
      return;
    }

    // Check for duplicate month assignments in staging queue
    const used = new Set<number>();
    for (const item of assigned) {
      if (used.has(item.assignedMonth as number)) {
        setErrorMsg(
          `Multiple files are assigned to ${MONTH_NAMES[item.assignedMonth as MonthIndex]}. Please pick unique months.`
        );
        return;
      }
      used.add(item.assignedMonth as number);
    }

    const pack = await ensurePackExists();
    for (const item of assigned) {
      const month = item.assignedMonth as MonthIndex;
      setUploadingMonths((prev) => ({ ...prev, [month]: true }));
      try {
        await uploadMonthWallpaper(pack.id, month, item.file);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed during bulk upload.");
      } finally {
        setUploadingMonths((prev) => ({ ...prev, [month]: false }));
      }
    }

    for (const item of stagedFiles) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setStagedFiles([]);
    setStatusMsg(`Assigned ${assigned.length} wallpapers to ${pack.name}.`);
  };

  const handleUpdateInspectFocal = async (fx: number, fy: number) => {
    if (!editingPack || inspectMonth === null) return;
    const slot = editingPack.wallpapers[inspectMonth];
    if (!slot) return;
    await updateCustomPack({
      ...editingPack,
      wallpapers: {
        ...editingPack.wallpapers,
        [inspectMonth]: {
          ...slot,
          focalPointX: fx,
          focalPointY: fy,
          updatedAt: new Date().toISOString(),
        },
      },
    });
  };

  const filledCount = editingPack ? Object.keys(editingPack.wallpapers).length : 0;
  const isComplete = filledCount === 12;

  return (
    <div className="min-h-screen bg-[#0f1116] px-5 pb-24 pt-24 text-[#f5f2eb] sm:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-col justify-between gap-5 border-b border-white/10 pb-7 md:flex-row md:items-end">
          <div>
            <p className="text-xs uppercase tracking-[0.24em] text-white/50">
              Custom Collection Workspace
            </p>
            <h1 className="mt-1 font-cormorant text-4xl font-normal tracking-wide sm:text-5xl">
              Pack Studio
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-white/60">
              Compose a twelve-month artistic wallpaper collection. Incomplete packs save automatically as drafts; all twelve months are required before applying.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {customPacks.length > 0 && (
              <select
                value={activePackId ?? ""}
                onChange={(e) => setActivePackId(e.target.value || null)}
                aria-label="Select custom pack to edit"
                className="rounded-full border border-white/15 bg-[#171a22] px-4 py-2 text-xs text-white"
              >
                <option value="">+ Start New Pack</option>
                {customPacks.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({Object.keys(p.wallpapers).length}/12)
                  </option>
                ))}
              </select>
            )}

            <input
              ref={zipInputRef}
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const imported = await importWallpaperPackZip(file);
                  await loadPacks();
                  setActivePackId(imported.id);
                  setStatusMsg(`Imported "${imported.name}" into Pack Studio.`);
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : "Import failed.");
                }
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => zipInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium hover:bg-white/15"
            >
              <Upload className="h-3.5 w-3.5" /> Import ZIP
            </button>

            {editingPack && (
              <button
                type="button"
                onClick={async () => {
                  const blob = await exportWallpaperPackZip(editingPack);
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${editingPack.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.zip`;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 4000);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium hover:bg-white/15"
              >
                <Download className="h-3.5 w-3.5" /> Export ZIP
              </button>
            )}

            <button
              type="button"
              disabled={!editingPack || !isComplete}
              onClick={() => {
                if (!editingPack || !isComplete) return;
                setActivePack(editingPack.id);
                router.push("/");
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold transition ${
                editingPack && isComplete
                  ? "bg-white text-[#101216] hover:bg-white/90"
                  : "cursor-not-allowed bg-white/10 text-white/40"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Apply to Calendar ({filledCount}/12)
            </button>
          </div>
        </header>

        {errorMsg && (
          <div className="mb-5 flex items-center justify-between rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-2.5 text-xs text-red-200">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {statusMsg && (
          <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
            <span>{statusMsg}</span>
            <button type="button" onClick={() => setStatusMsg(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Step 1 & 2: Pack Metadata */}
        <form
          onSubmit={handleSaveMeta}
          className="mb-8 rounded-2xl border border-white/10 bg-[#151821] p-6"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-white/75">
              1. Collection Identity
            </h2>
            <span className="rounded-full bg-white/10 px-3 py-0.5 text-[11px] tabular-nums text-white/75">
              Status: {isComplete ? "Complete" : `Draft (${filledCount}/12)`}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="text-white/70">Pack Name *</span>
              <input
                type="text"
                required
                placeholder="e.g., Monsoon Watercolors"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white focus:border-white/40 focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-white/70">Creator</span>
              <input
                type="text"
                value={creator}
                onChange={(e) => setCreator(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white focus:border-white/40 focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-white/70">Typography Profile</span>
              <select
                value={typographyProfile}
                onChange={(e) =>
                  setTypographyProfile(e.target.value as TypographyProfileId)
                }
                className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white focus:outline-none"
              >
                <option value="editorial-serif">Editorial Serif (Cormorant)</option>
                <option value="classic-serif">Classic Serif (Playfair)</option>
                <option value="expressive-display">Expressive Display (DM Serif)</option>
                <option value="contemporary-sans">Contemporary Sans (Manrope)</option>
                <option value="minimal-geometric">Minimal Geometric (Space Grotesk)</option>
                <option value="humanist-sans">Humanist Sans (Inter)</option>
              </select>
            </label>

            <label className="space-y-1 text-xs md:col-span-2">
              <span className="text-white/70">Description</span>
              <input
                type="text"
                placeholder="Artistic mood, seasonal inspiration, or story..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white focus:border-white/40 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-white/70">Category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as PackCategory)}
                  className="w-full rounded-xl border border-white/15 bg-black/30 px-2.5 py-2 text-sm text-white"
                >
                  <option value="personal">Personal</option>
                  <option value="cultural">Cultural</option>
                  <option value="nature">Nature</option>
                  <option value="architecture">Architecture</option>
                  <option value="editorial">Editorial</option>
                  <option value="minimal">Minimal</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-white/70">Theme</span>
                <input
                  type="text"
                  value={culturalTheme}
                  onChange={(e) => setCulturalTheme(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/30 px-2.5 py-2 text-sm text-white"
                />
              </label>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <input
                ref={bulkInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="hidden"
                onChange={(e) => handleStageBulkFiles(e.target.files)}
              />
              <button
                type="button"
                onClick={() => bulkInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-medium hover:bg-white/15"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Bulk Upload (up to 12 images)
              </button>
            </div>

            <button
              type="submit"
              className="rounded-full bg-white px-5 py-1.5 text-xs font-semibold text-[#101216] hover:bg-white/90"
            >
              {editingPack ? "Save Pack Details" : "Create Draft Pack"}
            </button>
          </div>
        </form>

        {/* Explicit Month Assignment Staging Queue for Bulk Uploads */}
        {stagedFiles.length > 0 && (
          <div className="mb-8 rounded-2xl border border-amber-300/30 bg-amber-400/5 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-amber-200">
                  Assign Uploaded Images to Months
                </h3>
                <p className="text-xs text-white/60">
                  Confirm which month each file belongs to before optimizing and saving.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stagedFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
                    setStagedFiles([]);
                  }}
                  className="rounded-full border border-white/15 px-3 py-1 text-xs text-white/75"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmBulkUpload()}
                  className="rounded-full bg-amber-300 px-4 py-1 text-xs font-semibold text-[#101216]"
                >
                  Confirm &amp; Optimize ({stagedFiles.length})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {stagedFiles.map((item) => (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-xl border border-white/10 bg-black/40 p-2"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="aspect-video w-full rounded-lg object-cover"
                  />
                  <div className="mt-1.5 truncate text-[10px] text-white/60">
                    {item.file.name}
                  </div>
                  <select
                    value={item.assignedMonth}
                    onChange={(e) => {
                      const val = e.target.value === "" ? "" : (Number(e.target.value) as MonthIndex);
                      setStagedFiles((prev) =>
                        prev.map((s) => (s.id === item.id ? { ...s, assignedMonth: val } : s))
                      );
                    }}
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#151821] px-2 py-1 text-xs"
                  >
                    <option value="">Select month...</option>
                    {MONTH_NAMES.map((mn, mIdx) => (
                      <option key={mn} value={mIdx}>
                        {mn}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 12 Monthly Slots */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-white/55">
              2. Twelve Monthly Wallpapers (Drag between months to swap)
            </h2>
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-amber-300 transition-all duration-300"
                style={{ width: `${Math.round((filledCount / 12) * 100)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 12 }, (_, idx) => {
              const month = idx as MonthIndex;
              const slot = editingPack?.wallpapers[month];
              const isCover = Boolean(
                editingPack?.coverImageId &&
                  slot?.imageAssetId === editingPack.coverImageId
              );

              return (
                <MonthUploadSlot
                  key={month}
                  month={month}
                  slot={slot}
                  thumbUrl={thumbUrls[month]}
                  isCover={isCover}
                  uploading={Boolean(uploadingMonths[month])}
                  onUploadFile={handleUploadSingle}
                  onReassignMonth={(from, to) => {
                    if (editingPack) void reassignMonthWallpaper(editingPack.id, from, to);
                  }}
                  onSetAsCover={(m) => {
                    if (editingPack) void setCoverFromMonth(editingPack.id, m);
                  }}
                  onInspectSlot={(m) => setInspectMonth(m)}
                />
              );
            })}
          </div>
        </section>
      </div>

      {/* Focal Point & Adaptive Composition Preview Modal */}
      {inspectMonth !== null && editingPack?.wallpapers[inspectMonth] && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-lg"
          onClick={() => setInspectMonth(null)}
        >
          <div
            className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#14171f] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-cormorant text-2xl">
                  {MONTH_NAMES[inspectMonth]} — Adaptive Preview &amp; Focal Point
                </h3>
                <p className="text-xs text-white/55">
                  Click anywhere on the image to set the focal point. Adaptive engine placed calendar:{" "}
                  <strong className="text-white/90">{inspectTheme.layoutPosition}</strong> (contrast{" "}
                  {inspectTheme.contrastScore}:1)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectMonth(null)}
                className="rounded-full p-1.5 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const fx = Math.round(((e.clientX - rect.left) / rect.width) * 100);
                const fy = Math.round(((e.clientY - rect.top) / rect.height) * 100);
                void handleUpdateInspectFocal(fx, fy);
              }}
              className="relative aspect-video cursor-crosshair overflow-hidden rounded-xl border border-white/10"
            >
              {inspectFullUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={inspectFullUrl}
                  alt={MONTH_NAMES[inspectMonth]}
                  className="h-full w-full object-cover"
                />
              )}
              <div
                className="pointer-events-none absolute inset-0"
                style={{ background: inspectTheme.gradientCSS }}
              />
              {/* Focal point crosshair */}
              <div
                className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-amber-300 shadow"
                style={{
                  left: `${editingPack.wallpapers[inspectMonth]!.focalPointX}%`,
                  top: `${editingPack.wallpapers[inspectMonth]!.focalPointY}%`,
                }}
              />
              {/* Simulated calendar preview badge */}
              <div
                className={`pointer-events-none absolute inset-y-0 flex w-2/5 flex-col justify-center px-6 ${
                  inspectTheme.layoutPosition.includes("right") ? "right-0" : "left-0"
                }`}
                style={{
                  color: inspectTheme.foregroundColor,
                  textShadow: inspectTheme.shadowCSS,
                }}
              >
                <div className="font-cormorant text-3xl">{MONTH_NAMES[inspectMonth]}</div>
                <div className="mt-1 text-[10px] uppercase tracking-[0.2em] opacity-75">
                  MON TUE WED THU FRI SAT SUN
                </div>
                <div className="mt-2 flex items-center gap-1 text-xs opacity-85">
                  <Sparkles className="h-3 w-3" style={{ color: inspectTheme.accentColor }} />
                  <span>Adaptive typography preview</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
