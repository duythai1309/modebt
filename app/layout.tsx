import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/AppShell";
import { SessionGate } from "@/components/SessionGate";
import "./globals.css";
export const metadata: Metadata = {
  title: "Sổ Nợ",
  description: "Sổ ghi nợ điện tử cho tiệm tạp hóa",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" data-scroll-behavior="smooth">
      <body>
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
