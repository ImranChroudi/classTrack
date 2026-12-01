# ClassTrack

A production-shaped attendance platform for Moroccan universities. Teachers run their classes, timetable and live registers; administrators monitor the whole institution; students follow their own attendance and check in with a QR code.

Built with **React 19 + Vite**, **Supabase (PostgreSQL)** and **Clerk** authentication.

---

## Feature highlights

### Teacher workspace
- Dashboard with the live/current session detected from the timetable, weekly stats, upcoming sessions, at-risk students and recent activity.
- Classes and modules CRUD, class detail with roster, modules, sessions and trend.
- Student directory with search, class/status/risk filters, manual add, edit, Excel/CSV import and student history drawer.
- Weekly timetable with manual slot creation, image/PDF AI extraction into an editable preview, prompt/paste fallback and confirmation before saving.
- Attendance register with search, Present / Absent / Late / Excused statuses, per-student comments, live counter, session timer, manual mode, dynamic QR check-in and optional facial-recognition placeholder.
- Schedule changes: cancel, postpone or reschedule a session with a reason; history is preserved and reflected on the dashboard.
- Reports with rates, absence/lateness breakdowns, class/module/student tables, date/class/module filters, PDF and Excel export.
- Notifications and role-aware settings.

### Administrator workspace
- Institution overview with attendance rate, student/teacher/class counts, trend, departments, teacher performance, at-risk students and recent sessions.
- Teacher management: invite, edit, suspend/reactivate.
- Institution-wide students, classes and attendance monitoring.
- Global reports with teacher/class/module/date filters and exports.
- Institution settings: attendance threshold, late grace period, QR rotation, email alerts and digest.

### Student workspace
- Personal attendance rate, status breakdown, session history and module-by-module progress.
- Upcoming sessions from the class timetable.
- QR check-in page: scan the teacher's live code or type the 8-character code, confirm with the student number, and see the result instantly.

### Public check-in
- `/check-in?token=...` works without signing in. Codes expire, are scoped to one session, and mark the student late after the institution's grace period.

---

## Tech stack

| Layer | Choice |
| --- | --- |
| UI | React 19, React Router 7, Lucide icons, custom CSS design system |
| Build | Vite 8 |
| Auth | Clerk (`@clerk/react`) |
| Database | Supabase Postgres, RPCs, RLS, views |
| Charts | Custom SVG components |
| Imports | `read-excel-file`, `xlsx`, Papa-style CSV parsing in `src/lib/spreadsheet.js` |
| Exports | `jspdf`, `jspdf-autotable`, `xlsx` |
| QR | `qrcode` (generate), `jsqr` (scan) |
| Dates | `date-fns` |

---

## Getting started

Requirements: **Node 20+** and npm.

```bash
npm install
npm run dev
```

### 1. Try the local demo first (no backend required)

The fastest way to explore every screen:

```bash
VITE_DEMO_AUTH=true npm run dev
```

Or create `.env.local`:

```dotenv
VITE_DEMO_AUTH=true
```

In demo mode Clerk is bypassed and all data lives in `localStorage` under `classtrack.demo.v3`. The first screen lets you choose Teacher, Administrator or Student. A deterministic ISSA Casablanca dataset is generated relative to the current week, including a live session so the teacher dashboard always has something to start.

> Demo mode is clearly labelled in the app header. Reset it from **Settings → Demo workspace**.

### 2. Connect Supabase and Clerk

Create `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
```

Then:

1. Apply [`supabase/migrations/0001_classtrack_v2.sql`](./supabase/migrations/0001_classtrack_v2.sql) in the Supabase SQL editor.
2. If you already applied `0001` earlier, apply the remaining patches in order instead of resetting the schema:
   - [`0002_self_service_teacher.sql`](./supabase/migrations/0002_self_service_teacher.sql)
   - [`0003_teacher_dashboard_fix.sql`](./supabase/migrations/0003_teacher_dashboard_fix.sql)
   - [`0004_enable_rls.sql`](./supabase/migrations/0004_enable_rls.sql)
   - [`0005_reports_attended_sessions.sql`](./supabase/migrations/0005_reports_attended_sessions.sql)
   - [`0006_session_conflicts.sql`](./supabase/migrations/0006_session_conflicts.sql)
   - [`0007_owner_profile_guard.sql`](./supabase/migrations/0007_owner_profile_guard.sql)
   - [`0008_invitation_only_signup.sql`](./supabase/migrations/0008_invitation_only_signup.sql)
