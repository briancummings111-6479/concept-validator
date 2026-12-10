"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Compass,
  FolderKanban,
  LogOut,
  Plus,
  Settings,
  ShieldAlert,
  UserCircle2,
} from "lucide-react";

interface TopNavProps {
  offlineDemoMode?: boolean;
}

export function TopNav({ offlineDemoMode }: TopNavProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-4 sm:gap-6">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap font-semibold tracking-tight text-slate-900"
          >
            <Compass className="h-5 w-5 shrink-0 text-blue-700" />
            <span>Concept Validator</span>
          </Link>

          <nav className="flex items-center gap-1">
            <Link
              href="/"
              title="Portfolio"
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium transition sm:px-3 ${
                pathname === "/"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <FolderKanban className="h-4 w-4 shrink-0" />
              <span className="hidden md:inline">Portfolio</span>
            </Link>
            <Link
              href="/profile"
              title="Founder Profiles"
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium transition sm:px-3 ${
                pathname === "/profile"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <UserCircle2 className="h-4 w-4 shrink-0" />
              <span className="hidden md:inline">Profile</span>
            </Link>
            <Link
              href="/settings"
              title="Settings"
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium transition sm:px-3 ${
                pathname === "/settings"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span className="hidden md:inline">Settings</span>
            </Link>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {offlineDemoMode && (
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
              title="Offline Demo Mode uses deterministic fixtures and $0 live API calls"
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Offline</span>
              <span className="hidden sm:inline">Offline Demo Mode</span>
            </Link>
          )}

          <Link
            href="/concepts/new"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-2.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-blue-800 sm:px-3 sm:text-sm"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>New</span>
            <span className="hidden sm:inline">Concept</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            title="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
