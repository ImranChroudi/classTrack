# ClassTrack

React + Vite attendance platform. Product docs live in [`docs/`](./docs), and the Supabase/PostgreSQL implementation lives in [`supabase/`](./supabase).

## Database

- Design and RLS model: [`docs/04-database-design.md`](./docs/04-database-design.md)
- Migrations: [`supabase/migrations/`](./supabase/migrations)
- Local fixtures: [`supabase/seed.sql`](./supabase/seed.sql)

Run locally with `supabase start && supabase db reset`. Do not apply `seed.sql` to production.

## Authentication (Clerk) and profile sync

Clerk owns authentication; Supabase stores the ClassTrack profile. The project uses Clerk's **native Supabase integration** (the `supabase` JWT template is deprecated).

1. Set `VITE_CLERK_PUBLISHABLE_KEY` in `.env`.
2. Configure the Clerk application `app_3Mf74mvIHIvvV9q1eRX3AG50Idb` (or your own) in Clerk Dashboard.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY`) in `.env`/`.env.local`, and apply migrations `0001`–`0009` in order.
4. In Clerk Dashboard, open **Supabase integration** (`https://dashboard.clerk.com/setup/supabase`), choose the configuration, and select **Activate Supabase integration**. Copy the **Clerk domain**.
5. In Supabase Dashboard → **Authentication → Sign In / Providers → Add provider → Clerk**, paste the Clerk domain.

No JWT template or shared JWT secret is required. The frontend calls `session.getToken()` and Supabase validates the Clerk session token as a third-party auth provider.

On every sign-in/sign-up the app also calls `rpc_sync_clerk_profile()` as an idempotent fallback. It:

- links the Clerk user to an existing profile with the same email (pre-provisioned teacher/admin), or creates a new UUID-keyed profile with `clerk_id = user.id`;
- refreshes name/email/status when the token contains those claims;
- creates a student roster row for new `student` accounts;
- returns the database profile, which becomes the authoritative role/status for navigation and permissions.

The production path for profile creation is the Clerk webhook below. If Supabase or the Clerk provider is not configured, the app falls back to Clerk metadata in a clearly labelled local demo workspace instead of crashing.

### Teacher and administrator login

Both roles use the normal sign-in form and are routed to `/teacher/dashboard` or `/admin/dashboard` automatically. Their role is **never** taken from the signup form or client-writable metadata. An administrator must set signed Clerk `publicMetadata` on the user, for example:

```json
{ "role": "teacher", "institution_id": "11111111-1111-4111-8111-111111111111" }
```

```json
{ "role": "admin", "institution_id": "11111111-1111-4111-8111-111111111111" }
```

Optional `"status": "suspended"` or `"status": "invited"` blocks access; omitting it activates the account. With multiple active institutions, `institution_id` is required. Public signup defaults to student; a requested teacher account is created as `invited` until an administrator activates it.

## Clerk webhooks (recommended production sync)

The React app can sync a profile on sign-in through `rpc_sync_clerk_profile()`, but the production source of truth should be a Clerk webhook. A Supabase Edge Function is included at `supabase/functions/clerk-webhook`.

### Deploy the Edge Function

```bash
supabase functions deploy clerk-webhook
```

Set these secrets on the Supabase project (never in frontend code):

```bash
supabase secrets set CLERK_WEBHOOK_SECRET=whsec_...
supabase secrets set SUPABASE_URL=https://YOUR_PROJECT.supabase.co
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are automatically available to Edge Functions in hosted Supabase, but setting them explicitly is safe.

### Configure Clerk

1. Clerk Dashboard → **Webhooks** → **Add Endpoint**.
2. Endpoint URL: `https://YOUR_PROJECT.supabase.co/functions/v1/clerk-webhook`
3. Subscribe to `user.created`, `user.updated`, and `user.deleted`.
4. Copy the **Signing Secret** (`whsec_...`) into `CLERK_WEBHOOK_SECRET`.
5. In Clerk, set `publicMetadata` on teacher/admin users:

```json
{ "role": "teacher", "institution_id": "11111111-1111-4111-8111-111111111111" }
```

```json
{ "role": "admin", "institution_id": "11111111-1111-4111-8111-111111111111" }
```

The function verifies the Svix signature, then upserts `public.profiles` by `clerk_id`. It links an existing profile with the same email when present, creates a student roster row for `student` accounts, and soft-deletes on `user.deleted`.

## Supabase database sync

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local` (ignored by Git). Both are optional: when absent, the app runs in a clearly labelled local demo workspace and does not crash.

The workspace RPCs resolve the caller through `public.profiles.clerk_id` and re-check role, institution and ownership on every write. A Supabase Auth session is used only when no Clerk session is active, so a stale session cannot override the current user. Before enabling registration on a fresh database, provision one active institution and at least one active term and teacher. Add your app origin to Supabase's allowed redirect URLs for password recovery.

## Class, module and student management

Teacher/admin accounts can create, edit and archive classes and modules, add/edit/remove students manually, and import rosters with confirmation. The Students page supports search, class/status filters, sorting, pagination, bulk selection and CSV export. Removing a class reassigns its active students to another active class or drops their enrolment; removing a module archives it without touching sessions or attendance. Class meeting days/times are stored on the class; they do not yet generate scheduled session occurrences (the Timetable page still uses fixtures).

### Excel/CSV import

The import wizard runs entirely in the browser until the final confirmation:

1. **Upload** an `.xlsx` or `.csv` roster (5 MB / 500 rows maximum).
2. **Map columns** to student fields; the wizard auto-detects common English/French headers and lets you choose a default class.
3. **Validate & preview** rows. Missing fields, malformed emails/IDs, duplicates inside the file and duplicates in the existing roster are flagged; cells can be corrected and rows excluded.
4. **Confirm & save** writes the selected rows. Nothing is persisted before this step.

Import logic lives in `src/lib/spreadsheet.js` and `src/lib/validation.js`; the shared workspace/data access layer is `src/lib/data.jsx`.

If a valid Supabase/Clerk token is available, changes go through the RPCs in `supabase/migrations/20261126000007_workspace_rpc.sql`, which re-check role, institution and ownership before committing the whole batch atomically. Otherwise the app uses a per-user, versioned local browser workspace so the workflows remain usable in demo/dev mode; the current storage mode is shown in the app header.

---

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
