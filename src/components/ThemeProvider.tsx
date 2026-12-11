"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ThemeMode = "light" | "dark";

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = "cv_theme";
const COOKIE_KEY = "cv_theme";

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
});

function applyThemeToDom(mode: ThemeMode) {
  const isDark = mode === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.dataset.theme = mode;
}

function persistTheme(mode: ThemeMode) {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
    document.cookie = `${COOKIE_KEY}=${mode}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // ignore storage errors
  }
}

interface ThemeProviderProps {
  initialTheme?: ThemeMode | null;
  children: ReactNode;
}

export function ThemeProvider({ initialTheme, children }: ThemeProviderProps) {
  const [theme, setThemeState] = useState<ThemeMode>(initialTheme ?? "light");

  useEffect(() => {
    let resolved: ThemeMode | null = null;
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === "dark" || stored === "light") {
        resolved = stored;
      }
    } catch {
      // ignore
    }

    if (!resolved) {
      if (initialTheme === "dark" || initialTheme === "light") {
        resolved = initialTheme;
      } else {
        const prefersDark = window.matchMedia(
          "(prefers-color-scheme: dark)"
        ).matches;
        resolved = prefersDark ? "dark" : "light";
      }
    }

    setThemeState(resolved);
    applyThemeToDom(resolved);

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = (e: MediaQueryListEvent) => {
      try {
        const explicit = window.localStorage.getItem(STORAGE_KEY);
        if (explicit === "dark" || explicit === "light") return;
      } catch {
        // ignore
      }
      const next: ThemeMode = e.matches ? "dark" : "light";
      setThemeState(next);
      applyThemeToDom(next);
    };

    mq.addEventListener("change", onSystemChange);
    return () => mq.removeEventListener("change", onSystemChange);
  }, [initialTheme]);

  function setTheme(next: ThemeMode) {
    setThemeState(next);
    applyThemeToDom(next);
    persistTheme(next);
  }

  function toggleTheme() {
    setTheme(theme === "dark" ? "light" : "dark");
  }

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, toggleTheme }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
