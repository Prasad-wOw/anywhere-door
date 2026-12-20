"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  Grid3X3,
  Images,
  Palette,
  Settings,
} from "lucide-react";

interface FloatingNavProps {
  hidden?: boolean;
  onCalendarPage?: boolean;
}

const NAV_ITEMS = [
  { href: "/", label: "Calendar", icon: Calendar },
  { href: "/gallery", label: "Year Gallery", icon: Grid3X3 },
  { href: "/library", label: "Library", icon: Images },
  { href: "/studio", label: "Pack Studio", icon: Palette },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function FloatingNav({ hidden = false, onCalendarPage = false }: FloatingNavProps) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary navigation"
      className={`fixed left-1/2 top-4 z-40 -translate-x-1/2 transition-all duration-500 ${
        hidden
          ? "pointer-events-none -translate-y-4 opacity-0"
          : "translate-y-0 opacity-100"
      }`}
    >
      <div
        className={`flex items-center gap-1 rounded-full px-2 py-1.5 backdrop-blur-md transition-colors duration-500 ${
          onCalendarPage
            ? "border border-white/10 bg-black/25 hover:bg-black/45"
            : "border border-white/15 bg-[#151820]/85 shadow-lg"
        }`}
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              title={item.label}
              className={`group flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium tracking-wide transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-accent)] ${
                active
                  ? "bg-white/15 text-white shadow-sm"
                  : "text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