3. Apply [`supabase/seed.sql`](./supabase/seed.sql) in the same editor.
4. Activate the Clerk → Supabase native integration (below).
5. `npm run dev` and sign in.

> The migration starts with `drop schema public cascade; create schema public;` because ClassTrack v2 replaces the previous schema. Run it on a fresh project or a project whose public schema you are happy to reset.

#### Clerk native Supabase integration

1. In the Clerk Dashboard open **Supabase** (`https://dashboard.clerk.com/setup/supabase`) and activate the integration. Copy the Clerk domain.
2. In Supabase Dashboard → **Authentication → Sign In / Providers → Add provider → Clerk**, paste the Clerk domain.
3. Keep the Clerk **publishable key** in `VITE_CLERK_PUBLISHABLE_KEY`. No JWT template or shared secret is needed.

The frontend calls `getToken()` on every Supabase request. Supabase validates the Clerk session token, and the database resolves the caller through `auth.jwt() ->> 'sub'` → `profiles.clerk_id`.

#### Roles and invitations

- New self-service accounts can choose the **teacher** or **student** workspace during onboarding. The choice is validated server-side in `sync_profile`.
- Administrator profiles remain invitation-only. An administrator can also invite teachers (`profiles.status = 'invited'`); the invitation is linked by email when the invited person signs up.
- The seeded institution includes an administrator and four teachers, so you can also sign in with a seeded staff email to test those roles.

Seeded staff emails:

| Role | Email |
| --- | --- |
| Administrator | `n.elfassi@issa.ma` |
| Teacher | `y.elamrani@issa.ma` |
| Teacher | `s.bennani@issa.ma` |
| Teacher | `m.ouazzani@issa.ma` |
| Teacher | `i.tazi@issa.ma` |

If you use a Clerk test instance, use Clerk's test email/code flow or create a user with one of these emails. Teachers and administrators must be invited first; students must already exist in a class roster. The onboarding screen asks for the same full name and email the administrator registered.

### Teacher and student sign-up rules

- **Teacher**: the administrator creates the teacher from **Admin → Teachers** (status `invited`). The teacher signs up with the same full name and email; the profile is linked and activated. A different name or email is rejected.
- **Administrator**: invitation-only, same name and email check. Administrators are not offered as a self-service role.
- **Student**: the administrator adds the student to a class first. The student signs up with the same full name and email and is linked to that student record. Unknown students are rejected.

The rules are enforced by `public.sync_profile` in Postgres (migration `0008`), so they also apply outside the UI.

#### Emailing an invitation

In **Admin → Teachers**, click the mail icon next to an invited teacher (or **Actions → Send invitation email**). Without an email provider the app opens your mail app with a pre-filled invitation. To send directly from the app, configure EmailJS:

```dotenv
VITE_EMAILJS_SERVICE_ID=service_...
VITE_EMAILJS_TEMPLATE_ID=template_...
VITE_EMAILJS_PUBLIC_KEY=...
```

The EmailJS template should map `to_email`, `subject`, `message` and `invite_link`. The invitation always contains the teacher's full name, the email they must use, and the sign-up link.

---

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Cloud mode | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Cloud mode | Supabase publishable (or anon) key |
| `VITE_CLERK_PUBLISHABLE_KEY` | Cloud mode | Clerk publishable key |
| `VITE_DEMO_AUTH` | No | `true` forces the local demo identity even when Clerk is configured |
| `VITE_AI_ENDPOINT` | No | Vision endpoint for timetable image extraction |
| `VITE_GEMINI_API_KEY` | No | Gemini API key used for client-side timetable image extraction |
| `VITE_GEMINI_BASE_URL` | No | Gemini generateContent URL (model + endpoint) |
| `VITE_EMAILJS_SERVICE_ID` | No | EmailJS service used to email teacher invitations |
| `VITE_EMAILJS_TEMPLATE_ID` | No | EmailJS template; expose `to_email`, `subject`, `message` and `invite_link` |
| `VITE_EMAILJS_PUBLIC_KEY` | No | EmailJS public key (safe in the browser) |

