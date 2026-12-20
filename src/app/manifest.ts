import type { MetadataRoute } from "next";
import { loadSettings } from "@/lib/session";

export const dynamic = "force-dynamic";
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const s = await loadSettings();
  return {
    id: "/", name: s.businessName, short_name: s.businessName.slice(0, 12), description: s.tagline, start_url: "/open", scope: "/", display: "standalone", background_color: "#1a35a3", theme_color: "#1a35a3",
    icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
  };
}
