import { beforeAll, describe, expect, it } from "vitest";
import { changePassword, closeSession, createFirstOwner, login, openSession, readSession, register, resetPassword } from "@/server/accounts";
import { setUserActive } from "@/server/tasks";
import { as, world, type World } from "./world";

let w: World;
beforeAll(async () => { w = await world(); });

describe("accounts", () => {
  it("logs in with any way of writing the number", async () => {
    expect((await login(w.db, { phone: "+91 90000 00002", password: "test-pass-2" })).name).toBe("Asha Patil");
  });
  it("gives the same answer for a wrong password and an unknown number", async () => {
    const a = await login(w.db, { phone: "9000000003", password: "nope-nope" }).catch((e) => e.message);
    const b = await login(w.db, { phone: "9111111111", password: "nope-nope" }).catch((e) => e.message);
    expect(a).toBe(b);
  });
  it("locks after six wrong tries, even for the right password", async () => {
    const u = await register(w.db, { name: "Lock Test", phone: "9000000010", password: "test-pass-9" });
    for (let i = 0; i < 6; i++) await login(w.db, { phone: u.phone, password: "wrong-one" }).catch(() => {});
    await expect(login(w.db, { phone: u.phone, password: "test-pass-9" })).rejects.toThrow("Too many tries");
    await resetPassword(w.owner, u.id);
  });
  it("does not allow a second owner or a repeated number", async () => {
    await expect(createFirstOwner(w.db, { name: "Someone", phone: "9000000020", password: "test-pass-8" })).rejects.toThrow("already set up");
    await expect(register(w.db, { name: "Copy", phone: "9000000002", password: "test-pass-8" })).rejects.toThrow("already has an account");
  });
  it("ends sessions on logout, switch-off and password change", async () => {
    const s1 = await openSession(w.db, w.ravi.actor.id);
    const s2 = await openSession(w.db, w.ravi.actor.id);
    await changePassword(w.ravi, { current: "test-pass-3", next: "new-pass-333" }, s2.token);
    expect(await readSession(w.db, s1.token)).toBeNull();
    expect((await readSession(w.db, s2.token))?.id).toBe(w.ravi.actor.id);
    await setUserActive(w.owner, w.ravi.actor.id, false);
    expect(await readSession(w.db, s2.token)).toBeNull();
    await setUserActive(w.owner, w.ravi.actor.id, true);
    await closeSession(w.db, s2.token);
    expect(await readSession(w.db, s2.token)).toBeNull();
  });
  it("gives new staff a one-time password they must change", async () => {
    const u = await login(w.db, { phone: "9000000004", password: w.staffPassword });
    expect(u.mustChangePassword).toBe(true);
    await expect(resetPassword(as(w.db, u), w.asha.actor.id)).rejects.toThrow("does not allow");
  });
});
