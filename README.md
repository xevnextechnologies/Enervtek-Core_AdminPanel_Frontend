# enervtek-core-admin-frontend

The **admin panel** for `enervtek-core`. EnervTek system admins use it to set up the platform: companies, factories, zones, meter models, users and roles, and to approve and configure the ESP32 gateways that register themselves.

Built with Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, TanStack Query, React Hook Form and Zod.

---

## 1. How it fits in

```
 Browser ──same origin only──► this app (Next.js server) ──Bearer token──► enervtek-core /api/v1/*
                                   │
                                   └──► Supabase Auth (log in, refresh, reset password)
```

- **The browser never talks to Supabase or enervtek-core directly.** Logging in happens in a Server Action; every API call goes to this app's `/api/core/*` route, which adds the login token on the server and forwards the call to `enervtek-core`.
- **The session lives in httpOnly cookies.** Page scripts can't read the tokens, so an XSS bug can't steal them, and the Content Security Policy allows `connect-src 'self'` only.
- **enervtek-core decides everything.** The UI hides what an account can't do (from the `permissions` in `GET /me`, never from role names, the same rule the backend follows), but the backend checks every token, permission and scope itself.

## 2. Setup

Prerequisites: Node 22+, and `enervtek-core` running (see its README, normally on port 8001).

```powershell
cd enervtek-core-admin-frontend
npm install
Copy-Item .env.example .env.local   # then fill it in
npm run dev                          # http://localhost:5173
```

| Setting | Value |
|---|---|
| `CORE_API_URL` | Where enervtek-core runs, e.g. `http://localhost:8001` |
| `SUPABASE_URL` | The same Supabase project as `enervtek-core/.env` |
| `SUPABASE_PUBLISHABLE_KEY` | Its publishable key. **Never** the secret key |
| `APP_URL` | This panel's public address. Must equal `ADMIN_APP_URL` in `enervtek-core/.env` so invitation e-mails land here |

None of these are `NEXT_PUBLIC_`, so none of them reach browser code.

Port **5173** matches enervtek-core's defaults (`ADMIN_APP_URL`, and the Supabase redirect URLs in its README §2.5). Log in with the account made by `uv run enervtek-core create-system-admin`.

