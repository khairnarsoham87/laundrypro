import { expect, test } from "@playwright/test";
import { demo, logIn, open, phone, register } from "./help";

test("a visitor without a login sees only public pages", async ({ page }) => {
  for (const path of ["/app", "/app/orders/1", "/owner", "/owner/orders/1", "/owner/reports", "/rider", "/rider/tasks/1", "/me"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login/);
  }
  for (const path of ["/api/photos/1", "/api/invoice/1", "/api/report"]) expect((await page.request.get(path)).status(), path).toBe(404);
  expect((await page.request.get("/api/cron/daily")).status()).toBe(404);
  expect((await page.request.get("/api/cron/daily", { headers: { authorization: "Bearer wrong" } })).status()).toBe(404);
});

test("a customer cannot open the orders, bills, messages or panels of others", async ({ browser }) => {
  const page = await open(browser);
  await register(page, "Curious Tester");
  for (const id of [1, 40, 100]) {
    await page.goto(`/app/orders/${id}`);
    await expect(page.getByText("Final bill")).toHaveCount(0);
    expect((await page.request.get(`/api/invoice/${id}`)).status()).toBe(404);
    expect((await page.request.get(`/api/photos/${id}`)).status()).toBe(404);
  }
  await page.goto("/app/help/1");
  await expect(page.getByText("I will be home after 6")).toHaveCount(0);
  for (const path of ["/owner", "/owner/customers", "/owner/settings", "/rider", "/rider/tasks/1"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/app$/);
  }
  expect((await page.request.get("/api/report")).status()).toBe(404);
});

test("delivery staff see only their own trips, and no owner pages", async ({ browser }) => {
  const page = await open(browser);
  await demo(page, "Delivery Boy");
  let own = 0, other = 0;
  for (const id of [1, 2, 3, 4, 5, 6]) {
    await page.goto(`/rider/tasks/${id}`);
    if (await page.getByText("You earned").count()) own++; else other++;
    await expect(page.getByRole("link", { name: "Call" })).toHaveCount(0); // finished trips hide the phone number
  }
  expect(own + other).toBe(6);
  expect(other).toBeGreaterThan(0);
  for (const path of ["/owner", "/owner/payments", "/app"]) { await page.goto(path); await expect(page, path).toHaveURL(/\/rider$/); }
  expect((await page.request.get("/api/report")).status()).toBe(404);
});

test("wrong passwords are refused, and logging out ends the session", async ({ browser }) => {
  const page = await open(browser);
  const mobile = await register(page, "Login Tester", phone());
  await page.getByRole("button", { name: "Log out" }).first().click();
  await page.waitForURL(/\/(login)?$/);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Mobile number").fill(mobile);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByText("The mobile number or password is not correct.").first()).toBeVisible();
  await logIn(page, mobile, "for-tests-only-1");
  await expect(page).toHaveURL(/\/app$/);
});
