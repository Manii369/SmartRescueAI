# React + TypeScript + Vite

## Audio Transcription

The dashboard's **Audio Transcription** section records microphone audio and transcribes uploaded recordings. It is available only to users with a valid Supabase session and an approved response-personnel profile.

1. Set `OPENAI_API_KEY` in the ignored root `.env` (copy the placeholder from `.env.example`). This key is server-only; never prefix it with `VITE_` or expose it to the browser. Uploaded and finalized microphone recordings are sent from the Node server to OpenAI's Whisper transcription API (`whisper-1`). Audio files are kept in memory during processing and are not written to disk.
2. Configure Supabase as described below and sign in with an approved user. The server checks the bearer token and the user's approved profile before allowing transcript upload, browsing, saving, editing, or deletion.
3. Use a current browser with microphone permission for recording. Where supported, browser speech recognition shows live text; browser support and its speech service vary. Stopping the recording also sends its audio to the configured server transcription engine. If browser live recognition is unavailable, the recording can still be transcribed after stopping.
4. Upload supported WAV, MP3, M4A/MP4, WebM, OGG, or FLAC audio, up to 25 MB. The backend checks the file extension and audio signature and returns an error if the transcription service is unavailable or cannot recognize speech. Audio is not retained after the request.

On server startup, SQLite creates the transcript and correction-audit tables and indexes using additive `CREATE TABLE/INDEX IF NOT EXISTS` statements in `server/index.js`; existing operational tables and records are not replaced. Transcript records and edit history are stored in the existing `server/data/smartrescue.db` database. Rule-based extraction displays reported information as unverified, leaves unknown values empty/unknown, and is an unvalidated aid rather than a dispatch decision.

Transcript deletion is disabled unless an organization-approved positive `TRANSCRIPT_RETENTION_DAYS` value is set in the server environment. Even then, only an approved `SUPER_ADMIN` can delete records older than that retention period; deleting also removes the associated correction history. Do not configure this setting without an organizational retention policy.

There is no telephony provider integration in this project. Browser microphone recording does not access phone calls, call logs, or emergency-service recordings; a protected placeholder API responds that no authorized provider is configured. Connect only an authorized provider with the required consent and legal permissions.

### Install, configure, run, and test

Install project dependencies:

```sh
npm install
```

Add the following values to the ignored root `.env` (do not replace existing Supabase settings). Obtain `OPENAI_API_KEY` from your OpenAI account and use your existing Supabase project URL and server-only secret key. Keep the server keys out of `VITE_*` variables and source control. The publishable Supabase key is used by the browser; never put the Supabase secret or OpenAI key in a `VITE_*` variable.

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-anon-key
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-server-only-supabase-secret
OPENAI_API_KEY=your-openai-api-key
APP_BASE_URL=http://localhost:5173
```

Start the API and frontend in separate terminals:

```sh
npm run server
```

```sh
npm run dev:frontend
```

Or start both together using `npm run dev`. Then sign in with an approved Supabase response-personnel account and open **Audio Transcription** in the dashboard. Verify the backend and run its focused tests with:

```sh
curl http://localhost:4000/api/health
npm run test:server
npm run build
```

Actual speech-to-text requests require a valid OpenAI API key and an approved Supabase account. Without those external credentials, the service returns an explicit configuration/authentication error; no sample transcript is generated.

## Authorization Setup

The browser uses only `VITE_SUPABASE_URL` and the publishable/anon key. The Node server handles public authorization request inserts, administrator verification, invitations, and review updates. It requires `SUPABASE_SECRET_KEY` as a server-only environment variable; do not prefix it with `VITE_`, put it in React code, or commit its value. The root `.env` is ignored by Git and is loaded by `server/index.js` for local development.

Set these values in the ignored root `.env`:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-server-only-secret
APP_BASE_URL=http://localhost:5173
```

Use a Supabase secret key from project settings only in the Node server environment. It is never read by React or Vite. Before starting the app, apply `supabase/migrations/20261004000000_authorization_invitation_fields.sql` in the Supabase SQL Editor. It uses `ADD COLUMN IF NOT EXISTS` and preserves existing requests. `profiles` uses `organization_id` and `department_id` UUIDs, which the server associates with organization and department records; profile identity, email, designation, district, state, role, and authorization status use the existing schema. No tables are dropped and no RLS policy is modified.

Configure Supabase Auth email delivery and the invite email template. The approval request uses the current local browser origin for its invitation callback, so allow the exact URL `http://localhost:<active-vite-port>/set-password` under **Authentication → URL Configuration → Redirect URLs**. The current shared browser is on `http://localhost:5177`, so add `http://localhost:5177/set-password` for that running server. If Vite starts on a different port, add that port's URL too. In production, set `APP_BASE_URL` to the HTTPS app origin and add `${APP_BASE_URL}/set-password`.

## End-to-End Authorization Test

1. Put `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the ignored root `.env`; never use a `VITE_` prefix for the secret. Start `npm run dev` and add `http://localhost:<active-vite-port>/set-password` to Supabase Redirect URLs.
2. Open `/request-authorization`, choose a requested role, submit an applicant using an email address that does not already exist in Supabase Auth, and confirm the form reports that the request is pending.
3. Sign in as an existing profile whose database row has `role = 'SUPER_ADMIN'` and `authorization_status = 'APPROVED'`. Open the dashboard or `/admin/authorization`; the request should show `PENDING`.
4. Confirm the requested role and choose **Approve & Invite**. The row should change to `APPROVED`; the server creates the Auth user, links its UUID to `authorization_requests.user_id` and `profiles.id`, and sends the invitation email.
5. Open the invitation email on the same app origin. On `/set-password`, confirm the official email, enter and confirm a new password, then submit. The app returns to login after saving.
6. Sign in with the applicant's official email and new password. The profile must be approved with a valid role before protected routes are available.

If approval reports that authorization services are not configured, the Node process cannot see `SUPABASE_SECRET_KEY`. If the invite does not arrive or its link is rejected, verify Supabase email delivery and that the redirect URL exactly matches the active local origin.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
