"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type LayoutViewMode = "auto" | "mobile" | "desktop";

interface DeviceContextValue {
  /** Resolved layout mode: true whenever mobile layout should render. */
  isMobile: boolean;
  /** True when opened on a phone/small viewport or coarse touch device. */
  detectedMobile: boolean;
  /** True when hardware pointer is touch/coarse. */
  isTouch: boolean;
  /** User preference: 'auto' follows device/viewport; 'mobile'/'desktop' overrides. */
  viewMode: LayoutViewMode;
  setViewMode: (mode: LayoutViewMode) => void;
}

const STORAGE_KEY = "cv_layout_view_mode";

const DeviceContext = createContext<DeviceContextValue>({
  isMobile: false,
  detectedMobile: false,
  isTouch: false,
  viewMode: "auto",
  setViewMode: () => {},
});

interface DeviceProviderProps {
  initialIsMobile: boolean;
  children: ReactNode;
}

export function DeviceProvider({
  initialIsMobile,
  children,
}: DeviceProviderProps) {
  const [viewportMobile, setViewportMobile] = useState<boolean>(initialIsMobile);
  const [isTouch, setIsTouch] = useState<boolean>(initialIsMobile);
  const [viewMode, setViewModeState] = useState<LayoutViewMode>("auto");

  useEffect(() => {
    const stored = window.sessionStorage.getItem(STORAGE_KEY);
    if (stored === "auto" || stored === "mobile" || stored === "desktop") {
      setViewModeState(stored);
    }

    const widthMq = window.matchMedia("(max-width: 767px)");
    const touchMq = window.matchMedia("(pointer: coarse)");

    const update = () => {
      setViewportMobile(widthMq.matches);
      setIsTouch(
        touchMq.matches ||
          (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0)
      );
    };

    update();
    widthMq.addEventListener("change", update);
    touchMq.addEventListener("change", update);
    return () => {
      widthMq.removeEventListener("change", update);
      touchMq.removeEventListener("change", update);
    };
  }, []);

  function setViewMode(mode: LayoutViewMode) {
    setViewModeState(mode);
    try {
      window.sessionStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore storage failure
    }
  }

  const detectedMobile = initialIsMobile || viewportMobile;
  const isMobile =
    viewMode === "mobile"
      ? true
      : viewMode === "desktop"
        ? false
        : detectedMobile;

  useEffect(() => {
    document.documentElement.dataset.device = isMobile ? "mobile" : "desktop";
  }, [isMobile]);

  const value = useMemo<DeviceContextValue>(
    () => ({
      isMobile,
      detectedMobile,
      isTouch,
      viewMode,
      setViewMode,
    }),
    [isMobile, detectedMobile, isTouch, viewMode]
  );

  return (
    <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>
  );
}

export function useDevice(): DeviceContextValue {
  return useContext(DeviceContext);
}
