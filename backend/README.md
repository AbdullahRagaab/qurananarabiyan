# Quranan Arabiyan API

The Express and MongoDB backend for the Quran academy application. It serves the academy side of the app (accounts, classes, subscriptions, progress, memorization, reports) and the data the frontend needs for the public reading section (teacher directory, app config). Notifications are web push only; the API does not send email or WhatsApp messages.

## What it does

- **Accounts and roles.** Student self-registration with admin approval, admin-created teacher accounts, a teacher assigned to each student, temporary passwords with a forced change, and password reset requests that the admin approves or dismisses.
- **Classes.** Scheduling with title, date, time, duration and meeting link, targeted at specific students or the whole academy, with status tracking, a join endpoint that records attendance, and an attendance sheet.
- **Subscriptions.** Monthly subscriptions per student, transfer screenshots stored on Cloudinary, admin confirmation or rejection with a note, plan prices stored in the database, and fee reminders that respect a grace day, a minimum gap and a monthly cap.
- **Progress and memorization.** Hifz, revision, tajweed and attendance records with surah, ayah range, pages, grade and notes, plus a surah-level memorized list where each surah becomes due for revision after a configurable number of days.
- **Reports.** Monthly report per student and month, and a parent overview across all students.
- **Notifications.** Web push subscriptions per device, an admin broadcast, a test send, a delivery log, and a daily digest that sends each student one combined notification.
- **Backup.** A key-protected EJSON export of every collection, and a restore script that refuses to write into the live database.

## Stack

Node.js 18 or newer, Express 4, Mongoose 8, MongoDB, JSON Web Tokens with bcrypt password hashing, `web-push` with VAPID keys, and the Cloudinary SDK for transfer screenshots. No other services are required.

## Running locally

```bash
cd backend
cp .env.example .env      # fill in MONGO_URI, JWT_SECRET and the admin account
npm install
npm run dev               # http://localhost:5000, restarts on change
```

The first start seeds an admin account from `ADMIN_EMAIL` and `ADMIN_PASSWORD` when no admin exists. `GET /api/health` reports the service status.

To run the API together with MongoDB and the built frontend in one command, use the `docker-compose.yml` at the repository root.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | no | Port to listen on, 5000 by default |
| `MONGO_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Secret used to sign session tokens |
| `CORS_ORIGINS` | yes | Comma-separated allowed origins; the app's own domains are the fallback |
| `PUBLIC_SITE_URL` | yes | Frontend URL used in push notification links |
| `APP_TIMEZONE` | no | Timezone for dates, schedules and reminders, `Africa/Cairo` by default |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | first run | Seed the first admin |
| `ADMIN_PHONE` | no | Phone stored on the seeded admin |
| `VODAFONE_CASH_NUMBER`, `INSTAPAY_HANDLE` | yes | Payment details shown to students |
| `PLAN_PRICES` | no | JSON map of plan to price, used until prices are saved in the app |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | yes | Web Push keys, generate with `npx web-push generate-vapid-keys` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | yes | Cloudinary account for transfer screenshots |
| `PHOTO_SECRET` | no | Secret used to sign photo URLs |
| `REMINDER_HOURS` | no | Hours before a class when its reminder becomes due, 24 by default |
| `REMINDER_TICK_MINUTES` | no | Interval of the in-process scheduler, 10 by default |
| `REMINDER_AUTO` | no | Set to `on` to run the in-process reminder scheduler; off by default |
| `CRON_SECRET` | yes | Shared key for `POST /api/reminders/run` |
| `REVISION_DAYS` | no | Days before a memorized surah is due for revision, 14 by default |
| `OVERDUE_ALERT_DAYS` | no | Days before a revision is overdue, equal to `REVISION_DAYS` by default |
| `FEE_GRACE_DAY` | no | Day of the month after which unpaid subscriptions are reminded, 3 by default |
| `FEE_REMIND_DAYS` | no | Minimum days between fee reminders, 4 by default |
| `FEE_MAX_REMINDERS` | no | Maximum fee reminders per student per month, 4 by default |
| `BACKUP_SECRET` | yes | Key for `GET /api/backup/export` |

## API map

All routes are mounted under `/api`. Authenticated routes expect `Authorization: Bearer <token>`. Role restrictions are noted where they apply.

**Auth** (`/auth`)

| Method | Path | Description |
| --- | --- | --- |
| POST | `/register` | Student registration, account stays pending until approved |
| POST | `/login` | Sign in, returns a token |
| GET | `/me` | Current user |
| POST | `/reset-request` | Student asks the admin for a password reset |
| POST | `/password` | Change the password |
| POST | `/logout` | Close the session |

**Users** (`/users`)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/` | List users: admin sees everyone, a teacher sees their students, a student sees teachers |
| POST | `/` | Create a teacher or student (admin) |
| PATCH | `/:id` | Update a user, including approval, teacher assignment and activation (admin) |
| DELETE | `/:id` | Remove a user and their records (admin) |
| POST | `/:id/temp-password` | Issue a temporary password (admin) |
| GET | `/:id/photo` | Teacher or admin photo; needs a signed URL or a session |
| POST / DELETE | `/me/photo` | Upload or remove your own photo (teacher, admin) |
| PATCH | `/me/teacher`, `/me/wallet` | Own teacher profile, own payment details |
| GET | `/teachers/directory` | Public teacher directory for the site |

