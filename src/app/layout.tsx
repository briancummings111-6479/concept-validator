import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { DeviceProvider } from "@/components/DeviceProvider";
import { ThemeProvider, type ThemeMode } from "@/components/ThemeProvider";
import { isMobileUserAgent } from "@/lib/device";
import "./globals.css";

export const metadata: Metadata = {
  title: "Concept Validator — 7-Pillar Business Underwriting",
  description:
    "Evidence-backed, founder-judgment-first business concept validation workbench.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1120" },
  ],
};

const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('cv_theme');var d=s==='dark'||(!s&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})();`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [hdrs, cookieStore] = await Promise.all([headers(), cookies()]);
  const initialIsMobile = isMobileUserAgent(
    hdrs.get("user-agent"),
    hdrs.get("sec-ch-ua-mobile")
  );
  const cookieTheme = cookieStore.get("cv_theme")?.value;
  const initialTheme: ThemeMode | null =
    cookieTheme === "dark" || cookieTheme === "light" ? cookieTheme : null;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={initialTheme === "dark" ? "dark" : undefined}
      data-device={initialIsMobile ? "mobile" : "desktop"}
      data-theme={initialTheme ?? "light"}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <ThemeProvider initialTheme={initialTheme}>
          <DeviceProvider initialIsMobile={initialIsMobile}>
            {children}
          </DeviceProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
