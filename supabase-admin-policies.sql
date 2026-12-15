-- Run once in Supabase SQL Editor for project jprlahqolhzoewuljtqi.
-- The web client uses only the public anon/publishable key. These policies
-- restrict content management to signed-in users with app_metadata.role=admin.
-- The role claim must be assigned by a trusted project owner, never from the
-- browser or user-editable user_metadata.

grant select, insert, update, delete on public.posts, public.podcasts, public.events,
  public.devotions, public.quotes, public.confessions, public.live_streams,
  public.feature_requests to authenticated;

drop policy if exists "PICC admins manage devotions" on public.devotions;
create policy "PICC admins manage devotions" on public.devotions
  for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "PICC admins manage quotes" on public.quotes;
create policy "PICC admins manage quotes" on public.quotes
  for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "PICC admins manage confessions" on public.confessions;
create policy "PICC admins manage confessions" on public.confessions
  for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "PICC admins manage livestreams" on public.live_streams;
create policy "PICC admins manage livestreams" on public.live_streams
  for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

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
