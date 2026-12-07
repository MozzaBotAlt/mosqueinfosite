# Mosque information display

## Run locally

Requirements: Node.js 20.6+, npm, and pnpm.

1. Install and configure the Express settings backend:

   ```powershell
   Set-Location backend-template
   npm install
   Copy-Item .env.example .env
   ```

2. Set a long random value for `MOSQUE_BACKEND_TOKEN` in `backend-template\.env`. Keep this secret server-side.
3. Start the backend from `backend-template`:

   ```powershell
   npm start
   ```

4. In a separate terminal, return to the repository root, copy `.env.example` to `.env.local`, set `MOSQUE_BACKEND_TOKEN` to the same backend token, and set `MOSQUE_ADMIN_TOKEN` to a separate long random secret.
5. Start the Next.js app:

   ```powershell
   pnpm install
   pnpm dev
   ```

Open `http://localhost:3000` for the public display and `http://localhost:3000/admin` for the admin page. The Express backend health check is at `http://localhost:8787/health`.

The sample Express backend stores `backend-template/site-config.json` on its local filesystem. Use persistent storage when deploying it; an ephemeral serverless filesystem will not preserve admin changes. Without a configured backend, the app only saves edits in the current browser's local storage.

## Backend contract

The Next.js server communicates with `MOSQUE_BACKEND_URL` and sends `Authorization: Bearer <MOSQUE_BACKEND_TOKEN>`. The included Express backend in `backend-template/server.mjs` implements this contract:

| Request | Purpose | Successful response |
| --- | --- | --- |
| `GET /api/site-config` | Load saved settings | The `SiteConfig` JSON object |
| `PUT /api/site-config` | Persist settings | `{"saved":true}` |

Both backend requests require the backend bearer token. The app's own `MOSQUE_ADMIN_TOKEN` is a different secret: `/admin` sends it to the Next.js `/api/site-config` route as `x-admin-token`; it is never sent to the storage backend. Do not expose either secret as a `NEXT_PUBLIC_*` variable.

The current settings object is defined in `lib/site-config.ts` and validated by `isSiteConfig` / `normalizeSiteConfig`. Keep the backend validator and `backend-template/site-config.json` in sync when changing that shape:

- Mosque presentation: `mosqueName`, `mosqueSubtitle`, `location`, `timeZone`, `locale`, `hijriLocale`.
- Official prayer source: `prayerZone` (a JAKIM zone code such as `KDH06`) and `useOfficialPrayerTimes`.
- Mosque-specific content: `prayers` (`name`, fallback `time`, and `iqamah`), `imams` (`prayer`, `imam`), `announcements` (strings), and `slides` (`eyebrow`, `title`, `text`, `image`).

Keep the backend `GET` response as either the plain settings object or `{ "config": settingsObject }`; both are accepted by the app. Validate `PUT` payloads before persisting them. Do not store JAKIM's daily prayer values in the settings backend: `/api/prayer-times` fetches the current day's data from the official e-Solat endpoint using the configured zone, and the display refreshes it every 30 minutes. The `prayers` array remains the manual fallback and the source of iqamah values.

## Updating settings and backend behavior

When adding or renaming a `SiteConfig` field, update all of these together:

1. `SiteConfig`, `DEFAULT_SITE_CONFIG`, `isSiteConfig`, and `normalizeSiteConfig` in `lib/site-config.ts`.
2. Admin controls in `app/admin/page.tsx` and the public display in `app/page.tsx` if the field is visible.
3. The settings-backend validator in `backend-template/server.mjs` and the sample value in `backend-template/site-config.json`.
4. This README's schema summary.

Preserve backward compatibility in `normalizeSiteConfig` when new fields are introduced so settings already stored by a deployment continue to load. Keep admin credentials and backend credentials separate, return clear HTTP error statuses for invalid input or failed persistence, and validate changes with `pnpm exec tsc --noEmit`, `pnpm build`, and a `GET`/`PUT` smoke test against the Express backend.
