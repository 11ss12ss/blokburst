-- =====================================================================
-- Blokburst database setup
-- Paste this whole file into Supabase: SQL Editor > New query > Run.
-- It is safe to run more than once.
-- =====================================================================

-- ---------- Staff (moderators and the owner) ----------
create table if not exists public.staff (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  role     text not null default 'mod' check (role in ('owner','mod')),
  added_at timestamptz not null default now()
);
alter table public.staff enable row level security;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where user_id = auth.uid());
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and role = 'owner');
$$;

drop policy if exists "staff can see staff" on public.staff;
create policy "staff can see staff" on public.staff
  for select to authenticated using (public.is_staff());

drop policy if exists "owner manages staff" on public.staff;
create policy "owner manages staff" on public.staff
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- ---------- Game data ----------
-- Every piece of game data is a small JSON document at a path like
-- players/<user id>, chat/<user id>, reports/<user id>, usernames/<name>, mod/state.
create table if not exists public.docs (
  path       text primary key check (path ~ '^[a-z]+/[A-Za-z0-9_.-]{1,128}$'),
  coll       text not null default '',
  doc_id     text not null default '',
  data       jsonb not null default '{}'::jsonb,
  version    bigint not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists docs_coll_idx on public.docs (coll);
alter table public.docs enable row level security;
alter table public.docs replica identity full;

-- Is this player currently suspended? (reads mod/state)
create or replace function public.is_restricted(uid text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare s jsonb; sus jsonb; nowms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select data into s from public.docs where path = 'mod/state';
  if s is null then return false; end if;
  sus := s->'suspended'->uid;
  if sus is not null and (sus->'until' is null or jsonb_typeof(sus->'until') = 'null' or (sus->>'until')::bigint > nowms) then return true; end if;
  return false;
end $$;

-- Is this player muted or banned from chat? (reads mod/state)
create or replace function public.is_muted(uid text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare s jsonb; m jsonb; nowms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select data into s from public.docs where path = 'mod/state';
  if s is null then return false; end if;
  if s->'banned' ? uid then return true; end if;
  m := s->'muted'->uid;
  if m is null or jsonb_typeof(m) <> 'object' then return false; end if;
  return coalesce((m->>'until')::bigint, 0) > nowms;
end $$;

create or replace function public.newest_msg(d jsonb) returns bigint
language sql immutable as $$
  select coalesce(max((m->>'ts')::bigint), 0) from jsonb_array_elements(coalesce(d->'msgs','[]'::jsonb)) m;
$$;

-- Fills in bookkeeping columns and enforces server-side rules the browser can't be trusted with.
create or replace function public.docs_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare old_bloks numeric; new_bloks numeric; staff boolean := coalesce(public.is_staff(), false) or auth.uid() is null; me text := auth.uid()::text;
begin
  new.coll := split_part(new.path, '/', 1);
  new.doc_id := split_part(new.path, '/', 2);
  if new.coll not in ('players','usernames','chat','mod','reports','projects') then
    raise exception 'Unknown collection %', new.coll using errcode = '42501';
  end if;
  if pg_column_size(new.data) > 1048576 then
    raise exception 'Document too large' using errcode = '54000';
  end if;
  if tg_op = 'UPDATE' then new.version := old.version + 1; end if;
  new.updated_at := now();
  new.updated_by := auth.uid();

  if not staff then
    -- Bloks can only go up by a believable amount per save.
    if new.coll = 'players' then
      new_bloks := coalesce((new.data->>'bloks')::numeric, 0);
      if tg_op = 'UPDATE' then old_bloks := coalesce((old.data->>'bloks')::numeric, 0); else old_bloks := 0; end if;
      if new_bloks < 0 or new_bloks > old_bloks + 1000 then
        raise exception 'Bloks change not allowed' using errcode = '42501';
      end if;
    end if;
    -- Suspended, banned or muted players can't chat.
    if new.coll = 'chat' and (public.is_restricted(me) or public.is_muted(me)) then
      if public.newest_msg(new.data) > (case when tg_op = 'UPDATE' then public.newest_msg(old.data) else 0 end) then
        raise exception 'You can''t chat right now' using errcode = '42501';
      end if;
    end if;
    -- Chat keeps the latest 25 messages of up to 200 characters.
    if new.coll = 'chat' then
      if jsonb_array_length(coalesce(new.data->'msgs','[]'::jsonb)) > 25 then
        raise exception 'Too many messages' using errcode = '42501';
      end if;
      if exists (select 1 from jsonb_array_elements(coalesce(new.data->'msgs','[]'::jsonb)) m where length(m->>'t') > 200) then
        raise exception 'Message too long' using errcode = '42501';
      end if;
    end if;
    -- One appeal at a time per player.
    if new.coll = 'reports' and (select count(*) from jsonb_array_elements(coalesce(new.data->'items','[]'::jsonb)) i where i->>'kind' = 'appeal') > 1 then
      raise exception 'Only one appeal at a time' using errcode = '42501';
    end if;
    if new.coll = 'reports' and jsonb_array_length(coalesce(new.data->'items','[]'::jsonb)) > 30 then
      raise exception 'Too many reports' using errcode = '42501';
    end if;
    -- Team projects: teammates can edit the project, but only the owner can change who is on the team.
    if new.coll = 'projects' then
      if tg_op = 'INSERT' and new.data->>'owner' is distinct from me then
        raise exception 'You can only create your own projects' using errcode = '42501';
      end if;
      if tg_op = 'UPDATE' and old.data->>'owner' is distinct from me then
        if new.data->>'owner' is distinct from old.data->>'owner' then
          raise exception 'Only the owner can change the owner' using errcode = '42501';
        end if;
        -- A teammate may only remove themselves from the team.
        if not (new.data->'editors' = old.data->'editors' or new.data->'editors' = (old.data->'editors') - me) then
          raise exception 'Only the owner can change the team' using errcode = '42501';
        end if;
      end if;
      if jsonb_typeof(coalesce(new.data->'editors','{}'::jsonb)) <> 'object' or (select count(*) from jsonb_object_keys(coalesce(new.data->'editors','{}'::jsonb))) > 8 then
        raise exception 'A team can have up to 8 builders' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists docs_before_write on public.docs;
create trigger docs_before_write before insert or update on public.docs
  for each row execute function public.docs_before_write();

-- ---------- Who can read and write what ----------
drop policy if exists "read docs" on public.docs;
create policy "read docs" on public.docs for select to authenticated using (
  coll in ('players','usernames','chat','mod')
  or (coll = 'reports' and (doc_id = auth.uid()::text or public.is_staff()))
  or (coll = 'projects' and (data->>'owner' = auth.uid()::text or coalesce(data->'editors','{}'::jsonb) ? auth.uid()::text or public.is_staff()))
);

drop policy if exists "create docs" on public.docs;
create policy "create docs" on public.docs for insert to authenticated with check (
  public.is_staff()
  or (coll in ('players','chat','reports') and doc_id = auth.uid()::text)
  or (coll = 'usernames' and data->>'owner' = auth.uid()::text)
  or (coll = 'projects' and data->>'owner' = auth.uid()::text)
);

drop policy if exists "change docs" on public.docs;
create policy "change docs" on public.docs for update to authenticated using (
  public.is_staff()
  or (coll in ('players','chat','reports') and doc_id = auth.uid()::text)
  or (coll = 'usernames' and data->>'owner' = auth.uid()::text)
  or (coll = 'projects' and (data->>'owner' = auth.uid()::text or coalesce(data->'editors','{}'::jsonb) ? auth.uid()::text))
) with check (
  public.is_staff()
  or (coll in ('players','chat','reports') and doc_id = auth.uid()::text)
  or (coll = 'usernames' and data->>'owner' = auth.uid()::text)
  or (coll = 'projects')
);

drop policy if exists "delete docs" on public.docs;
create policy "delete docs" on public.docs for delete to authenticated using (
  public.is_staff()
  or (coll in ('players','chat','reports') and doc_id = auth.uid()::text)
  or (coll = 'usernames' and data->>'owner' = auth.uid()::text)
  or (coll = 'projects' and data->>'owner' = auth.uid()::text)
);

-- Lets a teammate remove themselves from a team project.
create or replace function public.leave_project(p text) returns void
language sql security definer set search_path = public as $$
  update public.docs set data = jsonb_set(data, '{editors}', coalesce(data->'editors','{}'::jsonb) - auth.uid()::text)
  where path = p and coll = 'projects' and coalesce(data->'editors','{}'::jsonb) ? auth.uid()::text;
$$;
grant execute on function public.leave_project(text) to authenticated;

-- ---------- Two-factor sign-in ----------
-- Players who turned on two-factor sign-in must have used their code (aal2) to read or change anything.
-- The check runs as a trusted function because players aren't allowed to read the authenticator list directly.
create or replace function public.aal_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified');
$$;
grant execute on function public.aal_ok() to authenticated;
drop policy if exists "two factor when enabled" on public.docs;
create policy "two factor when enabled" on public.docs as restrictive for all to authenticated
  using (public.aal_ok()) with check (public.aal_ok());

grant select, insert, update, delete on public.docs to authenticated;
grant select, insert, update, delete on public.staff to authenticated;
grant execute on function public.is_staff(), public.is_owner() to authenticated;

-- ---------- Live updates ----------
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;

-- =====================================================================
-- AFTER you have signed up on your site, make yourself the owner.
-- Replace the email below with yours, then run just this line:
--
--   insert into public.staff (user_id, role)
--   select id, 'owner' from auth.users where email = 'you@example.com'
--   on conflict (user_id) do update set role = 'owner';
-- =====================================================================
