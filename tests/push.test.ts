import { createECDH, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { generateRequestDetails, generateVAPIDKeys } from "web-push";
import { expect, test, vi } from "vitest";
import { openLocal } from "@/db";
import { pushSubscriptions, users } from "@/db/schema";
import { sendPush } from "@/server/push";

test("a message is encrypted for the phone, and a fault is written to the log", async () => {
  const keys = generateVAPIDKeys();
  vi.stubEnv("VAPID_PUBLIC_KEY", keys.publicKey);
  vi.stubEnv("VAPID_PRIVATE_KEY", keys.privateKey);
  vi.stubEnv("VAPID_SUBJECT", "https://example.com");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const server = createServer((_, res) => res.end()).listen(0);
  await new Promise((f) => server.once("listening", f));
  const ecdh = createECDH("prime256v1");
  const sub = { endpoint: `https://localhost:${(server.address() as AddressInfo).port}/push`, p256dh: ecdh.generateKeys("base64url"), auth: randomBytes(16).toString("base64url") };
  // The library itself is loaded and can encrypt a message for this phone.
  expect(generateRequestDetails({ endpoint: sub.endpoint, keys: sub }, "hello", { vapidDetails: { subject: "https://example.com", ...keys } }).body!.length).toBeGreaterThan(0);

  const db = await openLocal();
  const [u] = await db.insert(users).values({ name: "A", phone: "9000000001", passwordHash: "x", role: "customer", referralCode: "AAAAAA" }).returning();
  await db.insert(pushSubscriptions).values({ userId: u.id, ...sub });
  await sendPush(db, [{ userId: u.id, title: "Hello", body: "", url: "/" }]);
  // A plain http server cannot answer https, so this must be reported as a connection fault and never as a fault in our own code.
  expect(log).toHaveBeenCalledTimes(1);
  expect(String(log.mock.calls[0])).not.toMatch(/undefined|is not a function/);
  server.close();
});
