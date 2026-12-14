-- Run once in Supabase SQL Editor for project jprlahqolhzoewuljtqi.
-- The web client uses only the public anon/publishable key. These policies
-- restrict content management to signed-in users with app_metadata.role=admin.
-- The role claim must be assigned by a trusted project owner, never from the
-- browser or user-editable user_metadata.

grant select, insert, update, delete on public.posts, public.podcasts, public.events to authenticated;

drop policy if exists "PICC admins manage posts" on public.posts;
create policy "PICC admins manage posts" on public.posts
  for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "PICC admins manage podcasts" on public.podcasts;
create policy "PICC admins manage podcasts" on public.podcasts
  for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "PICC admins manage events" on public.events;
create policy "PICC admins manage events" on public.events
  for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
