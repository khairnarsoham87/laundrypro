# LaundryPro Implementation Plan

> Executed inline with superpowers:executing-plans.

**Goal:** A three-panel laundry management system with a live site, a public repository and an Android app.

**Architecture:** Next.js App Router. Pages read through `src/server/*`; changes go through thin server actions into the
same modules, which hold all business rules and take the database as their first argument so tests can pass their own.
Postgres through Drizzle: PGlite (a local folder) when `DATABASE_URL` is empty, a real server otherwise.

**Tech stack:** Next.js, React, TypeScript, Tailwind CSS 4, Drizzle, PGlite/pg, Vitest, Playwright, PDFKit, ExcelJS,
Recharts, web-push, Trusted Web Activity for Android.

**Spec:** docs/superpowers/specs/2026-12-20-laundrypro-design.md

## Global constraints
- Paise, grams, whole pieces. `Asia/Kolkata` for every date rule.
- All tables live in the Postgres schema `laundry`, never `public`.
- Every action checks the role on the server and that the row belongs to the person.
- No secrets in Git. `.env*` ignored except `.env.example`.

## Review focus
1. Weight changes after the customer has paid: balance due or refund due is shown, never a silent mismatch.
2. Double tap or two people acting at once: one order, one payment, one status change.
3. Wrong OTP again and again: locked after five, the owner can issue a new one.
4. A customer opening another customer's order, photo or invoice by id: not found.
5. Server in UTC near midnight: "today", order numbers and slots follow India time.

## Tasks
- [ ] 1. **Base.** Scaffold, schema, migrations, `db/index.ts`, test database helper, auth (register, login, sessions, lockout, first-owner setup).
      Tests: `tests/auth.test.ts`.
- [ ] 2. **Money and rules.** `lib/pricing.ts priceOrder()`, `lib/status.ts`, `lib/assign.ts pickStaff()`, `lib/dates.ts`.
      Tests: `tests/pricing.test.ts`, `tests/rules.test.ts`.
- [ ] 3. **Order cycle.** `server/orders.ts`, `server/tasks.ts`, `server/payments.ts`, `server/loyalty.ts`, notifications, activity log.
      Tests: `tests/orders.test.ts` covers the nine-step workflow and review focus 1 to 5.
- [ ] 4. **Design system and public pages.** Tokens, tag, care symbols, controls, dialogs, toasts, home, services, login, register, setup, errors, skeletons.
- [ ] 5. **Customer panel.** Home, booking steps, orders, tracking, payment, invoice, review, reorder, offers, rewards, plans, addresses, help, profile, notifications.
- [ ] 6. **Owner panel.** Dashboard, orders, order detail, customers, staff, services, payments, expenses, coupons, plans, reviews, reports, support, activity, settings.
- [ ] 7. **Delivery panel.** Today, task detail, history, earnings, profile.
- [ ] 8. **Whole-system check.** Playwright through all three panels on phone and desktop sizes; accessibility and screenshots.
- [ ] 9. **Release.** Supabase, Vercel, GitHub, Android build, README.
