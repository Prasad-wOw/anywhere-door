"use client";

import { useEffect, useRef, useState } from "react";
import {
  Cloud,
  Database,
  Download,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import { db, getStorageEstimate } from "@/database";
import { clearMemoryThemeCache } from "@/engine/theme-cache";
import { SUPPORTED_HOLIDAY_REGIONS } from "@/lib/holidays";
import { formatBytes } from "@/lib/image-processing";
import {
  getSupabaseClient,
  isCloudConfigured,
  syncPreferencesToCloud,
  syncTasksToCloud,
} from "@/lib/supabase-client";
import { usePackStore } from "@/stores/pack-store";
import { usePreferenceStore } from "@/stores/preference-store";
import { useTaskStore } from "@/stores/task-store";
import type { CustomHoliday, Task, TaskPriority } from "@/types";

export function SettingsView() {
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const prefs = usePreferenceStore((s) => s.prefs);
  const updatePrefs = usePreferenceStore((s) => s.updatePrefs);
  const resetAllPreferences = usePreferenceStore((s) => s.resetAllPreferences);

  const tasks = useTaskStore((s) => s.tasks);
  const customHolidays = useTaskStore((s) => s.customHolidays);
  const addCustomHoliday = useTaskStore((s) => s.addCustomHoliday);
  const removeCustomHoliday = useTaskStore((s) => s.removeCustomHoliday);
  const clearAllUserTasks = useTaskStore((s) => s.clearAllUserTasks);
  const loadTasks = useTaskStore((s) => s.loadTasks);

  const customPacks = usePackStore((s) => s.customPacks);
  const deleteCustomPack = usePackStore((s) => s.deleteCustomPack);

  const [storageInfo, setStorageInfo] = useState({
    usedBytes: 0,
    quotaBytes: 0,
    percentUsed: 0,
  });
  const [holDate, setHolDate] = useState("");
  const [holName, setHolName] = useState("");
  const [holAnnual, setHolAnnual] = useState(true);
  const [holType, setHolType] = useState<CustomHoliday["type"]>("birthday");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Optional Supabase cloud state
  const cloudAvailable = isCloudConfigured();
  const [cloudEmail, setCloudEmail] = useState("");
  const [cloudUserEmail, setCloudUserEmail] = useState<string | null>(null);

  useEffect(() => {
    void getStorageEstimate().then(setStorageInfo);
    const client = getSupabaseClient();
    if (client) {
      void client.auth.getUser().then(({ data }) => {
        setCloudUserEmail(data.user?.email ?? null);
      });
    }
  }, []);

  const toggleRegion = (code: string) => {
    const exists = prefs.holidayRegions.includes(code);
    const next = exists
      ? prefs.holidayRegions.filter((r) => r !== code)
      : [...prefs.holidayRegions, code];
    updatePrefs({ holidayRegions: next });
  };

  const handleExportPersonalData = () => {
    const payload = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      preferences: prefs,
      tasks,
      customHolidays,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stilldays-personal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setStatusMessage("Exported personal tasks, holidays, and preferences.");
  };

  const handleImportPersonalData = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text) as {
        tasks?: Task[];
        customHolidays?: CustomHoliday[];
      };
      if (Array.isArray(data.tasks) && data.tasks.length > 0) {
        await db.tasks.bulkPut(data.tasks);
      }
      if (Array.isArray(data.customHolidays) && data.customHolidays.length > 0) {
        await db.customHolidays.bulkPut(data.customHolidays);
      }
      await loadTasks();
      setStatusMessage("Imported personal backup safely into IndexedDB.");
    } catch {
      setStatusMessage("Invalid personal backup file.");
    }
  };

  const handleClearAnalysisCache = async () => {
    clearMemoryThemeCache();
    await db.analysisCache.clear();
    setStatusMessage("Cleared cached adaptive canvas analysis.");
  };

  const handleResetApp = async () => {
    if (
      !window.confirm(
        "Reset Stilldays? This will delete all tasks, custom holidays, custom packs, and reset preferences."
      )
    ) {
      return;
    }
    await db.tasks.clear();
    await db.customHolidays.clear();
    await db.analysisCache.clear();
    for (const p of customPacks) {
      await deleteCustomPack(p.id);
    }
    resetAllPreferences();
    await loadTasks();
    setStatusMessage("Application reset to clean defaults.");
  };

  return (
    <div className="min-h-screen bg-[#0f1116] px-5 pb-24 pt-24 text-[#f5f2eb] sm:px-10">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 border-b border-white/10 pb-6">
          <p className="text-xs uppercase tracking-[0.24em] text-white/50">
            Preferences &amp; Local Storage
          </p>
          <h1 className="mt-1 font-cormorant text-4xl font-normal tracking-wide sm:text-5xl">
            Settings
          </h1>
          <p className="mt-2 text-sm text-white/60">
            Customize calendar behavior, adaptive aesthetics, regional holidays, and local-first backups.
          </p>
        </header>

        {statusMessage && (
          <div className="mb-6 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
            {statusMessage}
          </div>
        )}

        <div className="space-y-8">
          {/* Calendar Preferences */}
          <section className="rounded-2xl border border-white/10 bg-[#151821] p-6">
            <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-white/65">
              Calendar &amp; Regional Holidays
            </h2>

            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
              <label className="space-y-1">
                <span className="text-white/70">Week Starts On</span>
                <select
                  value={prefs.firstDayOfWeek}
                  onChange={(e) =>
                    updatePrefs({ firstDayOfWeek: Number(e.target.value) as 0 | 1 })
                  }
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2"
                >
                  <option value={1}>Monday</option>
                  <option value={0}>Sunday</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-white/70">Locale</span>
                <select
                  value={prefs.locale}
                  onChange={(e) => updatePrefs({ locale: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2"
                >
                  <option value="en-US">English (US)</option>
                  <option value="en-GB">English (UK)</option>
                  <option value="en-IN">English (India)</option>
                  <option value="fr-FR">Français</option>
                  <option value="de-DE">Deutsch</option>
                  <option value="zh-CN">中文 (简体)</option>
                </select>
              </label>

              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-3 py-2">
                <span>Show ISO week numbers</span>
                <input
                  type="checkbox"
                  checked={prefs.showWeekNumbers}
                  onChange={(e) => updatePrefs({ showWeekNumbers: e.target.checked })}
                  className="accent-amber-300"
                />
              </label>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="text-white/70">
                  Active Holiday Regions (Independent of wallpaper pack)
                </span>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={prefs.showHolidays}
                    onChange={(e) => updatePrefs({ showHolidays: e.target.checked })}
                    className="accent-amber-300"
                  />
                  <span>Show holidays on calendar</span>
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {SUPPORTED_HOLIDAY_REGIONS.map((region) => {
                  const active = prefs.holidayRegions.includes(region.code);
                  return (
                    <button
                      key={region.code}
                      type="button"
                      onClick={() => toggleRegion(region.code)}
                      className={`rounded-full border px-3 py-1 text-xs transition ${
                        active
                          ? "border-amber-300/60 bg-amber-300/20 text-amber-200"
                          : "border-white/15 bg-white/5 text-white/65 hover:text-white"
                      }`}
                    >
                      {region.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Personal Birthdays & Custom Holidays */}
            <div className="mt-6 border-t border-white/10 pt-5">
              <h3 className="mb-2 text-xs font-medium text-white/80">
                Personal Anniversaries, Birthdays &amp; Custom Holidays
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!holDate || !holName.trim()) return;
                  await addCustomHoliday({
                    date: holDate,
                    name: holName.trim(),
                    annual: holAnnual,
                    type: holType,
                  });
                  setHolName("");
                  setStatusMessage("Added personal date.");
                }}
                className="flex flex-wrap items-center gap-2 text-xs"
              >
                <input
                  type="date"
                  required
                  value={holDate}
                  onChange={(e) => setHolDate(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/35 px-3 py-1.5"
                />
                <input
                  type="text"
                  required
                  placeholder="Title (e.g., Mom's Birthday)"
                  value={holName}
                  onChange={(e) => setHolName(e.target.value)}
                  className="min-w-[180px] flex-1 rounded-xl border border-white/15 bg-black/35 px-3 py-1.5"
                />
                <select
                  value={holType}
                  onChange={(e) => setHolType(e.target.value as CustomHoliday["type"])}
                  className="rounded-xl border border-white/15 bg-black/35 px-2.5 py-1.5"
                >
                  <option value="birthday">Birthday</option>
                  <option value="anniversary">Anniversary</option>
                  <option value="holiday">Holiday</option>
                </select>
                <label className="flex items-center gap-1.5 px-2">
                  <input
                    type="checkbox"
                    checked={holAnnual}
                    onChange={(e) => setHolAnnual(e.target.checked)}
                    className="accent-amber-300"
                  />
                  <span>Yearly</span>
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 font-semibold text-[#101216]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </form>

              {customHolidays.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {customHolidays.map((ch) => (
                    <span
                      key={ch.id}
                      className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs"
                    >
                      <span>
                        {ch.date} · {ch.name} {ch.annual ? "(Annual)" : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => void removeCustomHoliday(ch.id)}
                        aria-label={`Remove ${ch.name}`}
                        className="text-white/50 hover:text-red-300"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Appearance & Motion */}
          <section className="rounded-2xl border border-white/10 bg-[#151821] p-6">
            <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-white/65">
              Appearance &amp; Atmosphere
            </h2>

            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-4 py-3">
                <div>
                  <div className="font-medium">Adaptive Canvas Engine</div>
                  <div className="text-[11px] text-white/50">
                    Automatically analyze wallpapers for color, contrast, and layout.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.adaptiveThemeEnabled}
                  onChange={(e) =>
                    updatePrefs({ adaptiveThemeEnabled: e.target.checked })
                  }
                  className="accent-amber-300"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-4 py-3">
                <div>
                  <div className="font-medium">Ambient Effects</div>
                  <div className="text-[11px] text-white/50">
                    Subtle snowfall, monsoon rain, falling leaves, or warm glow.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.ambientEffectsEnabled}
                  onChange={(e) =>
                    updatePrefs({ ambientEffectsEnabled: e.target.checked })
                  }
                  className="accent-amber-300"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-4 py-3">
                <div>
                  <div className="font-medium">Reduced Motion</div>
                  <div className="text-[11px] text-white/50">
                    Minimize crossfades and disable ambient particles.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.reducedMotion}
                  onChange={(e) => updatePrefs({ reducedMotion: e.target.checked })}
                  className="accent-amber-300"
                />
              </label>

              <label className="space-y-1 rounded-xl border border-white/10 bg-black/20 px-4 py-3">
                <div className="flex justify-between">
                  <span className="font-medium">Calendar Scale</span>
                  <span>{prefs.calendarScale.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.25}
                  step={0.05}
                  value={prefs.calendarScale}
                  onChange={(e) =>
                    updatePrefs({ calendarScale: Number(e.target.value) })
                  }
                  className="w-full accent-amber-300"
                />
              </label>
            </div>
          </section>

          {/* Task Preferences */}
          <section className="rounded-2xl border border-white/10 bg-[#151821] p-6">
            <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-white/65">
              Quiet Task System
            </h2>
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
              <label className="space-y-1">
                <span className="text-white/70">Indicator Style</span>
                <select
                  value={prefs.taskIndicatorStyle}
                  onChange={(e) =>
                    updatePrefs({
                      taskIndicatorStyle: e.target.value as "dot" | "ring" | "bar",
                    })
                  }
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2"
                >
                  <option value="dot">Subtle Dot</option>
                  <option value="ring">Hollow Ring</option>
                  <option value="bar">Micro Bar</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-white/70">Default Priority</span>
                <select
                  value={prefs.defaultTaskPriority}
                  onChange={(e) =>
                    updatePrefs({
                      defaultTaskPriority: e.target.value as TaskPriority,
                    })
                  }
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>

              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-3 py-2">
                <span>Show completed dots</span>
                <input
                  type="checkbox"
                  checked={prefs.showCompletedTasks}
                  onChange={(e) =>
                    updatePrefs({ showCompletedTasks: e.target.checked })
                  }
                  className="accent-amber-300"
                />
              </label>
            </div>
          </section>

          {/* Privacy, Storage & Backup */}
          <section className="rounded-2xl border border-white/10 bg-[#151821] p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/65">
                <Database className="h-3.5 w-3.5" />
                Privacy, Local Storage &amp; Backup
              </h2>
              <span className="text-xs text-white/55">
                {formatBytes(storageInfo.usedBytes)} used{" "}
                {storageInfo.quotaBytes > 0
                  ? `(${storageInfo.percentUsed}% of ${formatBytes(storageInfo.quotaBytes)})`
                  : ""}
              </span>
            </div>

            <p className="mb-4 text-xs leading-relaxed text-white/55">
              All custom wallpaper packs, tasks, and preferences stay locally in your browser&apos;s IndexedDB. Browser-managed storage may be cleared if site data is wiped; export a backup regularly.
            </p>

            <div className="flex flex-wrap gap-2.5 text-xs">
              <button
                type="button"
                onClick={handleExportPersonalData}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 hover:bg-white/15"
              >
                <Download className="h-3.5 w-3.5" /> Export Personal Backup
              </button>

              <input
                ref={backupInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportPersonalData(file);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 hover:bg-white/15"
              >
                <Upload className="h-3.5 w-3.5" /> Import Personal Backup
              </button>

              <button
                type="button"
                onClick={() => void handleClearAnalysisCache()}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 hover:bg-white/15"
              >
                Clear Analysis Cache
              </button>

              <button
                type="button"
                onClick={() => {
                  if (window.confirm("Delete all personal tasks?")) {
                    void clearAllUserTasks();
                    setStatusMessage("All tasks deleted.");
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-400/25 bg-red-500/10 px-4 py-2 text-red-200 hover:bg-red-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete All Tasks
              </button>

              <button
                type="button"
                onClick={() => void handleResetApp()}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-400/25 bg-red-500/10 px-4 py-2 text-red-200 hover:bg-red-500/20"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Application
              </button>
            </div>
          </section>

          {/* Optional Cloud Synchronization */}
          <section className="rounded-2xl border border-white/10 bg-[#151821] p-6">
            <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/65">
              <Cloud className="h-3.5 w-3.5" />
              Optional Cloud Synchronization
            </h2>
            {!cloudAvailable ? (
              <p className="text-xs leading-relaxed text-white/55">
                Cloud synchronization is not configured in this environment (`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are unset). Stilldays runs 100% locally and offline without requiring any account.
              </p>
            ) : cloudUserEmail ? (
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <span>Signed in as {cloudUserEmail}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await syncTasksToCloud(tasks);
                      await syncPreferencesToCloud(prefs);
                      setStatusMessage(
                        res.error ?? `Synchronized ${res.synced} tasks to cloud.`
                      );
                    }}
                    className="rounded-full bg-white px-4 py-1.5 font-semibold text-[#101216]"
                  >
                    Sync Now
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const client = getSupabaseClient();
                      await client?.auth.signOut();
                      setCloudUserEmail(null);
                      setStatusMessage("Signed out. Local data remains intact.");
                    }}
                    className="rounded-full border border-white/15 px-4 py-1.5"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const client = getSupabaseClient();
                  if (!client || !cloudEmail.trim()) return;
                  const { error } = await client.auth.signInWithOtp({
                    email: cloudEmail.trim(),
                  });
                  setStatusMessage(
                    error
                      ? error.message
                      : "Magic sign-in link sent to your email."
                  );
                }}
                className="mt-3 flex flex-wrap gap-2 text-xs"
              >
                <input
                  type="email"
                  required
                  placeholder="Email for magic link sync..."
                  value={cloudEmail}
                  onChange={(e) => setCloudEmail(e.target.value)}
                  className="min-w-[220px] flex-1 rounded-xl border border-white/15 bg-black/35 px-3 py-2"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-white px-4 py-2 font-semibold text-[#101216]"
                >
                  Send Sign-In Link
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
