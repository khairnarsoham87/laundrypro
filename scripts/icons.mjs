// Draws the app icons with the Chrome on this computer. Run again only when the mark changes.
import { chromium } from "@playwright/test";

const tub = '<path d="M3 8l2 11h14l2-11"/><path d="M3 8c2 0 2 1.6 4 1.6S9 8 11 8s2 1.6 4 1.6S17 8 19 8h2"/>';
const mark = (size, box, color = "#fff") => `<svg width="${box}" height="${box}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="position:absolute;left:${(size - box) / 2}px;top:${(size - box) / 2}px">${tub}</svg>`;
const water = "radial-gradient(120% 90% at 85% 0%,#4f74ff 0%,transparent 60%),radial-gradient(90% 80% at 0% 100%,#0c1a5c 0%,transparent 65%),#1a35a3";
const tile = (s, r, inner) => `<div style="position:relative;width:${s}px;height:${s}px;border-radius:${r};background:${water};overflow:hidden"><div style="position:absolute;inset:${s * 0.075}px;border:${s * 0.018}px dashed #e39a26;border-radius:${inner}"></div>${mark(s, s * 0.52)}</div>`;

const browser = await chromium.launch({ channel: "chrome" });
const shot = async (file, size, html) => {
  const p = await browser.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<body style="margin:0;background:transparent">${html}</body>`);
  await p.screenshot({ path: file, omitBackground: true });
  await p.close();
};
await Promise.all([
  shot("public/icons/icon-192.png", 192, tile(192, "22%", "16%")),
  shot("public/icons/icon-512.png", 512, tile(512, "22%", "16%")),
  shot("public/icons/maskable-512.png", 512, `<div style="position:relative;width:512px;height:512px;background:${water}">${mark(512, 230)}</div>`),
  shot("src/app/apple-icon.png", 180, `<div style="position:relative;width:180px;height:180px;background:${water}">${mark(180, 104)}</div>`),
  shot("src/app/icon.png", 64, `<div style="position:relative;width:64px;height:64px;border-radius:14px;background:${water}">${mark(64, 46)}</div>`),
  shot("public/icons/badge.png", 96, `<div style="position:relative;width:96px;height:96px">${mark(96, 88)}</div>`),
  // Android app. The launcher cuts the foreground to its own shape, so the mark stays inside the middle.
  shot("android/app/src/main/res/drawable-xxxhdpi/ic_foreground.png", 432, `<div style="position:relative;width:432px;height:432px">${mark(432, 200)}</div>`),
  shot("android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png", 192, tile(192, "22%", "16%")),
  shot("android/app/src/main/res/drawable-xxxhdpi/splash.png", 640, `<div style="position:relative;width:640px;height:640px">${mark(640, 300)}</div>`),
  shot("android/app/src/main/res/drawable-xxxhdpi/badge.png", 96, `<div style="position:relative;width:96px;height:96px">${mark(96, 88)}</div>`),
]);
await browser.close();
