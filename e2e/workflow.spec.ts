import { expect, test } from "@playwright/test";
import { assign, book, demo, dialog, newRider, open, PHONE, PHOTO, register } from "./help";

for (const pay of ["Cash", "UPI"] as const) {
  test(`an order goes from booking to paid through all three panels, with ${pay}`, async ({ browser }) => {
    test.setTimeout(150_000);
    const [customer, owner, rider] = await Promise.all([open(browser, PHONE), open(browser), open(browser, PHONE)]);
    const name = `Ravi ${pay} Tester`;
    await Promise.all([register(customer, `Mina ${pay} Tester`), demo(owner, "Owner")]);
    await newRider(owner, rider, name);

    // 1 and 2. The customer books, and the owner sees the order.
    const order = await book(customer, pay);
    await expect(customer.getByText("Order placed").first()).toBeVisible();
    await owner.goto(`/owner/orders?q=${order.number}`);
    await expect(owner.getByRole("link", { name: order.number }).filter({ visible: true })).toBeVisible();

    // 3. The owner gives the pickup to the new person.
    await assign(owner, order.id, "pickup", name);

    // 4. Accept, travel, weigh, photograph, confirm.
    await rider.goto("/rider");
    await rider.getByRole("button", { name: "Accept" }).click();
    await rider.getByRole("button", { name: "Start trip" }).click();
    await rider.waitForURL(/\/rider\/tasks\/\d+/);
    await rider.getByRole("button", { name: "Confirm pickup" }).click();
    await expect(rider.getByRole("alert").first()).toBeVisible();
    await rider.getByLabel("Wash and fold").fill("3.5");
    await rider.getByLabel("Shirt or T-shirt, steam iron").fill("5");
    await rider.locator('input[type="file"]').setInputFiles(PHOTO);
    await expect(rider.getByAltText("Photo 1")).toBeVisible();
    await rider.getByRole("button", { name: "Confirm pickup" }).click();
    await rider.waitForURL("**/rider");

    // The final bill follows the real weight: 3.5 kg at 80, 5 at 15, 40 delivery, 5% GST = 414.75, rounded.
    await customer.reload();
    await expect(customer.getByText("Final bill", { exact: true })).toBeVisible();
    await expect(customer.getByText("₹415", { exact: true }).first()).toBeVisible();
    await expect(customer.getByAltText(/Clothes at pickup/)).toBeVisible();

    if (pay === "UPI") {
      await customer.getByLabel("UPI reference number").fill("412345678901");
      await customer.getByRole("button", { name: "I have paid" }).click();
      await expect(customer.getByLabel("UPI reference number")).toBeHidden();
    }

    // 5. Laundry. 6. Ready, and delivery is assigned.
    await owner.goto(`/owner/orders/${order.id}`);
    if (pay === "UPI") {
      await owner.getByRole("button", { name: "Confirm", exact: true }).click();
      await dialog(owner).getByRole("button", { name: "Yes, it is there" }).click();
      await expect(owner.getByText("To check")).toBeHidden();
    }
    await owner.getByRole("button", { name: "Start laundry" }).click();
    await owner.getByRole("button", { name: "Mark ready" }).click();
    await expect(owner.getByRole("button", { name: "Assign delivery" })).toBeVisible();
    await assign(owner, order.id, "delivery", name);

    // 7. Delivery. 8. The code is checked.
    await customer.reload();
    const code = (await customer.getByLabel(/^Your code is/).innerText()).replace(/\D/g, "");
    expect(code).toHaveLength(4);
    await rider.goto("/rider");
    await rider.getByRole("button", { name: "Accept" }).click();
    await rider.getByRole("button", { name: "Start trip" }).click();
    await rider.waitForURL(/\/rider\/tasks\/\d+/);
    await expect(customer.getByText(/On the way/).first()).toBeVisible();
    const otp = rider.getByLabel("Delivery code from the customer");
    await otp.fill(code === "1111" ? "2222" : "1111");
    if (pay === "Cash") await rider.getByLabel("Cash you took").fill("415");
    else await expect(rider.getByText("Already paid. Do not take cash.")).toBeVisible();
    await rider.getByRole("button", { name: "Confirm delivery" }).click();
    await expect(rider.getByText("That code is not correct. 4 tries left.").first()).toBeVisible();
    await otp.fill(code);
    await rider.getByRole("button", { name: "Confirm delivery" }).click();
    await rider.waitForURL("**/rider");

    // 9. Paid and completed, for everyone.
    await owner.reload();
    await expect(owner.getByText(/^Completed /).first()).toBeVisible();
    await expect(owner.getByText("Paid", { exact: true }).first()).toBeVisible();
    await customer.reload();
    await customer.getByRole("group", { name: /How clean/ }).getByRole("button", { name: "5 stars" }).click();
    await customer.getByLabel(/Tell us more/).fill("Very clean clothes.");
    await customer.getByRole("button", { name: "Send review" }).click();
    await expect(customer.getByRole("button", { name: "Send review" })).toBeHidden();
    const bill = await customer.request.get(`/api/invoice/${order.id}`);
    expect(bill.headers()["content-type"]).toBe("application/pdf");
    expect((await bill.body()).subarray(0, 5).toString()).toBe("%PDF-");
    await rider.goto("/rider/earnings");
    await expect(rider.getByText("₹70").first()).toBeVisible();
    await expect(rider.getByText(pay === "Cash" ? "₹415" : "You have no cash to give.").first()).toBeVisible();

    // The customer can order the same clothes again.
    await customer.getByRole("link", { name: /Order again/ }).click();
    await expect(customer.getByRole("group", { name: "Wash and fold" }).getByRole("status")).not.toHaveText("0");
  });
}

test("a rejected pickup comes back to the owner, and a cancelled order closes", async ({ browser }) => {
  const [customer, owner, rider] = await Promise.all([open(browser, PHONE), open(browser), open(browser, PHONE)]);
  await Promise.all([register(customer, "Leela Tester"), demo(owner, "Owner")]);
  await newRider(owner, rider, "Om Rejects");
  const order = await book(customer, "Cash");
  await assign(owner, order.id, "pickup", "Om Rejects");
  await rider.goto("/rider");
  await rider.getByRole("button", { name: "Reject" }).click();
  await dialog(rider).getByText("Too far away").click();
  await dialog(rider).getByRole("button", { name: "Reject" }).click();
  await expect(rider.getByText("New for you")).toBeHidden();
  await owner.reload();
  await expect(owner.getByRole("button", { name: "Assign pickup" })).toBeVisible();
  await expect(owner.getByText("Om Rejects could not take the pickup: Too far away")).toBeVisible();
  await customer.reload();
  await customer.getByRole("button", { name: "Cancel order" }).click();
  if (await dialog(customer).getByRole("textbox").count()) await dialog(customer).getByRole("textbox").fill("Going out of town");
  await dialog(customer).getByRole("button", { name: /cancel/i }).last().click();
  await expect(customer.getByText(/This order was cancelled/)).toBeVisible();
});
