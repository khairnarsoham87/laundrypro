# LaundryPro

A complete laundry management system with three panels: **Owner**, **Customer** and **Delivery Boy**.
One website, one Android app, one database.

**Live demo:** https://laundrypro-beta.vercel.app (tap Customer, Owner or Delivery Boy, no password needed)
**Android app:** https://laundrypro-beta.vercel.app/install

The demo uses sample data and starts again every night. Do not enter real details there.

## What it does

An order goes through these steps, each on a real database:

1. The customer books a pickup and sees the price.
2. The owner receives the order.
3. The owner chooses a delivery person, or lets the system choose one.
4. The delivery person accepts, weighs the clothes, takes photos and confirms the pickup. The weight sets the final bill.
5. The owner starts the laundry.
6. The owner marks it ready and assigns the delivery.
7. The delivery person brings the clothes. The customer sees how far away they are.
8. The customer gives a 4-digit code, and the delivery is confirmed.
9. Cash is recorded, or a UPI payment is checked. The order is completed.

| Owner | Customer | Delivery Boy |
|---|---|---|
| Dashboard with charts | Price calculator and booking | Today's trips |
| Orders with search, filters and sorting | Several addresses | Accept or reject |
| Manual and automatic assignment | Order tracking and photos | Maps, call and WhatsApp |
| Customers, staff and performance | UPI code or cash, card with Razorpay | Weight, photos and delivery code |
| Services, prices, coupons, plans | Coupons, points and invitations | Cash collected |
| Payments, refunds, expenses | Membership plans | Earnings and rating |
| Reports, Excel and PDF | PDF invoice, order again | On duty or off duty |
| Reviews, support, activity log | Reviews and help | History and help |

Light and dark mode, phone to desktop, notifications, and an installable app.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer. You do not need to install a database.

```bash
git clone https://github.com/khairnarsoham87/laundrypro.git
cd laundrypro
npm install
npm run dev
```

Open http://localhost:3000/setup and create the owner account. Then add your services, prices and UPI ID.
Your data stays in the `.data` folder.

**To look around with sample data first**, make a file called `.env.local` with the line `DEMO_MODE=1`, run
`npm run db:demo`, and then `npm run dev`. The login page now has three buttons that need no password.
Before you use it for a real business, delete `.env.local` and the `.data` folder, and start again at `/setup`.

## Put it online

Any host that runs Next.js and any Postgres database will do. With [Vercel](https://vercel.com) and
[Supabase](https://supabase.com):

1. Make a Supabase project. Copy the **Transaction pooler** connection string.
2. Create the tables from your computer: set `DATABASE_URL` to that string and run `npm run db:migrate`.
3. Import this repository in Vercel and add the settings below.
4. Open `/setup` on your site, type your `SETUP_CODE`, and create the owner account.

| Setting | Needed | What it is |
|---|---|---|
| `DATABASE_URL` | Yes | Postgres connection string |
| `SETUP_CODE` | Yes | A long random text that you type once on `/setup` |
| `CRON_SECRET` | Yes | A long random text that protects the daily job |
| `DATABASE_CA` | Recommended | The database's CA certificate, to check that the connection is genuine |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | For notifications | Make the keys with `npx web-push generate-vapid-keys`. The subject is your site address, or `mailto:` and an email |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | For cards | From your Razorpay account. Without them, customers pay by cash or UPI |
| `DEMO_MODE` | No | `1` gives everyone one-tap logins. **Never set it for a real business** |

Know the limits of free plans. Vercel's free plan is for non-commercial use, and Supabase pauses a free project
that nobody uses. A business that trades should use paid plans.

## Android app

The app in the `android` folder opens your website full screen, with its own icon and notifications. It needs Android 7 or newer.

1. On GitHub, open **Actions**, choose **Android app**, and run it with your website's address.
2. Download the unsigned file from the `android-build` branch.
3. Sign it with your own key (`keytool` and `apksigner`) and save it as `public/download/laundrypro.apk`. The page
   `/install` then offers it.
4. Put your key's SHA-256 fingerprint in `public/.well-known/assetlinks.json`, so that the app opens without an
   address bar.

Keep your signing key private and backed up. On iPhone, open the site in Safari and choose Add to Home Screen.

## Check your changes

```bash
npm test          # rules, prices, logins and the order cycle
npm run lint
npm run typecheck
npm run build && npm run e2e   # a real Chrome goes through all three panels
```

## How it is built

Next.js, React, TypeScript, Tailwind CSS, Drizzle and Postgres.

| Folder | What is in it |
|---|---|
| `src/app` | Pages: `app` is the customer, `owner` the owner, `rider` the delivery person |
| `src/actions` | Every change a button can make, with login and input checks |
| `src/server` | The business rules: orders, trips, payments, reports |
| `src/lib` | Prices, dates, money and settings |
| `src/db`, `drizzle` | Tables and migrations |
| `tests`, `e2e` | Tests |

Money is stored in paise and weight in grams, so there are no rounding mistakes. Dates follow India time.

## Not included

- SMS and WhatsApp messages. These are paid services. The delivery code shows in the customer's app.
- Card payments until you add your Razorpay keys.
- Several branches of one business.

## Licence

[MIT](LICENSE). Use it, change it and share it freely.
