# Quickwash Portal

Business portal for Quickwash mobile detailing: a lighter, cheaper replacement for Urable.

## What's in it

| Area | Path | What it does |
| --- | --- | --- |
| Online booking | `/book` | Customers pick a package (Sedan/SUV or Large SUV pricing), add-ons, a day and an open time slot, then enter their details. Creates a scheduled job automatically. |
| Today | `/admin` | Today's jobs, upcoming jobs, open quotes, revenue this week/month, unpaid balances. |
| Calendar | `/admin/calendar` | Week view (agenda on phones), filter by crew member. |
| Jobs | `/admin/jobs` | Quote → Scheduled → In Progress → Completed, like Urable. Line items, discount/tax, payments and tips, crew assignment, notes, "On my way" and reminder texts. |
| Invoices / quotes | `/i/<job id>` | Shareable, printable invoice or quote page (save as PDF). |
| Customers | `/admin/customers` | Customer list with vehicles, job history, lifetime value and balance owed. |
| Services | `/admin/services` | Packages and add-ons, two price tiers, calendar time, online-bookable or staff-only. |
| Team | `/admin/team` | Admin and worker logins, pay % and calendar color. |
| Settings | `/admin/settings` | Hours, open days, drive buffer between jobs, default equipment checklist (Preferences > Job). |
| Worker app | `/worker` | Phone-first: today's jobs, next 7 days, earnings, equipment checklist (blocks Complete when required), notes, start/complete. |

Texts ("On my way", reminders) open the phone's Messages app with the text pre-filled, so there's no SMS bill. Automated texting will go through the business number on Quo once it is connected.

## Run locally

```bash
cp .env.example .env      # fill in DATABASE_URL, AUTH_SECRET and the owner login
npm install
npx prisma migrate deploy
npm run db:seed           # SEED_DEMO=1 npm run db:seed adds fake demo jobs
npm run dev
```

## Deploy (Vercel + Supabase or Neon)

1. Create a Postgres database and copy its connection string (on Supabase use the **Session pooler** string, which works for both migrations and the app).
2. Import this repo in Vercel and set `DATABASE_URL` and `AUTH_SECRET`.
3. The build runs `prisma migrate deploy` automatically.
4. Open the site once: with no admin yet it shows `/setup`, where you create the admin login. That also loads the starting services catalog.
5. Point `portal.quickwashct.com` at Vercel, and change the "Book" button on quickwashct.com to `https://portal.quickwashct.com/book`.

All times are Eastern (America/New_York).