When Supabase is configured but the schema is missing, the app automatically falls back to a clearly labelled local demo workspace instead of crashing. The demo banner now shows the exact Supabase error so you can tell whether the schema is missing or the project is unreachable.

### Troubleshooting: “Local demo” badge and students not saving

If the badge says **Local demo**, the app is not writing to Supabase. Check, in order:

1. The SQL migration and seed ran without errors in the Supabase SQL Editor.
2. `VITE_DEMO_AUTH` is not set to `true` in `.env` or the shell.
3. Clerk → Supabase integration is active (Authentication → Providers → Clerk).
4. Reload the app and check the demo banner text — it now includes the Supabase error, e.g. `schema is missing` or `permission denied`.

Only after the badge disappears should you add students; they will then appear in the `students` table.

### Troubleshooting: teacher sign-up is rejected

`public.sync_profile` only allows teacher accounts that already exist as an invitation. The message is `No teacher invitation matches this name and email.`

1. Make sure the invitation exists in **Admin → Teachers** with status `invited`.
2. The teacher must sign up with the **same full name and email** (case and repeated spaces do not matter, but extra or missing names do).
3. Run [`supabase/migrations/0008_invitation_only_signup.sql`](./supabase/migrations/0008_invitation_only_signup.sql) if the database still uses an older `sync_profile`.
4. To promote an existing account manually, run the update below. If it fails with `Only an administrator can change role, status, institution or identity link`, apply [`0007_owner_profile_guard.sql`](./supabase/migrations/0007_owner_profile_guard.sql) first, then repeat it.

   ```sql
   update public.profiles
   set role = 'teacher', title = coalesce(title, 'Enseignant')
   where lower(email) = lower('your@email.com');
   ```

The SQL Editor runs without a signed-in user, so the guard must trust the database owner.

### Troubleshooting: teachers see other teachers' students

Row-level security is what limits a teacher to their own classes and rosters. If a teacher can see every student, RLS is not active in the Supabase project.

1. Run [`supabase/migrations/0004_enable_rls.sql`](./supabase/migrations/0004_enable_rls.sql) in the SQL Editor.
2. Confirm anonymous access is blocked. This should return `[]` (or an error), never a list of students:
   ```bash
   curl "$VITE_SUPABASE_URL/rest/v1/students?select=id&limit=1" \
     -H "apikey: $VITE_SUPABASE_PUBLISHABLE_KEY"
   ```
3. Make sure the browser key is the **publishable** key or a legacy **anon** key. A `sb_secret_...` or `service_role` key bypasses RLS and must never be placed in a `VITE_` variable. The app now ignores secret keys automatically.

After the patch, a teacher only sees students in classes where `classes.teacher_id` is their profile, and students only see their own record.

---

## Database model

Core tables:

- `institutions`, `institution_settings`
- `profiles` (Clerk identity, role, institution, preferences)
- `classes`, `modules`, `students`
- `sessions` (scheduled/completed/cancelled/postponed, original time and reasons)
- `attendance` (present/absent/late/excused, minutes late, note, method)
- `attendance_tokens` (8-character code, UUID token, expiry)
- `notifications`, `activity_log`

Read models (views):

- `class_overview`, `module_overview`, `student_overview`, `session_overview`, `teacher_overview`

RPCs:

- Identity: `app_health`, `get_my_profile`, `sync_profile`
- Dashboards: `teacher_dashboard`, `admin_overview`, `student_dashboard`
- Detail: `class_detail`, `student_detail`
- Attendance: `session_attendance`, `save_attendance`, `create_attendance_token`, `public_session`, `public_check_in`
- Schedule: `cancel_session`, `reschedule_session`, `postpone_session`
- Imports: `import_students`, `import_timetable`
- Reports: `report_summary`

Security:

- RLS is enabled on every table.
- `profiles.clerk_id` is the Clerk `sub`.
- Teachers can only reach their own classes, students, sessions and attendance.
- Students can only reach their own student record and attendance.
- Administrators can reach their whole institution.
- Public check-in RPCs are `security definer`, granted to `anon`, and validate an expiring token before writing.

The authoritative API contract is [`src/lib/backend/cloud.js`](./src/lib/backend/cloud.js). The demo backend mirrors the same return shapes.

---

## AI timetable extraction (optional)

The timetable importer has three paths:

