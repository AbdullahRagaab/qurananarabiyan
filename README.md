<div align="center">

<img src="frontend/public/icon-192-v3.png" width="88" height="88" alt="Quranan Arabiyan app icon" />

# Quranan Arabiyan · قرآناً عربياً

**A Quran academy platform and a complete public Quran reader in one Arabic, right-to-left web app.**

[**Live app**](https://qurananarabiyan.vercel.app) · [Demo](#demo) · [Screenshots](#screenshots) · [Features](#features) · [Getting started](#getting-started)

</div>

---

## Demo

A short walkthrough of the reader and the academy: [watch the demo](https://www.linkedin.com/posts/abdullah-ragabb_reactjs-frontenddevelopment-fullstackdevelopment-ugcPost-7539362017560797184-Qauf/).

## Screenshots

Every screenshot below was taken on invented demo data, not on real students or teachers.

### The Quran reader

| Welcome | Mushaf |
|:---:|:---:|
| ![Welcome screen](docs/screenshots/01-welcome.png) | ![Mushaf](docs/screenshots/04-mushaf.png) |

| Mushaf with tafsir | Reciters |
|:---:|:---:|
| ![Mushaf with tafsir](docs/screenshots/06-tafsir.png) | ![Reciters](docs/screenshots/07-reciters.png) |

| Prayer times | Mushaf, dark theme |
|:---:|:---:|
| ![Prayer times](docs/screenshots/08-prayer-times.png) | ![Mushaf, dark theme](docs/screenshots/05-mushaf-dark.png) |

<p>
  <img src="docs/screenshots/09-mobile-welcome.png" width="240" alt="Welcome screen on a phone" />
  <img src="docs/screenshots/10-mobile-mushaf.png" width="240" alt="Mushaf on a phone" />
  <img src="docs/screenshots/18-mobile-student-classes.png" width="240" alt="Student home on a phone" />
</p>

### The academy

| Academy sign-in | Student: classes and join links |
|:---:|:---:|
| ![Academy sign-in](docs/screenshots/03-academy-login.png) | ![Student classes](docs/screenshots/15-student-classes.png) |

| Student: classes, dark theme | Teacher: classes and attendance |
|:---:|:---:|
| ![Student classes, dark theme](docs/screenshots/16-student-classes-dark.png) | ![Teacher classes](docs/screenshots/17-teacher-classes.png) |

### Admin

These three were taken on the same invented demo record, not on real students.

| Accounts, one demo record | Admin home | Statistics |
|:---:|:---:|:---:|
| ![Accounts](docs/screenshots/12-admin-users.png) | ![Admin home](docs/screenshots/13-admin-dashboard.png) | ![Statistics](docs/screenshots/14-admin-stats.png) |

## Overview

Quranan Arabiyan is one web application for two audiences. The academy side runs student, teacher and admin accounts, online class scheduling with attendance, monthly subscriptions with transfer-screenshot review, progress and memorization tracking, monthly reports and web push notifications. The reading side is open to everyone without an account: the full mushaf, tafsir, hadith, adhkar, duas, tasbih, the daily wird, prayer times, qibla and reciters.

The interface is Arabic and right-to-left. The frontend is a React single-page app on Vercel, the API is Express on Render, and the data lives in MongoDB Atlas.

## Features

**Academy**

- **Accounts and roles.** Students register themselves and wait for admin approval. Admins create teacher accounts and assign each student to a teacher. Temporary passwords, forced password change, and password reset requests handled by the admin.
- **Classes.** Schedule a class with title, date, time, duration and a meeting link (Google Meet or Zoom), open to the whole academy or to specific students. Status is scheduled, done or cancelled, and each class has a join button and an attendance sheet. Attendance is recorded by the teacher or automatically when the student joins.
- **Subscriptions.** Monthly plan prices are edited in the admin settings. A student pays by Vodafone Cash or InstaPay, uploads the transfer screenshot (compressed in the browser before upload), and the admin reviews it in a modal that shows the sender number, the amount and the transfer time, and warns when the amount does not match the plan. The admin confirms or rejects with a note.
- **Progress.** Teachers record hifz, revision, tajweed and attendance entries with surah, ayah range, pages, a grade out of 10 and notes.
- **Memorization tracker.** Each student keeps a surah-level list of what is memorized. A memorized surah becomes due for revision after a configurable number of days (14 by default), and overdue revisions are flagged.
- **Reports.** A monthly report per student and month covering class count, attendance, average grade, subscription status and the class and progress tables, plus a parent overview across all students. Both export to PDF.
- **Notifications.** Web push to the installed app, one combined daily digest per student (today's classes, revisions due, unpaid subscription), admin broadcast and test sends, and a delivery log.

**Public reading section**

- Full mushaf with page navigation, word search, bookmarks, juz' navigation and sharing, plus tafsir (Muyassar) under each ayah.
- Hadith with chapter browsing and explanations, adhkar for morning and evening, duas, tasbih, the daily wird, a Hijri and Gregorian calendar, qibla direction and prayer times.
- Reciters with an audio player, and a daily dua.
- Installable as a PWA with the reading data cached for offline use, plus light and dark themes.

**Operations**

- Backup endpoint that exports every collection as EJSON with ObjectId and date types preserved, a weekly GitHub Actions workflow that stores the export as a private artifact, and a restore script that refuses to write into the live database.
- Security headers, per-IP rate limits, JWT sessions, bcrypt password hashing, CORS restricted to the app's own domains, and signed URLs for student photos.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite 5, React Router 6, plain CSS, html2canvas + jsPDF for PDF export |
| Backend | Node.js 18+, Express 4, Mongoose 8 |
| Database | MongoDB (Atlas in production) |
| Auth | JWT, bcrypt |
| Notifications | Web Push with VAPID (`web-push`) |
| Media | Cloudinary for transfer screenshots |
| Hosting | Vercel (frontend), Render (API) |
| Automation | GitHub Actions (backup, daily reminder trigger) |
| Single-server full stack | Docker Compose (MongoDB, API, nginx-served frontend) |

## Project structure

| Path | Contents |
| --- | --- |
| `backend/src/routes` | API endpoints for auth, users, sessions, subscriptions, progress, memorization, reports, notifications, reminders, settings, password resets, backup |
| `backend/src/services` | Business logic: digest, reminders, fees, access, memorization, notify, backup, Cloudinary |
| `backend/src/models` | Mongoose schemas |
| `backend/scripts` | Restore script and maintenance utilities |
| `backend/test` | End-to-end and restore tests |
| `frontend/src/pages` | Route-level screens (welcome, login, register, student, teacher, admin, mushaf, tafsir, hadith, adhkar, prayer, qibla, tasbih, wird, reciters) |
| `frontend/src/components` | Shared UI: navigation, headers, tables, forms, payment review, reports |
| `frontend/public` | Static reading data (Quran, tafsir, hadith, adhkar, duas), icons, manifest and service worker |
| `docs/screenshots` | Screenshots used in this README |
| `.github/workflows` | Scheduled backup workflow |

## Getting started

Requirements: Node.js 18 or newer, and a MongoDB instance (local or Atlas).

### Backend

```bash
cd backend
cp .env.example .env      # fill in the values
npm install
npm run dev               # http://localhost:5000
```

The API seeds the first admin account from `ADMIN_EMAIL` and `ADMIN_PASSWORD` when no admin exists. `GET /api/health` returns the service status.

### Frontend

```bash
cd frontend
cp .env.example .env      # VITE_API_URL=http://localhost:5000
npm install
npm run dev               # http://localhost:5173
```

### Docker

One command starts MongoDB, the API and the built frontend:

```bash
cp .env.example .env      # then set the secrets listed below
docker compose up -d --build
# app on http://localhost:8080
docker compose logs -f    # follow the API log
docker compose down       # add -v to drop the database too
```

The frontend container serves the app with nginx and forwards `/api` to the API container, so the
browser only talks to one origin and the same build works on `localhost`, an IP or a domain. The
API is not published; only the frontend port is. MongoDB has no published port either and lives in
the `mongo-data` volume, so the data survives `docker compose down`; only `down -v` removes it.

Before the app is reachable by real students, set these in `.env`:

| Setting | Why |
| --- | --- |
| `JWT_SECRET`, `ADMIN_PASSWORD`, `CRON_SECRET`, `BACKUP_SECRET` | the shipped defaults are public |
| `PUBLIC_SITE_URL`, `CORS_ORIGINS` | notification links and allowed origins must be the real address |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | without them no push notification is sent |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | without them transfer screenshots and profile photos cannot be uploaded |
| `VODAFONE_CASH_NUMBER`, `INSTAPAY_HANDLE` | the numbers students pay to |

`HTTP_PORT` (8080 by default) is the published port, and `API_PORT` (5000) opens the API on
loopback for debugging only.

## Environment variables

Every value in `.env.example` is a placeholder for a first local run. Replace all of them with
your own before the app is reachable from anywhere: the JWT secret, the admin password, the
cron and backup keys, the VAPID keys and the Cloudinary credentials are not usable as shipped.

### Backend

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | no | API port, 5000 by default |
| `MONGO_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Secret used to sign sessions |
| `CORS_ORIGINS` | yes | Comma-separated list of allowed frontend origins |
| `PUBLIC_SITE_URL` | yes | Public URL of the frontend, used in notification links |
| `APP_TIMEZONE` | no | Timezone for dates and schedules, `Africa/Cairo` by default |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | first run | Seed the first admin account |
| `ADMIN_PHONE` | no | Phone stored on the seeded admin |
| `VODAFONE_CASH_NUMBER`, `INSTAPAY_HANDLE` | yes | Payment details shown on the subscription page |
| `PLAN_PRICES` | no | JSON map of plan to price, used until the admin saves prices in the app |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | yes | Web Push keys (`npx web-push generate-vapid-keys`) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | yes | Cloudinary account for transfer screenshots |
| `PHOTO_SECRET` | no | Secret used to sign student photo URLs |
| `REMINDER_HOURS` | no | How many hours before a class its reminder is due, 24 by default |
| `REMINDER_TICK_MINUTES` | no | Interval of the in-process reminder scheduler, 10 by default |
| `REMINDER_AUTO` | no | Set to `on` to run the in-process reminder scheduler; off by default |
| `CRON_SECRET` | yes | Shared key that lets an external scheduler call `POST /api/reminders/run` |
| `REVISION_DAYS` | no | Days after which a memorized surah is due for revision, 14 by default |
| `OVERDUE_ALERT_DAYS` | no | Days before a revision counts as overdue, equal to `REVISION_DAYS` by default |
| `FEE_GRACE_DAY` | no | Day of the month after which unpaid subscriptions are reminded, 3 by default |
| `FEE_REMIND_DAYS` | no | Minimum days between fee reminders, 4 by default |
| `FEE_MAX_REMINDERS` | no | Maximum fee reminders per student per month, 4 by default |
| `BACKUP_SECRET` | yes | Key for `GET /api/backup/export` |

### Frontend

| Variable | Description |
| --- | --- |
| `VITE_API_URL` | Base URL of the API, baked in at build time |

## Deployment

**One server instead of Vercel and Render.** `docker compose up -d --build` runs the whole app on a
single machine, with nginx serving the frontend and proxying `/api` on the same origin. Point the
domain at the server, put TLS in front (Caddy, or nginx with a certificate), set `HTTP_PORT=80`,
`PUBLIC_SITE_URL` and `CORS_ORIGINS` to the domain, and the app answers on that domain. To take a
database backup off the machine:

```bash
docker compose exec mongo mongodump --db quran_academy --archive=/tmp/quran-academy.gz
docker compose cp mongo:/tmp/quran-academy.gz .
```

**Frontend on Vercel.** Root directory `frontend`, build command `npm run build`, output `dist`, and `VITE_API_URL` set in the project environment. `frontend/vercel.json` rewrites every route to `index.html` except the static reading data, icons, manifest and service worker, and serves the reading data with immutable cache headers.

**API on Render.** Root directory `backend`, build `npm install`, start `npm start`, with the backend environment variables above. The service runs behind a proxy, so the app trusts the forwarded IP for rate limits.

**Database.** A MongoDB Atlas cluster, connected through `MONGO_URI`.

**Daily digest.** `POST /api/reminders/run` with the `x-cron-key` header set to `CRON_SECRET` and the body `{"digest":true}` sends one combined notification per student for the day. The same endpoint without `digest` sends the per-class reminders. A scheduled workflow in the companion cron repository calls it once a day.

**Backups.** `.github/workflows/backup.yml` calls `GET /api/backup/export` with `BACKUP_SECRET`, compresses the EJSON export and stores it as a private artifact. To restore:

```bash
cd backend
node scripts/restore.mjs --file quran-academy-backup-2026-12-07.json.gz --uri "mongodb://127.0.0.1:27017/restore_test" --drop
```

The script refuses to restore into the configured live database. Indexes are not part of the export; Mongoose builds them when the app starts.

## Usage

1. The first admin signs in with the seeded `ADMIN_EMAIL` and `ADMIN_PASSWORD`, then changes the password.
2. A student registers and stays pending until the admin approves the account and assigns a teacher.
3. The admin sets the monthly plan prices once, and the teacher schedules classes with meeting links.
4. Students see their classes, join with one button, and upload a transfer screenshot for the month.
5. The admin reviews each transfer in the payment screen and confirms or rejects it.
6. Teachers record progress and memorization after each class, and the monthly report is available to the student, the teacher and the admin.
7. Students install the app to receive the daily digest as a push notification.

## Scripts

Backend:

```bash
npm run dev           # watch mode
npm start             # production start
npm run test:e2e      # end-to-end API test
npm run test:restore  # restore test against temporary databases
```

Frontend:

```bash
npm run dev           # dev server
npm run build         # production build
npm run preview       # serve the build locally
```

## License

Proprietary. Copyright (c) 2026 Abdullah Ragab. All rights reserved. See [LICENSE](LICENSE).

The bundled Quran text (Tanzil, CC BY 3.0) and the Hisn al-Muslim data (MIT, Abdellah SELLAM) keep their own notices, in `frontend/public/quran/README.txt` and `frontend/public/dua/LICENSE-HisnElMuslim.txt`.