| Task | Command |
|---|---|
| Dev server | `npm run dev` |
| Production build / run | `npm run build` then `npm start` |
| Type check | `npm run typecheck` |
| Lint | `npm run lint` |
| Tests | `npm test` (Node's own test runner, no extra packages: the firmware and monitoring rules in `src/lib/*.test.ts`) |

## 3. What's in it

| Screen | Backend | What you can do |
|---|---|---|
| Dashboard | several, `/monitoring` | Devices awaiting approval (refreshed every 30 s), counts, gateways online, how many need attention, whether data is arriving, the 5 worst gateways, the setup order from `hardware-flow.md` |
| Monitoring | `/monitoring` | Refreshed every minute. **Data intake** (connected to the broker? readings stored in the last hour vs expected, last reading stored), **quarantine** per reason with what to do, **needs attention** (each gateway's issues explained), and every active gateway's status, issues, meters, Wi-Fi signal, memory, buffer, uptime and restarts, firmware. **What the flags mean**: a guide to every badge (severity, connection, each issue, the table's values, each firmware update state) with what it means and what to do; shown on this page and opened by the “What do the flags mean?” button on the Dashboard, Devices, device and Firmware pages (`components/features/monitoring/flag-guide.tsx`, texts in `lib/monitoring.ts` and `lib/firmware.ts`). Hovering a flag in a table shows its details too. The sidebar shows how many gateways have a critical issue |
| Companies | `/organizations` | List, search, create (platform-wide admins), edit slug, suspend / reactivate |
| Company | `/organizations/{id}`, `/organizations/{id}/sites` | Factories, the company's devices and people |
| Factory | `/sites/{id}`, `/zones`, `/meters` | **Meters** (add, edit, link to a gateway, deactivate), **Zones** (tree: add, rename, move, delete), **Gateways**, details |
| Devices | `/devices`, `/monitoring` | Pending / active / disabled; online, late or offline from `last_seen_at` vs the upload interval; each gateway's issues; firmware with its target and update state |
| Device | `/devices/{id}`, `/devices/{id}/health` | **Approve** into a company and factory, edit intervals and the RS-485 bus, link meters with slave IDs, disable, **reset key**. **Health**: issues, signal, memory, buffer, uptime, restarts, 24 h / 7 day charts, every meter's last read and errors, its data in quarantine. **Firmware**: running version, board, target, update state and failure reason; set or clear the target, retry a failed update |
| Firmware | `/firmware/releases`, `/devices/{id}/firmware-target` | Platform-wide admins. Releases (per version and board, who targets / runs each), **assign** a release to several gateways at once, **retire** a bad one, and every gateway's update state |
| Meter models | `/meter-models`, `/parameters` | Register map editor that checks overlaps, address range, read size, duplicates and required `ua`/`ia` while you type, using the same rules as `register_maps.py`. Server problems appear on their rows. **Import JSON** pastes a whole map (or a whole model: it fills manufacturer, model etc. too) in the API's format; **Copy JSON** copies a map to reuse it |
| Users | `/users`, `/roles`, `/user-roles` | Invite (or, in development, set a password), rename, deactivate, add and remove roles at the platform, a company or a factory |

The lifecycle the screens follow (from enervtek-core):

```
 pending ──approve──► active ◄──disable / re-enable──► disabled
    ▲                                                     │
    └──────────────── reset key (from any status) ─────────┘
```

Changing a device's intervals, bus settings, or its meters' CT/PT ratios or register map changes its `config_hash`. The gateway picks the change up after its next upload; nobody needs to visit the factory. The screens say so where it matters.

**Firmware updates** work the same way: a target version is one more setting. Pushing a version tag only puts a release on the shelf (the Firmware page); a gateway installs it only when you set it as its target, on the device page or for many gateways at once on the Firmware page. It then uploads its buffer, downloads while it keeps reading meters, checks the signature, and runs the new version on a 10-minute trial, switching back by itself if it doesn't work. A gateway without a board runs firmware older than 1.1.0 and needs one USB flash first.

**Monitoring** issues are decided by enervtek-core (`services/monitoring.py`), so the rules exist once; the Monitoring page explains each threshold. A gateway only reports its health when it uploads readings, so one whose meters all fail looks offline.

## 4. Login flows

| Flow | How |
|---|---|
| Log in | Server Action → Supabase `signInWithPassword` → `GET /me` on enervtek-core. Accounts it refuses (owners, operators, unknown or deactivated) are signed out again with a clear message |
| Invitation | enervtek-core asks Supabase to e-mail an invite that leads to `APP_URL`. The tokens arrive in the URL fragment; `AuthFragmentHandler` hands them to the server once, removes them from the address bar, then shows *Choose a password* |
| Forgot password | Supabase e-mails a PKCE link to `/auth/callback`, then *Choose a password* |
| Session refresh | `src/proxy.ts` refreshes the token on every request |
| Closing the browser | Logs out: the session cookies have no expiry date, so the browser deletes them when it closes |
| 30 minutes without activity | Logs out. The page asks *Are you still there?* 2 minutes before. The server enforces the same limit through the `enervtek-admin-active` cookie, so a tab left open or a computer that was asleep is logged out too. Background data refreshes don't count as activity. Settings: `src/lib/session-policy.ts` |
| Session ends or account blocked | API calls answer 401 → back to `/login`. If the backend refuses the account, `/auth/signout` clears the cookies |

## 5. Security

- Tokens only in **httpOnly, SameSite=Lax** cookies (`Secure` in production); there's no Supabase client in the browser. They are **browser-session cookies**, and a session also ends after **30 minutes of inactivity**, checked on the server (see §4).
- The **`/api/core` proxy** only reaches `/api/v1/*`, checks every path segment (no `..`), accepts writes only from this origin (Origin or Fetch-Metadata check) and only as JSON, limits bodies to 1 MiB, never forwards cookies, and has a timeout.
- **Redirects after login** only go to same-site paths (`safeNextPath`), which prevents open redirects.
- **Login errors** never say which e-mails exist; a password reset always gives the same answer.
- **Headers:** CSP (`connect-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`), `X-Frame-Options: DENY`, `nosniff`, a strict Referrer-Policy, Permissions-Policy, COOP, and HSTS in production. `X-Powered-By` is off and pages ask search engines not to index them.
- **Destructive actions** need confirmation. Resetting a key means typing the hardware ID; deactivating a user means typing their e-mail.
- **Trade-off:** scripts are allowed `'unsafe-inline'`, because Cache Components prerenders static shells that can't carry a per-request nonce (see `node_modules/next/dist/docs`, CSP guide). `connect-src 'self'` and the httpOnly cookies limit what an injected script could do.

## 6. Project structure

```
src/
├── proxy.ts                     Session refresh and login redirects (was middleware.ts)
├── app/
│   ├── (auth)/                  login, forgot-password, set-password + Server Actions
│   ├── (app)/                   Pages behind the session gate (dashboard, companies, …)
│   ├── api/core/[...path]/      The proxy to enervtek-core
│   └── auth/                    callback (PKCE) and signout routes
├── components/
│   ├── ui/                      Buttons, form fields, dialogs, tables, badges, menus
│   ├── layout/                  App shell, sidebar, session gate and context
│   ├── auth/                    Login forms, invitation link handler
│   └── features/                One folder per area: devices, meters, sites, …
└── lib/
    ├── api/                     Types (mirroring enervtek-core schemas), client, queries, errors
    ├── core/server.ts           Server-side calls to enervtek-core
    ├── supabase/                Server and proxy Supabase clients, cookie settings
    ├── env.ts                   Validated server settings
    ├── firmware.ts              Update states, version order, which release a gateway can get (+ .test.ts)
    ├── monitoring.ts            Issue labels, quarantine reasons, the data-intake verdict (+ .test.ts)
    └── format.ts, permissions.ts, forms.ts, utils.ts
```

Conventions:
- `lib/api/types.ts` mirrors `enervtek-core/src/enervtek_core/schemas`. Change both together.
- Every endpoint has one hook in `lib/api/queries.ts`. Mutations invalidate exactly the queries they affect.
- Forms send **only the changed fields** on `PATCH`, as the backend's `UpdateModel` expects. Server validation errors are shown next to their fields (`applyServerError`).
- Pickers load whole lists with `limit=200`, the backend maximum.

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| "Can't reach the EnervTek server" | enervtek-core isn't running, or `CORE_API_URL` is wrong |
| Login says the account can't use the admin panel | It has no `core.access` permission (factory owners and operators use enervtek-analytics) |
| "This account isn't registered in EnervTek" | It exists in Supabase but not in enervtek-core. Create users here or with `create-system-admin`, not in the Supabase dashboard |
| Invitation link opens the login page with nothing happening | Check that `ADMIN_APP_URL` in enervtek-core equals `APP_URL`, and that it's in Supabase's Redirect URLs |
| Logged out even though the browser stayed open | 30 minutes without activity, or the browser restored the tab (*Continue where you left off*) more than 30 minutes later |
| Startup error "Invalid environment" | Fill in `.env.local` (see `.env.example`) |
