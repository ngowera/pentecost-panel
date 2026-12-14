# PICC Content Studio

A small, separate web dashboard for managing the `posts`, `podcasts`, and `events` already consumed by the PICC Flutter app. It is in its own `admin-web/` folder and does not change the mobile app.

## Setup

1. Install Node.js 20+ and npm.
2. In Supabase, copy the project URL and anon/publishable key from **Connect**.
3. In this folder, create `.env.local` (this file is ignored by Git):

   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
   ```

4. Run `npm install`, then `npm run dev`. Open the local URL printed by Vite.
5. In Supabase SQL Editor, run [`supabase-admin-policies.sql`](./supabase-admin-policies.sql) once. It adds admin-only write policies for posts, podcasts, and events; it does not loosen public access.
6. Have a trusted project owner set the account's **app metadata** role to `admin` in Supabase Auth. For the dashboard to recognize it, the user must sign out and sign in again so the JWT refreshes. Do not set authorization using user metadata, which users can edit.

The browser only receives the public anon/publishable key. Never add a service-role or secret key to this app or to any `VITE_*` variable. The dashboard depends on Supabase Auth and Row Level Security for authorization.

## Content behavior

- Posts write to `public.posts`; media uploads use `post-media` and the stored `media_path` is the object path expected by Flutter.
- Podcasts write to `public.podcasts`; audio and artwork use `podcast-audio` and `podcast-artwork`, and paths are saved to `audio_path` and `artwork_path`. Listen counts remain database-managed.
- Events write to `public.events`; event artwork uploads use `event-media` and save the public URL in `photo_url`.
- Drafts stay unpublished. Selecting **Published** writes the published status so the Flutter app's published-content queries can show it.

These buckets and columns are from the existing migrations in `app/supabase/migrations/`. Uploads rely on their current admin-only Storage policies and the signed-in admin claim.

## GitHub Pages deployment

The workflow at `.github/workflows/deploy-pages.yml` builds the app and deploys it to GitHub Pages whenever changes land on `main`. It also supports manual runs from the **Actions** tab.

1. In GitHub repository **Settings → Secrets and variables → Actions → Variables**, add:
   - `SUPABASE_URL`: your Supabase project URL.
   - `SUPABASE_ANON_KEY`: your public anon/publishable key. This key is included in the static site bundle by design; RLS and auth must restrict access.
2. Push to `main` or run **Deploy to GitHub Pages** from the **Actions** tab. The workflow enables Pages, builds the app with the `/pentecost-panel/` base path, and deploys it.
3. Add the deployed URL to Supabase **Authentication → URL Configuration → Redirect URLs**. For email/password sign-in, configure the Site URL to the deployed origin as appropriate.

Without the two Actions variables, the deployed site shows the Supabase setup screen. The workflow installs dependencies in GitHub Actions and builds the static app. Run `npm run build` locally to create `dist/`. Do not commit `.env.local`. Never put a service-role/secret key in this static web app; GitHub Pages cannot keep server secrets.
