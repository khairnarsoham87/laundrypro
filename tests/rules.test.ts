import { describe, expect, it } from "vitest";
import { pickStaff } from "@/lib/assign";
import { deliveryDays, earliestDelivery, openSlots, pickupDays } from "@/lib/booking";
import { addDays, dayStart, isDay, slotLabel, slotOpen, today } from "@/lib/dates";
import { payState } from "@/lib/status";

const s = { slots: ["08-11", "17-20"], closedDays: [0] };

describe("India time on a server in UTC", () => {
  it("is already the next day after 18:30 UTC", () => {
    expect(today(new Date("2026-12-20T18:29:00Z"))).toBe("2026-12-20");
    expect(today(new Date("2026-12-20T18:31:00Z"))).toBe("2026-12-21");
    expect(dayStart("2026-12-21").toISOString()).toBe("2026-12-20T18:30:00.000Z");
  });
  it("closes a slot when it begins", () => {
    expect(slotOpen("2026-12-21", "08-11", new Date("2026-12-21T02:29:00Z"))).toBe(true);
    expect(slotOpen("2026-12-21", "08-11", new Date("2026-12-21T02:31:00Z"))).toBe(false);
    expect(slotOpen("2026-12-20", "17-20", new Date("2026-12-21T02:31:00Z"))).toBe(false);
  });
  it("handles months, leap days and bad dates", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(isDay("2026-02-30")).toBe(false);
    expect(slotLabel("11-14")).toBe("11 am to 2 pm");
  });
});
describe("booking days", () => {
  const sat = new Date("2026-12-19T12:00:00Z"); // Saturday 17:30 in India
  it("skips the closed day and passed slots", () => {
    expect(openSlots(s, "2026-12-20", sat)).toEqual([]);
    expect(pickupDays(s, 2, sat)).toEqual(["2026-12-21", "2026-12-22"]);
  });
  it("uses the slowest service, halves for express, and never lands on a closed day", () => {
    expect(earliestDelivery("2026-12-21", [24, 72], false, s)).toBe("2026-12-24");
    expect(earliestDelivery("2026-12-21", [24, 72], true, s)).toBe("2026-12-23");
    expect(earliestDelivery("2026-12-19", [24], false, s)).toBe("2026-12-21");
    expect(deliveryDays("2026-12-26", s, 2)).toEqual(["2026-12-26", "2026-12-28"]);
  });
});
describe("assignment", () => {
  const base = { openTasks: 0, samePincode: 0, areaMatch: false, doneToday: 0 };
  it("prefers a light load, then the same area, then fewer trips today", () => {
    expect(pickStaff([{ ...base, id: 1, openTasks: 2 }, { ...base, id: 2 }])).toBe(2);
    expect(pickStaff([{ ...base, id: 1 }, { ...base, id: 2, areaMatch: true }])).toBe(2);
    expect(pickStaff([{ ...base, id: 1, doneToday: 3 }, { ...base, id: 2, doneToday: 1 }])).toBe(2);
    expect(pickStaff([])).toBeNull();
  });
});
describe("payment state", () => {
  it("shows a balance or a refund, never a silent difference", () => {
    expect(payState({ total: 300, paid: 200, status: "picked_up" })).toMatchObject({ due: 100, refund: 0, label: "Part paid" });
    expect(payState({ total: 300, paid: 500, status: "picked_up" })).toMatchObject({ due: 0, refund: 200, label: "Refund due" });
    expect(payState({ total: 300, paid: 300, status: "cancelled" })).toMatchObject({ due: 0, refund: 300 });
  });
});
