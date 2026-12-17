# Mosque information display

Multi-tenant signage by MozzaBot. Each mosque has its own access code and
settings; the GAPIM API stores and enforces tenant isolation. The display is
designed for 16:9 landscape TVs, including 1280 × 720 and 1920 × 1080.

## Deployment

1. Deploy the companion GAPIM changes. Configure its existing `DATABASE_URL`
   and `JWT_SECRET` (at least 32 characters), and set
   `MOSQUE_FRONTEND_ORIGINS` to a comma-separated list of exact frontend
   origins, such as `https://example.com,http://localhost:3000`. GAPIM creates
   the separate `mosqueinfosite` PostgreSQL schema during startup; its database
   role needs permission to create the schema and tables.
2. In GAPIM's `backend` directory, run
   `node mosqueinfosite/provision-owner.mjs` once. Run the printed SQL against
   that database and securely save the one-time owner code. The insert fails
   if an owner already exists; subsequently rotate the code from the console.
3. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_MOSQUE_API_BASE`
   to the public GAPIM mosque API URL (without a trailing slash). It defaults
   to `https://gapim.onrender.com/mosqueinfosite/api`. This value is public;
   never put database credentials, JWT secrets or access codes in it.
4. Install dependencies with `pnpm install` and run `pnpm dev` locally, or
   build with `pnpm build` for production. The API URL is embedded at build
   time, so rebuild after changing it. Both production sites should use HTTPS.

Visit `/control` to sign in as owner and register a mosque. Save the generated
code immediately and deliver it securely to that customer. The customer enters
the code at `/` to pair a display and at `/admin` to manage its settings.
Displays refresh settings every 30 seconds; changes save automatically.
Press `0` five times within three seconds on a display to unpair it.

The owner console can rotate client codes, suspend, restore, terminate, and
permanently delete clients. Code rotation and status changes revoke existing
tokens. A separate owner code controls client administration. The display
token is stored in local storage; manager and owner tokens are stored in
session storage. Codes are not stored in browser storage. A random browser
installation ID is sent every minute for the five-minute live-device count.
The owner audit history contains actions and tenant identifiers, not codes or
feed contents. A deleted client key and its last token version are also
retained so that deleting and recreating a client cannot revive old sessions.

This is client provisioning and access control, not a payment or subscription
billing system. The operator is responsible for sales, payment collection,
privacy notices, backups, and customer onboarding.

## Migrating an existing single-mosque installation

The legacy `/api/site-config` backend and its file remain untouched; new
tenants start with sample settings and do not automatically import that file.
Create the destination client in the owner console first. From a trusted
machine, export the legacy configuration using its backend token, then sign
in with the new client code and upload the exported JSON as that manager.
For example, with the three temporary environment variables set locally:

```powershell
$legacy = Invoke-RestMethod "$env:LEGACY_BACKEND_URL" -Headers @{ Authorization = "Bearer $env:MOSQUE_BACKEND_TOKEN" }
$manager = Invoke-RestMethod "$env:MOSQUE_API_BASE/manager/auth-code" -Method Post -ContentType 'application/json' -Body (@{ code = $env:MOSQUE_CLIENT_CODE } | ConvertTo-Json)
Invoke-RestMethod "$env:MOSQUE_API_BASE/data" -Method Put -ContentType 'application/json' -Headers @{ Authorization = "Bearer $($manager.token)" } -Body ($legacy | ConvertTo-Json -Depth 20)
```

`LEGACY_BACKEND_URL` is the full old settings endpoint, such as
`https://gapim.onrender.com/api/site-config`; `MOSQUE_API_BASE` is the new
tenant API base. Do not commit the variables, codes, exported data or tokens.
Keep the legacy data until the new display and manager have been verified.

## API and maintenance

The tenant API is mounted at `/mosqueinfosite/api`: `auth-code`,
`manager/auth-code`, `admin/auth-code`, `session`, `data`, `heartbeat`, and
`admin/*` follow the InfoSiteMRSM role and lifecycle model. Tenant data is
looked up using the verified token, never a client-supplied key. Mosque and
InfoSiteMRSM tokens have different issuers and database schemas. Static
frontend assets are public; only tenant data is protected.

The settings shape is defined in `lib/site-config.ts`; keep the GAPIM
`mosqueinfosite` validator and sample configuration in sync. Valid settings
include a valid locale and time zone, a JAKIM zone code, and valid 24-hour
prayer times. The 64 KB API limit applies to the whole settings document.
Official prayer times are fetched separately from e-Solat and refreshed every
30 minutes; stored prayer times remain the fallback.

Validate frontend changes with `pnpm exec tsc --noEmit` and `pnpm build`.
In GAPIM's `backend` directory, run `node --test mosqueinfosite/tenants.test.js
infositemrsm/routes.test.js infositemrsm/backend/lib/tenant-auth.test.js` for
tenant and shared-control-plane regression tests.