1. **Upload an image** → if `VITE_AI_ENDPOINT` is set, the image is sent to your endpoint and the returned sessions are shown in an editable preview.
2. **Use a prompt** → copy the ready-made ChatGPT/Claude prompt, paste the model's JSON back into the app.
3. **Manual entry** → add slots by hand.

Without `VITE_AI_ENDPOINT`, the app can still extract a timetable from an image using a configured Gemini key (`VITE_GEMINI_API_KEY` + `VITE_GEMINI_BASE_URL`). If neither is configured, it shows a clear “not configured” message and keeps the prompt/paste/manual paths available. A sample extraction is available for previewing the validation screen.

### Deploying the included Edge Function

[`supabase/functions/extract-timetable/index.ts`](./supabase/functions/extract-timetable/index.ts) is a ready-to-deploy OpenAI vision proxy:

```bash
supabase functions deploy extract-timetable --no-verify-jwt
supabase secrets set OPENAI_API_KEY=sk-...
```

Then set:

```dotenv
VITE_AI_ENDPOINT=https://YOUR_PROJECT.supabase.co/functions/v1/extract-timetable
```

The function accepts `{ image, mimeType, fileName, prompt }` and returns `{ sessions: [...] }`. The endpoint is public in the example; protect it with a gateway or Clerk JWT check before production use.

Facial recognition is represented in the attendance UI as an optional method, but no biometric model is bundled. Manual and QR attendance are fully implemented.

---

## Demo dataset

The seed mirrors the in-browser demo:

- Institution: **Institut Supérieur des Sciences Appliquées (ISSA Casablanca)**
- 6 classes: GI-3A, GI-2B, GE-3A, GM-1A, ID-2A, GC-3B
- 26 modules, 162 students, realistic Moroccan names and student numbers
- Sessions for the previous five weeks and the next two weeks
- Attendance for every completed session, with at-risk students, late marks and occasional comments
- Notifications, activity log and institution settings
- A live spotlight session for GI-3A so the teacher dashboard can start a register immediately

The seed is safe to re-run: it truncates the demo institution first.

---

## Scripts

```bash
npm run dev       # Vite dev server
npm run build     # production build
npm run preview   # preview the production build
npm run lint      # oxlint
```

---

## Project structure

```
src/
  App.jsx                     route definitions and role gates
  main.jsx                    Clerk/local identity switch
  index.css                   design system and all layout styles
  components/
    ui.jsx                    buttons, cards, tables, modals, toasts, states
    charts                area, bar, donut and sparkline charts
    layout/                   app shell, sidebar, topbar, global search
    Forms.jsx                 class/module/student modals
    ImportWizard.jsx          Excel/CSV import with validation
    TimetableImport.jsx       image/prompt/paste/manual timetable import
    SessionModals.jsx         create/reschedule/cancel/detail session UI
    ReportsWorkspace.jsx      shared teacher/admin reports UI
    SettingsWorkspace.jsx     shared role-aware settings UI
    attendance/QrScanner.jsx  camera QR scanner
  lib/
    auth.jsx                  Clerk identity + backend boot/onboarding
    supabase.js               Supabase client with Clerk access token
    backend/cloud.js          Supabase API contract
    demo/backend.js           localStorage backend with the same contract
    demo/seed.js              deterministic demo dataset
    aiImport.js               prompt, parsing and image extraction
    spreadsheet.js            Excel/CSV parsing
    exports.js                PDF and Excel exports
  pages/
    public/                   landing, auth, onboarding, public check-in
    teacher/                  dashboard, classes, students, timetable, attendance, reports, notifications, settings
    admin/                    overview, teachers, students, classes, attendance, reports, settings
    student/                  dashboard, check-in, settings
supabase/
  migrations/0001_classtrack_v2.sql
  seed.sql
  functions/extract-timetable/index.ts
```

---

## Notes and limitations

- The project is JavaScript, not TypeScript, for speed of iteration. The database and API contracts are documented in `cloud.js`.
- The migration must be applied manually because no service-role key or Supabase CLI login is stored in this repository.
- Demo mode and cloud mode share the same UI and API shapes; switching modes does not require code changes.
- QR check-in requires camera permission in the browser. Manual code entry always works.
- PDF export uses `jspdf`; very large reports are exported from the currently filtered dataset.
