# ShebaERP — Hospital & Pharmacy ERP

**Live Demo:** https://shebaerp.vercel.app

A complete hospital & pharmacy ERP for a Bangladeshi private hospital — patients,
doctor appointments with queue management, ward/bed admissions, billing with
discount approvals, pharmacy stock with batch & expiry alerts, laboratory orders
and reports, HR/attendance, accounts with doctor commission, approvals, audit log
and printable/CSV reports.

> Portfolio demo by [Solaiman Sawon](https://github.com/solaimanSawon). All names,
> patients and figures are **fictional seed data**; the in-memory store resets on
> restart, and an Admin can reset it anytime from the sidebar.

## Demo logins

| Role | Email | Password | Access |
|---|---|---|---|
| Admin | `admin@shebaerp.app` | `Admin@123` | Everything, incl. accounts, approvals, audit, reset |
| Doctor | `doctor@shebaerp.app` | `Doctor@123` | Dashboard, patients, queue, lab reports, HR view |
| Staff | `staff@shebaerp.app` | `Staff@123` | Reception & pharmacy: registration, booking, billing, dispense |

The login screen also has one-click demo buttons. Role permissions are enforced
on both the API and the UI.

## Modules

1. **Dashboard** — today's appointments, admitted patients, bed occupancy %,
   today's collection, expiry/low-stock alerts, 7-day collection chart,
   department-wise patient chart, today's doctor queue.
2. **Patients** — registration CRUD, search by name/phone/ID, profile with visit,
   admission, billing and lab history.
3. **Doctors & Appointments** — doctor CRUD (department, fee, schedule, room),
   slot-conflict-checked booking with serial numbers, queue flow
   waiting → in-chamber → done, date/doctor/status filters.
4. **Wards & Admissions (IPD)** — ward/bed occupancy board, admission to a free
   bed (double-booking blocked), discharge that auto-creates the bed-charge bill.
5. **Billing** — multi-item bills (consultation, bed, lab, pharmacy, package),
   discount above 10% / ৳5,000 routed to approval, partial payment & due tracking,
   printable invoice.
6. **Pharmacy** — medicine CRUD with batch/expiry/stock, dispense that reduces
   stock (expired batch blocked) and can bill the patient, supplier purchase,
   expiry & low-stock alerts.
7. **Laboratory** — test catalog, orders that auto-create bills, report entry,
   status flow, printable report slip.
8. **HR-lite** — staff directory, daily attendance marking, duty roster by shift.
9. **Accounts** — daily collection, collection by service type, doctor
   commission/payout summary, vouchers/expenses, monthly P&L-lite.
10. **Approvals, Audit & Reports** — discount/due-waiver approval workflow that
    applies to the bill on approval, full audit log, daily-collection /
    occupancy / pharmacy / due reports with print & CSV export.

## Tech & architecture

- **Backend:** Node.js + Express REST API (`server.js`), exported as a serverless
  function for Vercel (`api/index.js` + `vercel.json`); listens only when run directly.
- **Auth:** scrypt-hashed passwords, HMAC-signed JWT-style tokens, role middleware.
- **Frontend:** vanilla-JS SPA (no build step), Chart.js via CDN, calm
  charcoal/slate + muted teal design, responsive with print styles.
- **Data:** rich in-memory fictional seed (8 doctors, 12 patients, 5 wards /
  32 beds, 16 medicines, lab catalog, bills, staff) — resets on restart;
  swap the store layer for PostgreSQL to productionize.

## Run locally

```bash
npm install
npm start        # http://localhost:3000
npm test         # 13 API tests: auth/roles, slot conflict, bed occupancy,
                 # billing math, approval flow, pharmacy stock, expiry, lab, reset
```

## Deploy (Vercel)

Import the repo in Vercel — `vercel.json` rewrites all routes to the Express app
in `api/index.js`. No environment variables required for the demo
(optionally set `JWT_SECRET`).
