"use client";

import { useEffect, useState } from "react";
import { usePackStore } from "@/stores/pack-store";
import { usePreferenceStore } from "@/stores/preference-store";
import { useTaskStore } from "@/stores/task-store";

export function useBootstrap() {
  const [ready, setReady] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  const hydratePrefs = usePreferenceStore((s) => s.hydrate);
  const loadPacks = usePackStore((s) => s.loadPacks);
  const loadTasks = useTaskStore((s) => s.loadTasks);

  useEffect(() => {
    let active = true;

    async function init() {
      await Promise.all([hydratePrefs(), loadPacks(), loadTasks()]);
      if (active) setReady(true);
    }

    void init();

    // Register Service Worker for offline PWA support
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Non-blocking if SW registration fails in dev
      });
    }

    const updateOnline = () => setIsOffline(!navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);

    return () => {
      active = false;
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, [hydratePrefs, loadPacks, loadTasks]);

  return { ready, isOffline };
}
