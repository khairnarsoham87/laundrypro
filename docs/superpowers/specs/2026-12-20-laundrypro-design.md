# LaundryPro: design

Approved by the owner of this project on 20 December 2026.

## Why
A laundry business runs on calls, paper tags and memory. LaundryPro gives the owner, the customers and the
delivery staff one system, good enough to show a paying client, and free for others to download and run.

## Goals
- One website with three panels: Owner, Customer, Delivery Boy. The login decides the panel.
- The full order cycle works on a real database: place, assign pickup, accept, pick up with photo and weight,
  process, ready, assign delivery, deliver with OTP, collect payment, complete.
- A live link for the client, a public GitHub repository, and an Android app (APK).
- Runs on a Windows PC after `npm install` and `npm run dev`, with no database to install.
- Light and dark mode. Phone, tablet and desktop.

## Not in scope
- SMS or WhatsApp messages (paid service). The OTP shows in the customer's app.
- App Store or Play Store listing. iPhone users add the site to the home screen.
- Several branches of one business.

## Must not happen
- A button that does nothing, or a number on a dashboard that is not from the database.
- Passwords, keys or customer data in the public repository.
- One customer seeing another customer's order, photo or invoice.

## Approaches considered
1. **Next.js on Vercel with Supabase Postgres, Android app opens the same site (picked).** One codebase, free to
   start, no sleeping site. Vercel's free plan is for non-commercial use, so the client needs a paid plan to trade.
2. Python on Render, like the earlier vehicle project. Render allows one free database per account and it is in
   use; the free site also sleeps.
3. Separate native app plus API. Two codebases for the same screens, and slower to change.

## Rules
- Money is stored in paise, weight in grams, quantity of pieces as whole numbers. Never floating point.
- Prices at booking are an estimate for per-kg services. The actual weight entered at pickup sets the final bill.
- Bill: items + express charge + delivery fee - member discount - coupon - points = taxable; plus GST = total.
- Payment state comes from verified payments against the total. A change in weight can leave a balance or a refund.
- Delivery needs the 4-digit OTP. Five wrong tries lock it until the owner gives a new one.
- An order is `completed` only when it is delivered and fully paid.
- Dates and "today" are India time, whatever the server's clock zone is.
- Payment: cash, UPI QR with owner verification, Razorpay when its keys are set.
- Demo mode (an environment setting) adds one-tap sample logins and a notice not to enter real details.

## Look
- Subject: "neel", the ultramarine bluing used in India to brighten white clothes. Cool linen white, neel blue,
  deep dye ink, a marigold stitch used sparingly.
- Type: Anek Latin (Ek Type, Mumbai), wide for headlines and narrow for tags.
- Signature: the stitched laundry tag, with garment care symbols as the icons for each stage of an order.
- Glass only on floating bars and dialogs. One opening moment on the home page: neel spreading in water.
