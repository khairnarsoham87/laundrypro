import { existsSync } from "node:fs";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Decided when the site is built, because a hosted page cannot look inside the public folder.
  env: { HAS_APK: existsSync("public/download/laundrypro.apk") ? "1" : "" },
  // These load files from their own folders at run time, so they must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pg", "pdfkit", "exceljs", "web-push"],
  outputFileTracingIncludes: {
    "/**": ["./drizzle/**/*", "./node_modules/@expo-google-fonts/anek-latin/{400Regular,600SemiBold}/*.ttf"],
  },
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
