import { expect, type Browser, type Page } from "@playwright/test";

export const PHONE = { width: 390, height: 844 }, DESKTOP = { width: 1366, height: 850 };
export const PASSWORD = "for-tests-only-1";
/** A small real PNG, for the photo buttons. */
export const PHOTO = { name: "clothes.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC", "base64") };
let last = 0;
/** A phone number that no other test in this run uses. */
export const phone = () => `9${String(process.pid).slice(-4).padStart(4, "0")}${String(Date.now() % 1000).padStart(3, "0")}${String(++last).padStart(2, "0")}`;

export async function open(browser: Browser, size = DESKTOP) {
  const page = await (await browser.newContext({ viewport: size, acceptDownloads: true })).newPage();
  page.on("pageerror", (e) => { throw new Error(`Page error on ${page.url()}: ${e.message}`); });
  return page;
}
export async function demo(page: Page, role: "Customer" | "Owner" | "Delivery Boy") {
  await page.goto("/login");
  await page.getByRole("button", { name: role, exact: true }).click();
  await page.waitForURL({ Customer: "**/app", Owner: "**/owner", "Delivery Boy": "**/rider" }[role]);
}
export async function logIn(page: Page, mobile: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Mobile number").fill(mobile);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}
export async function register(page: Page, name: string, mobile = phone()) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Mobile number").fill(mobile);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/app");
  return mobile;
}
export const dialog = (page: Page) => page.getByRole("dialog");

/** Owner adds a delivery person, who logs in with the one-time password and chooses their own. */
export async function newRider(owner: Page, rider: Page, name: string) {
  const mobile = phone();
  await owner.goto("/owner/staff");
  await owner.getByRole("button", { name: "Add a person" }).click();
  await dialog(owner).getByLabel("Full name").fill(name);
  await dialog(owner).getByLabel("Mobile number").fill(mobile);
  await dialog(owner).getByLabel("Pay for each trip").fill("35");
  await dialog(owner).getByRole("button", { name: "Add person" }).click();
  const once = (await dialog(owner).locator("p.select-all").innerText()).trim();
  await owner.keyboard.press("Escape");
  await logIn(rider, mobile, once);
  await expect(rider).toHaveURL(/password/);
  await rider.getByLabel("Current password").fill(once);
  await rider.getByLabel("New password").fill(PASSWORD);
  await rider.getByRole("button", { name: /password/i }).click();
  await rider.waitForURL("**/rider");
  return mobile;
}
export async function book(page: Page, pay: "Cash" | "UPI") {
  await page.goto("/app/book");
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "More Wash and fold" }).click();
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "More Shirt or T-shirt, steam iron" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Pincode").fill("411045");
  await page.getByLabel("Flat, building and street").fill("Flat 7, Test Residency");
  await page.getByLabel("City").fill("Pune");
  await page.getByRole("button", { name: "Save address" }).click();
  await page.getByRole("radio", { name: /Test Residency/ }).waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radiogroup", { name: "Payment" }).getByRole("radio", { name: pay }).click();
  await page.getByRole("button", { name: "Place order" }).click();
  await page.waitForURL(/\/app\/orders\/\d+/);
  return { id: Number(page.url().match(/orders\/(\d+)/)![1]), number: (await page.getByRole("heading", { level: 1 }).innerText()).trim() };
}
export async function assign(owner: Page, orderId: number, kind: "pickup" | "delivery", rider: string) {
  await owner.goto(`/owner/orders/${orderId}`);
  await owner.getByRole("button", { name: `Assign ${kind}` }).click();
  await dialog(owner).getByRole("radio", { name: new RegExp(rider) }).click();
  await dialog(owner).getByRole("button", { name: "Assign", exact: true }).click();
  await expect(owner.getByText(`${rider} has the ${kind}.`)).toBeVisible();
}
