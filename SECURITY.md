# Security policy

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: open the **Security** tab of this repository and choose
**Report a vulnerability**. That opens a private advisory that only the maintainers can read.

Include what you did, what you expected, what actually happened, and anything needed to
reproduce it. Please give us time to fix it before writing about it in public.

## Scope

In scope: the deployed app at https://qurananarabiyan.vercel.app and the API it calls.

Out of scope: findings that need a compromised device or a stolen session token, hardening
gaps on third-party hosts (Vercel, Render, Atlas, Cloudinary), and anything that only affects
an account the reporter created.

## What the app already does

- Sessions are JSON Web Tokens signed with `JWT_SECRET`; passwords are hashed with bcrypt.
- The API sends security headers, rate-limits per IP, and accepts only the app's own origins.
- Transfer screenshots and profile photos live on Cloudinary and are reached through
  short-lived signed URLs.
- No secret is stored in this repository. Every deployment sets its own values from the list
  in `.env.example`.
- The backup export needs `BACKUP_SECRET`, and the reminder endpoint needs `CRON_SECRET`.

## Supported versions

Only the current `main` branch, as deployed, is supported. This project does not back-port
fixes to older commits.
