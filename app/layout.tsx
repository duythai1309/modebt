import { Suspense } from "react";
import localFont from "next/font/local";
import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/AppShell";
import { SessionGate } from "@/components/SessionGate";
import "./globals.css";
const momoTrustSans = localFont({
  src: [
    { path: "../public/fonts/momo-trust-sans-400.ttf", weight: "400" },
    { path: "../public/fonts/momo-trust-sans-500.ttf", weight: "500" },
    { path: "../public/fonts/momo-trust-sans-600.ttf", weight: "600" },
    { path: "../public/fonts/momo-trust-sans-700.ttf", weight: "700" },
    { path: "../public/fonts/momo-trust-sans-800.ttf", weight: "800" },
  ],
  display: "swap",
  variable: "--font-momo",
});
export const metadata: Metadata = {
  title: "Modebt",
  description: "Sổ phải thu và phải trả cho cửa hàng, doanh nghiệp",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" data-scroll-behavior="smooth">
      <body className={momoTrustSans.variable}>
        <Suspense
          fallback={
            <main>
              <p className="skeleton">Đang mở sổ…</p>
            </main>
          }
        >
          <SessionGate>
            <AppShell>{children}</AppShell>
          </SessionGate>
        </Suspense>
      </body>
    </html>
  );
}
