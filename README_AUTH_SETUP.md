# MoveLens authentication setup (Phase 1)

MoveLens now has a Supabase-backed authentication gate with:
- Google OAuth sign-in (new users are created automatically by Supabase Auth).
- Phone number sign-in using SMS one-time passwords (OTP).
- Session persistence and sign-out.
- Protected access to the existing chess application: users must be authenticated before the app is shown.

## 1. Create a Supabase project

1. Create a project at https://supabase.com/dashboard.
2. Open **Project Settings -> API** (or API Keys).
3. Copy the Project URL and the publishable key (or legacy anon key).
4. In the project folder, copy `.env.example` to `.env` and fill in:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
```

Do not use the `service_role` / secret key in a browser application. Do not commit `.env` to Git.

## 2. Configure Google sign-in

1. In Supabase, open **Authentication -> Sign In / Providers -> Google** and enable Google.
2. Create a Web OAuth client in Google Cloud Console.
3. Add your local site origin (for example `http://localhost:5173`) to Authorized JavaScript origins.
4. Copy the Supabase Google callback URL shown in the provider settings into Google's Authorized redirect URIs.
5. Paste the Google Client ID and Client Secret into the Supabase Google provider settings and save.
6. In Supabase **Authentication -> URL Configuration**, set the Site URL to your local origin for development and add the deployed site URL to Redirect URLs when you deploy.

Google OAuth is completed by Supabase and redirects back to the current MoveLens origin.

## 3. Configure phone OTP

1. In Supabase, open **Authentication -> Sign In / Providers -> Phone** and enable phone authentication.
2. Configure an SMS provider supported by Supabase (for example Twilio, Vonage, or MessageBird) and enter its credentials in Supabase.
3. Configure SMS templates and OTP expiry/rate limits.
4. For development, use Supabase's test phone numbers and fixed OTP codes if available in your project settings. This avoids sending real SMS while testing.
5. Before public launch in India, verify SMS provider support, sender/template requirements, TRAI DLT requirements and per-message costs.

## 4. Run MoveLens

```powershell
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). Restart the dev server after changing `.env`.

## 5. Verify

- With `.env` missing, the app shows the setup screen rather than pretending authentication works.
- With Supabase configured, Google opens the OAuth flow.
- Phone flow sends an OTP, verifies the six-digit code and creates/signs in the user.
- Refreshing the page should preserve the session.
- Sign out returns to the sign-in screen.
- The chess application is not rendered until a session exists.

## Current scope and next phase

This phase establishes identity and a protected client-side app. It does **not** yet persist PGNs, analyses, practice sessions, or statistics in the cloud. That is Phase 2 (database schema, Row Level Security policies, and per-user game storage). Authentication alone must not be treated as authorization for future database tables; every user-owned table must have RLS policies.
