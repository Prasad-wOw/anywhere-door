"use client";

import { usePathname } from "next/navigation";
import { WifiOff } from "lucide-react";
import { useBootstrap } from "@/hooks/useBootstrap";
import { usePreferenceStore } from "@/stores/preference-store";
import { FloatingNav } from "./FloatingNav";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { isOffline } = useBootstrap();
  const pathname = usePathname();
  const immersiveMode = usePreferenceStore((s) => s.prefs.immersiveMode);

  const isCalendarPage = pathname === "/";

  return (
    <div className="relative min-h-screen w-full">
      <FloatingNav
        hidden={isCalendarPage && immersiveMode}
        onCalendarPage={isCalendarPage}
      />

      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-full border border-amber-400/30 bg-black/75 px-3 py-1.5 text-xs text-amber-200 backdrop-blur-md"
        >
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Offline mode · Local archive active</span>
        </div>
      )}

      {children}
    </div>
  );
}
