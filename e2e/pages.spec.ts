import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { demo, DESKTOP, PHONE } from "./help";

const PAGES = {
  Guest: ["/", "/services", "/login", "/register", "/install", "/no-such-page"],
  Customer: ["/app", "/app/book", "/app/orders", "/app/offers", "/app/rewards", "/app/plans", "/app/addresses", "/app/help", "/me", "/me/notifications"],
  Owner: ["/owner", "/owner/orders", "/owner/orders?group=all&q=LP", "/owner/customers", "/owner/staff", "/owner/services", "/owner/payments", "/owner/expenses", "/owner/reports", "/owner/coupons", "/owner/plans", "/owner/reviews", "/owner/support", "/owner/activity", "/owner/settings"],
  "Delivery Boy": ["/rider", "/rider/history", "/rider/earnings", "/rider/help"],
} as const;
/** Also opens the first detail page that each list links to. */
const DETAIL: Record<string, RegExp> = { "/services": /^\/services\/\d+$/, "/app/orders": /^\/app\/orders\/\d+$/, "/owner/orders": /^\/owner\/orders\/\d+$/, "/owner/customers": /^\/owner\/customers\/\d+$/, "/owner/staff": /^\/owner\/staff\/\d+$/, "/owner/support": /^\/owner\/support\/\d+$/, "/rider": /^\/rider\/tasks\/\d+$/, "/rider/history": /^\/rider\/tasks\/\d+$/ };

async function check(page: Page, path: string, errors: string[]) {
  errors.length = 0;
  const res = await page.goto(path);
  expect(res!.status(), path).toBe(path === "/no-such-page" ? 404 : 200);
  await expect(page.getByRole("heading", { level: 1 }).first(), path).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} is wider than the screen`).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.failureSummary?.split("\n")[1] ?? ""}`).join(" | ")}`), path).toEqual([]);
  expect.soft(errors.filter((e) => !(path === "/no-such-page" && e.includes("404"))), path).toEqual([]);
}

for (const role of Object.keys(PAGES) as (keyof typeof PAGES)[])
  for (const [size, viewport, colorScheme] of [["phone", PHONE, "light"], ["phone", PHONE, "dark"], ["desktop", DESKTOP, "light"], ["desktop", DESKTOP, "dark"]] as const) {
    test(`${role} pages work and are accessible on ${size}, ${colorScheme}`, async ({ browser }) => {
      test.setTimeout(150_000);
      const page = await (await browser.newContext({ viewport, colorScheme, reducedMotion: "reduce" })).newPage();
      const errors: string[] = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      page.on("pageerror", (e) => errors.push(e.message));
      if (role !== "Guest") await demo(page, role);
      for (const path of PAGES[role]) {
        await check(page, path, errors);
        const want = DETAIL[path];
        if (!want) continue;
        const links = await page.locator("main a[href]").evaluateAll((a) => a.map((x) => x.getAttribute("href")!));
        const next = links.find((h) => want.test(h));
        if (next) await check(page, next, errors);
      }
    });
  }
