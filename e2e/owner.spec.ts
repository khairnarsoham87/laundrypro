import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import ExcelJS from "exceljs";
import { demo, dialog, open, PHONE, register } from "./help";

test("the owner manages services, coupons, expenses and plans", async ({ browser }) => {
  const page = await open(browser);
  await demo(page, "Owner");
  await page.goto("/owner/services");
  await page.getByRole("button", { name: "Add a service" }).click();
  await dialog(page).getByLabel("Service name").fill("Kurta, test wash");
  await dialog(page).getByLabel("Price", { exact: true }).fill("45.50");
  await dialog(page).getByRole("button", { name: "Add service" }).click();
  await expect(page.getByText("₹45.50 per piece")).toBeVisible();
  const guest = await open(browser, PHONE);
  await guest.goto("/services");
  await expect(guest.getByText("Kurta, test wash").first()).toBeVisible();
  await page.getByRole("switch", { name: "Offer Kurta, test wash" }).click();
  await expect(page.getByRole("switch", { name: "Offer Kurta, test wash" })).not.toBeChecked();
  await guest.reload();
  await expect(guest.getByText("Kurta, test wash")).toHaveCount(0);

  await page.goto("/owner/coupons");
  await page.getByRole("button", { name: "Add a coupon" }).click();
  await dialog(page).getByLabel("Code").fill("test25");
  await dialog(page).getByLabel("What the customer sees").fill("25% off for testers");
  await dialog(page).getByLabel("Percent off").fill("25");
  await dialog(page).getByRole("button", { name: "Add coupon" }).click();
  await expect(page.getByText("TEST25")).toBeVisible();

  await page.goto("/owner/expenses");
  await page.getByRole("button", { name: "Add an expense" }).click();
  await dialog(page).getByLabel("Type").fill("Test hangers");
  await dialog(page).getByLabel("Amount").fill("321");
  await dialog(page).getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByText("Test hangers").first()).toBeVisible();
  const row = page.getByRole("listitem").filter({ hasText: "Test hangers" }).first();
  await row.getByRole("button", { name: "Delete" }).click();
  await dialog(page).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Test hangers")).toHaveCount(0);

  await page.goto("/owner/plans");
  await page.getByRole("button", { name: "Add a plan" }).click();
  await dialog(page).getByLabel("Plan name").fill("Test plan");
  await dialog(page).getByLabel("Price").fill("99");
  await dialog(page).getByRole("button", { name: "Add plan" }).click();
  await expect(page.getByRole("heading", { name: "Test plan" })).toBeVisible();
  await page.goto("/owner/activity");
  await expect(page.getByText(/Test plan/).first()).toBeVisible();
});

test("settings are saved and checked", async ({ browser }) => {
  const page = await open(browser);
  await demo(page, "Owner");
  await page.goto("/owner/settings");
  await page.getByLabel("One line about you").fill("Clean clothes, tested");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(page.getByText("Settings saved")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("One line about you")).toHaveValue("Clean clothes, tested");
  await page.getByLabel("GST percent").fill("99");
  await page.getByRole("button", { name: "Save", exact: true }).nth(1).click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("GST percent")).toHaveValue("5");
});

test("the report opens in Excel and matches the screen", async ({ browser }) => {
  const page = await open(browser);
  await demo(page, "Owner");
  await page.goto("/owner/reports?from=2020-01-01&to=2020-01-31");
  await expect(page.getByText("No orders in this period.")).toBeVisible();
  await page.goto("/owner/reports");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download Excel" }).click()]);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load((await readFile(await file.path())) as never);
  expect(book.worksheets.map((s) => s.name)).toEqual(["Summary", "Orders", "Payments", "Expenses", "Services", "Staff"]);
  const total = book.getWorksheet("Payments")!.getColumn(7).values.slice(2).reduce<number>((a, v) => a + Number(v), 0);
  expect(Math.round(total * 100)).toBe(Math.round(Number(book.getWorksheet("Summary")!.getCell("B4").value) * 100));
});

test("the owner answers a message and blocks a customer", async ({ browser }) => {
  const [customer, owner] = await Promise.all([open(browser, PHONE), open(browser)]);
  const [mobile] = await Promise.all([register(customer, "Asking Tester"), demo(owner, "Owner")]);
  await customer.goto("/app/help");
  await customer.getByLabel("What is it about?").fill("Do you clean curtains?");
  await customer.getByLabel("Message", { exact: true }).fill("I have six long curtains.");
  await customer.getByRole("button", { name: "Send message" }).click();
  await expect(customer.getByText("Waiting for a reply")).toBeVisible();
  await owner.goto("/owner/support");
  await owner.getByRole("link", { name: /Do you clean curtains/ }).click();
  await owner.getByLabel("Your reply").fill("Yes, we do.");
  await owner.getByRole("button", { name: "Send reply" }).click();
  await expect(owner.getByText("Yes, we do.").first()).toBeVisible();
  await customer.getByRole("link", { name: /Do you clean curtains/ }).click();
  await expect(customer.getByText("Yes, we do.")).toBeVisible();

  await owner.goto(`/owner/customers?q=${mobile}`);
  await owner.getByRole("link", { name: "Asking Tester" }).click();
  await owner.getByRole("button", { name: "Block customer" }).click();
  await dialog(owner).getByRole("button", { name: "Block" }).click();
  await expect(owner.getByText("Blocked").first()).toBeVisible();
  await customer.goto("/app");
  await expect(customer).toHaveURL(/\/login/);
});
