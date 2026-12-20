import type { Metadata, Viewport } from "next";
import { Anek_Latin } from "next/font/google";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import { loadSettings } from "@/lib/session";
import "./globals.css";

const anek = Anek_Latin({ variable: "--font-anek", subsets: ["latin", "latin-ext"], axes: ["wdth"], display: "swap" });

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await loadSettings();
  return {
    title: { default: s.businessName, template: `%s | ${s.businessName}` },
    description: s.tagline,
    applicationName: s.businessName,
    appleWebApp: { capable: true, title: s.businessName, statusBarStyle: "default" },
  };
}
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f3f6fc" }, { media: "(prefers-color-scheme: dark)", color: "#0a1230" }],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className={`${anek.variable} antialiased`} suppressHydrationWarning>
      <body className="min-h-dvh"><Providers>{children}</Providers></body>
    </html>
  );
}
