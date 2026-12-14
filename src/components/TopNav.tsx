"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  Columns3,
  Compass,
  FolderKanban,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Plus,
  Settings,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Sun,
  UserCircle2,
  X,
} from "lucide-react";
import { useDevice } from "@/components/DeviceProvider";
import { useTheme } from "@/components/ThemeProvider";

interface TopNavProps {
  offlineDemoMode?: boolean;
}

export function TopNav({ offlineDemoMode }: TopNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { isMobile, detectedMobile, viewMode, setViewMode } = useDevice();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="no-print sticky top-0 z-30 w-full overflow-x-clip border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-6">
          <Link
            href="/"
            className="flex min-w-0 shrink items-center gap-2 whitespace-nowrap font-semibold tracking-tight text-slate-900 sm:gap-2.5"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-blue-400 shadow-xs">
              <Compass className="h-4 w-4" />
            </div>
            <div className="min-w-0 leading-tight">
              <span
                className={
                  isMobile
                    ? "block truncate text-sm font-semibold"
                    : "block truncate text-sm font-bold"
                }
              >
                Concept Validator
              </span>
              {!isMobile && (
                <span className="block text-[10px] font-medium text-slate-500">
                  7-Pillar Evidence Underwriting
                </span>
              )}
            </div>
          </Link>

          {!isMobile && (
            <nav className="flex items-center gap-1">
              <Link
                href="/"
                title="Portfolio"
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  pathname === "/"
                    ? "bg-blue-50 font-semibold text-blue-800 ring-1 ring-inset ring-blue-200"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                <span>Portfolio</span>
              </Link>
              <Link
                href="/discover"
                title="Concept Discovery"
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  pathname === "/discover"
                    ? "bg-blue-50 font-semibold text-blue-800 ring-1 ring-inset ring-blue-200"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>Discover</span>
              </Link>
              <Link
                href="/profile"
                title="Founder Profiles"
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  pathname === "/profile"
                    ? "bg-blue-50 font-semibold text-blue-800 ring-1 ring-inset ring-blue-200"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <UserCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Profile</span>
              </Link>
              <Link
                href="/manual"
                title="User Manual & Validation Theory"
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  pathname === "/manual"
                    ? "bg-blue-50 font-semibold text-blue-800 ring-1 ring-inset ring-blue-200"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span>Manual</span>
              </Link>
              <Link
                href="/settings"
                title="Settings"
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  pathname === "/settings"
                    ? "bg-blue-50 font-semibold text-blue-800 ring-1 ring-inset ring-blue-200"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Settings className="h-3.5 w-3.5 shrink-0" />
                <span>Settings</span>
              </Link>
            </nav>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          {offlineDemoMode && !isMobile && (
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
              title="Offline Demo Mode uses deterministic fixtures and $0 live API calls"
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>Offline Demo Mode</span>
            </Link>
          )}

          {offlineDemoMode && isMobile && (
            <Link
              href="/settings"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800"
              title="Offline Demo Mode"
              aria-label="Offline Demo Mode settings"
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden min-[390px]:inline">Offline</span>
            </Link>
          )}

          {!isMobile && viewMode === "desktop" && detectedMobile && (
            <button
              type="button"
              onClick={() => setViewMode("auto")}
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100"
              title="Return to mobile-optimized layout"
            >
              <Smartphone className="h-3.5 w-3.5" />
              Mobile View
            </button>
          )}

          <Link
            href="/concepts/new"
            className={`inline-flex items-center whitespace-nowrap rounded-md bg-blue-700 font-medium text-white shadow-xs transition hover:bg-blue-800 ${
              isMobile
                ? "min-h-[36px] gap-1 px-2.5 py-1 text-xs"
                : "gap-1.5 px-3 py-1.5 text-sm"
            }`}
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>New</span>
            {!isMobile && <span>Concept</span>}
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            title={
              theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"
            }
            className={`inline-flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 ${
              isMobile ? "h-9 w-9" : "h-8 w-8"
            }`}
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-600" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              {menuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {isMobile && menuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 shadow-lg">
          <nav className="space-y-1">
            <Link
              href="/"
              className={`flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                pathname === "/"
                  ? "bg-blue-50 text-blue-900"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <FolderKanban className="h-4 w-4 shrink-0" />
              Portfolio Dashboard
            </Link>
            <Link
              href="/discover"
              className={`flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                pathname === "/discover"
                  ? "bg-blue-50 text-blue-900"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              Concept Discovery
            </Link>
            <Link
              href="/profile"
              className={`flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                pathname === "/profile"
                  ? "bg-blue-50 text-blue-900"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <UserCircle2 className="h-4 w-4 shrink-0" />
              Founder Profiles
            </Link>
            <Link
              href="/compare"
              className={`flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                pathname === "/compare"
                  ? "bg-blue-50 text-blue-900"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Columns3 className="h-4 w-4 shrink-0" />
              Compare Concepts
            </Link>
            <Link
              href="/manual"
              className={`flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                pathname === "/manual"
                  ? "bg-blue-50 text-blue-900"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <BookOpen className="h-4 w-4 shrink-0" />
              User Manual
            </Link>
            <Link
              href="/settings"
              className={`flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                pathname === "/settings"
                  ? "bg-blue-50 text-blue-900"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" />
              Operator Settings
            </Link>
          </nav>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
              <Smartphone className="h-3.5 w-3.5 text-blue-700" />
              Mobile Optimized
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                {theme === "dark" ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-600" />
                    Light Mode
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5" />
                    Dark Mode
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode("desktop");
                  setMenuOpen(false);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <Monitor className="h-3.5 w-3.5" />
                Desktop View
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
