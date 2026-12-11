import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { DeviceProvider } from "@/components/DeviceProvider";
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
  themeColor: "#ffffff",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const hdrs = await headers();
  const initialIsMobile = isMobileUserAgent(
    hdrs.get("user-agent"),
    hdrs.get("sec-ch-ua-mobile")
  );

  return (
    <html lang="en" data-device={initialIsMobile ? "mobile" : "desktop"}>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <DeviceProvider initialIsMobile={initialIsMobile}>
          {children}
        </DeviceProvider>
      </body>
    </html>
  );
}