**Classes** (`/sessions`): `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id`, and `POST /:id/join` for the student's join and attendance mark.

**Subscriptions** (`/subscriptions`): `POST /` to submit a transfer, `GET /mine`, `GET /` and `GET /overview` for the admin screens, `GET /:id/receipt` for the screenshot, `PATCH /:id` to confirm or reject, `DELETE /:id`, and `POST /remind` to send a payment reminder.

**Progress** (`/progress`): `POST /`, `GET /`, `GET /summary`, `GET /attendance`, `DELETE /:id`, `DELETE /attendance`.

**Memorization** (`/memorization`): `GET /`, `GET /overview`, `PUT /:surah`, `POST /:surah/revised`.

**Reports** (`/reports`): `GET /monthly?studentId&month=YYYY-MM`, `GET /parent-overview` (admin).

**Notifications** (`/notifications`): `GET /public-key`, `POST /subscribe`, `POST /unsubscribe`, `GET /me`, and for the admin `POST /broadcast`, `POST /test`, `GET /log`, `DELETE /log/:id`, `DELETE /log`.

**Reminders** (`/reminders`): `GET /upcoming` lists classes inside the reminder window with their reminder counts; `POST /run` sends reminders now, and is accepted either from an admin session or with the `x-cron-key` header.

**Settings** (`/settings`): `GET /plans` is public and returns the plan prices; `PUT /plans` saves them (admin).

**Password resets** (`/password-resets`): `GET /`, `POST /:id/approve`, `POST /:id/dismiss` (admin).

**Backup** (`/backup`): `GET /export`, protected by the `x-cron-key` header carrying `BACKUP_SECRET`.

**Dashboard** (`/dashboard`): `GET /` returns the admin counters.

## Notifications

Web push only. A device subscribes through `POST /api/notifications/subscribe` with its push subscription, and every notification goes to all devices registered for that user. Delivery results are written to the notification log, and subscriptions the push service reports as gone (403, 404, 410) are deleted so the device can subscribe again.

Two ways to trigger a send:

- `POST /api/reminders/run` with `{"digest":true}` sends the daily digest: one notification per student covering today's classes, the revisions due, and an unpaid subscription. It is idempotent, one row per student per day in `DigestLog`, so running it twice sends nothing new.
- `POST /api/reminders/run` without `digest` sends the per-class reminders for the reminder window.

Either form is accepted with an admin session or with `x-cron-key: $CRON_SECRET`, which is how an external scheduler calls it. Setting `REMINDER_AUTO=on` also runs an in-process scheduler every `REMINDER_TICK_MINUTES`; it is off by default.

## Backup and restore

`GET /api/backup/export` returns every collection as EJSON, so ObjectId and date values keep their types. The repository's backup workflow stores a compressed copy as a private artifact.

```bash
node scripts/restore.mjs --file quran-academy-backup-2026-12-07.json.gz --uri "mongodb://127.0.0.1:27017/restore_test" --drop
```

The script refuses to run against the database configured in `MONGO_URI`. Indexes are not part of the export; Mongoose creates them when the app starts.

## Security

Security headers on every response, including a strict content security policy and HSTS over HTTPS. Rate limits on registration, login (per IP and per account), password change, reset requests and the backup export. JWT sessions, bcrypt hashes, CORS restricted to the configured origins, and signed URLs for photos.

## Tests

```bash
npm run test:e2e        # end-to-end API test
npm run test:restore    # restore test against temporary databases
```

`node test/digest.mjs` exercises the daily digest against an in-memory database, and `node test/tempPassword.test.mjs` covers temporary password generation.

## Deployment

Deployed on Render with the repository root directory set to `backend`, build command `npm install`, start command `npm start`, and the environment variables above. The service runs behind a proxy, so the app trusts the forwarded client IP for rate limits.
