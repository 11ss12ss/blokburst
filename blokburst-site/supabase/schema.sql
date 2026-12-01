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
declare s jsonb; m jsonb; a jsonb; nowms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select data into s from public.docs where path = 'mod/state';
  -- AutoMod: paused for strikes, or muted after several reports
  select data->'am' into a from public.docs where path = 'players/' || uid;
  if coalesce((a->>'until')::numeric, 0) > nowms then return true; end if;
  if coalesce(s->'auto'->>'on', 'true') <> 'false' then
    select data->'muted'->uid into a from public.docs where path = 'mod/auto';
    if coalesce((a->>'until')::numeric, 0) > nowms then return true; end if;
  end if;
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
  if new.coll not in ('players','usernames','chat','mod','reports','projects','dm','sec') then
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
    -- Display name must be a real username (3-16 of A-Z a-z 0-9 _) that this player has registered.
    -- Stops impersonation and overlong or junk names from a tampered client, whatever the browser allows.
    if new.coll = 'players' and (new.data ? 'username') then
      if new.data->>'username' !~ '^[A-Za-z0-9_]{3,16}$' then
        raise exception 'Invalid username' using errcode = '22023';
      end if;
      if tg_op = 'INSERT' or new.data->>'username' is distinct from old.data->>'username' then
        if not exists (select 1 from public.docs u where u.path = 'usernames/' || lower(new.data->>'username') and u.data->>'owner' = me) then
          raise exception 'That username is not registered to you' using errcode = '42501';
        end if;
      end if;
    end if;
    if new.coll = 'usernames' and new.doc_id !~ '^[a-z0-9_]{3,16}$' then
      raise exception 'Invalid username' using errcode = '22023';
    end if;
    -- Suspended, banned or muted players can't chat.
    if new.coll = 'chat' and (public.is_restricted(me) or public.is_muted(me)) then
      if public.newest_msg(new.data) > (case when tg_op = 'UPDATE' then public.newest_msg(old.data) else 0 end) then
        raise exception 'You can''t chat right now' using errcode = '42501';
      end if;
    end if;
    -- AutoMod: refuse new chat messages that break the filter rules.
    if new.coll = 'chat' then
      if exists (select 1 from jsonb_array_elements(coalesce(new.data->'msgs','[]'::jsonb)) m
                 where coalesce((m->>'ts')::bigint, 0) > (case when tg_op = 'UPDATE' then public.newest_msg(old.data) else 0 end)
                   and public.text_violation(m->>'t') is not null) then
        raise exception 'AutoMod blocked that message' using errcode = '42501';
      end if;
    end if;
    -- AutoMod: a chat pause can't be shortened by the player.
    if new.coll = 'players' and tg_op = 'UPDATE'
       and coalesce((old.data->'am'->>'until')::numeric, 0) > (extract(epoch from now()) * 1000)
       and coalesce((new.data->'am'->>'until')::numeric, 0) < coalesce((old.data->'am'->>'until')::numeric, 0) then
      new.data := jsonb_set(new.data, '{am}', old.data->'am');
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
    -- Private messages: friends only, never edit or remove the other person's messages, and the usual filters.
    if new.coll = 'dm' then
      perform public.dm_check(new.doc_id, new.data, case when tg_op = 'UPDATE' then old.data else null end, me);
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

-- ---------- AutoMod ----------
-- The same word list the game uses. Normal players' messages are already cleaned in the game, so anything
-- that still breaks these rules came from someone getting around the game, and is refused.
create or replace function public.bb_norm(t text) returns text language sql immutable as $$
  select regexp_replace(translate(lower(coalesce(t,'')), '01!|34@5$7+8962(<€', 'oiiieaasstbggzcce'), '[^a-z]', '', 'g');
$$;
create or replace function public.bb_collapse(t text) returns text language sql immutable as $$
  select regexp_replace(t, '(.)\1+', '\1', 'g');
$$;
create or replace function public.text_violation(t text) returns text
language plpgsql stable security definer set search_path = public as $$
declare w text; n text; c text; extra text[];
  roots text[] := array['arsehole','ashole','biatch','bitch','blowjob','boner','bulshit','cunt','dickhead','dildo','dumbas','erection','fagot','fck','fuck','fuk','handjob','hentai','jackas','kilyourself','molest','motherf','niga','niger','penis','phuck','porn','pusy','retard','shit','slut','vagina','wanker','whore'];
  exact text[] := array['arse','ass','bastard','bollocks','boob','boobs','cocaine','cock','cocks','crap','cum','dammit','damn','damnit','dick','dicks','douche','fag','fags','fml','gtfo','hitler','hoe','hoes','horny','jizz','kkk','kys','lmfao','meth','milf','naked','nazi','nazis','nude','nudes','omfg','orgasm','pedo','piss','pissed','prick','rape','raped','rapist','sex','sexting','sexy','simp','stfu','thot','tit','tits','titty','twat','wank','weed','wtf'];
begin
  if t ~* '(https?://|www\.)' or t ~* '[a-z0-9_-]+\.(com|net|org|gg|io|xyz|ru|co|me|tv|app|link|ly)([^a-z0-9_#]|$)'
     or t ~ '[A-Za-z0-9_.+-]+@[A-Za-z0-9_-]+\.[A-Za-z0-9_.]+' or t ~ '([0-9][ ().-]*){7,}'
     or t ~* '(^|[^a-z0-9_#])(discord|snap|snapchat|insta|instagram|tiktok|whatsapp|telegram)([^a-z0-9_#]|$)' then
    return 'personal info';
  end if;
  select array(select public.bb_norm(x) from jsonb_array_elements_text(coalesce((select data->'words' from public.docs where path = 'mod/state'), '[]'::jsonb)) x)
    into extra;
  for w in select regexp_split_to_table(t, '\s+') loop
    n := public.bb_norm(w);
    continue when n = '';
    c := public.bb_collapse(n);
    if exists (select 1 from unnest(roots) r where position(r in c) > 0) or n = any(exact) or c = any(exact)
       or exists (select 1 from unnest(extra) e where length(e) >= 2 and (case when length(e) >= 4 then position(e in n) > 0 or position(public.bb_collapse(e) in c) > 0 else n = e or c = public.bb_collapse(e) end)) then
      return 'language';
    end if;
  end loop;
  return null;
end $$;

-- Hides experiences and mutes players once enough different players report them. Results go to mod/auto,
-- which everyone can read and only moderators (and this function) can change.
create or replace function public.automod_sweep() returns void
language plpgsql security definer set search_path = public as $$
declare cfg jsonb; prev jsonb; hidden jsonb; muted jsonb; cleared jsonb; logs jsonb; th int; r record;
  nowms bigint := (extract(epoch from now()) * 1000)::bigint; changed boolean := false; k text;
begin
  select coalesce(data->'auto', '{}'::jsonb) into cfg from public.docs where path = 'mod/state';
  cfg := coalesce(cfg, '{}'::jsonb);
  if cfg->>'on' = 'false' then return; end if;
  th := least(greatest(coalesce((cfg->>'reports')::int, 3), 2), 20);
  select data into prev from public.docs where path = 'mod/auto';
  prev := coalesce(prev, '{}'::jsonb);
  hidden := coalesce(prev->'hidden', '{}'::jsonb); muted := coalesce(prev->'muted', '{}'::jsonb);
  cleared := coalesce(prev->'cleared', '{}'::jsonb); logs := coalesce(prev->'log', '[]'::jsonb);
  for k in select key from jsonb_each(muted) where coalesce((value->>'until')::numeric, 0) <= nowms loop
    muted := muted - k; changed := true;
  end loop;
  if coalesce(cfg->>'hide', 'true') <> 'false' then
    for r in
      select i->>'worldId' as id, max(i->>'uid') as uid, max(i->>'username') as uname, max(i->>'title') as title, count(distinct d.doc_id) as n
      from public.docs d, jsonb_array_elements(coalesce(d.data->'items', '[]'::jsonb)) i
      where d.coll = 'reports' and i->>'kind' = 'world' and coalesce(i->>'worldId', '') <> '' and d.doc_id <> coalesce(i->>'uid', '')
        and coalesce((i->>'at')::numeric, 0) > nowms - 7 * 86400000
        and coalesce((i->>'at')::numeric, 0) > coalesce((cleared->>('w:' || (i->>'worldId')))::numeric, 0)
      group by i->>'worldId' having count(distinct d.doc_id) >= th
    loop
      continue when hidden ? r.id;
      hidden := hidden || jsonb_build_object(r.id, jsonb_build_object('title', left(coalesce(r.title, 'Untitled'), 60), 'uid', r.uid, 'username', coalesce(r.uname, 'player'), 'n', r.n, 'at', nowms));
      logs := jsonb_build_array(jsonb_build_object('at', nowms, 'target', r.uid, 'text', 'hid “' || left(coalesce(r.title, 'Untitled'), 60) || '” by @' || coalesce(r.uname, 'player') || ' after ' || r.n || ' reports')) || logs;
      changed := true;
    end loop;
  end if;
  if coalesce(cfg->>'mute', 'true') <> 'false' then
    for r in
      select i->>'uid' as id, max(i->>'username') as uname, count(distinct d.doc_id) as n
      from public.docs d, jsonb_array_elements(coalesce(d.data->'items', '[]'::jsonb)) i
      where d.coll = 'reports' and i->>'kind' in ('message','player','comment','post','dm','voice') and coalesce(i->>'uid', '') <> '' and d.doc_id <> i->>'uid'
        and coalesce((i->>'at')::numeric, 0) > nowms - 86400000
        and coalesce((i->>'at')::numeric, 0) > coalesce((cleared->>('u:' || (i->>'uid')))::numeric, 0)
      group by i->>'uid' having count(distinct d.doc_id) >= th
    loop
      continue when muted ? r.id or exists (select 1 from public.staff s where s.user_id::text = r.id);
      muted := muted || jsonb_build_object(r.id, jsonb_build_object('username', coalesce(r.uname, 'player'), 'until', nowms + 1800000, 'n', r.n, 'at', nowms));
      logs := jsonb_build_array(jsonb_build_object('at', nowms, 'target', r.id, 'text', 'muted @' || coalesce(r.uname, 'player') || ' for 30 minutes after ' || r.n || ' reports')) || logs;
      changed := true;
    end loop;
  end if;
  if not changed then return; end if;
  logs := coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements(logs) x limit 100) t), '[]'::jsonb);
  insert into public.docs (path, data) values ('mod/auto', jsonb_build_object('hidden', hidden, 'muted', muted, 'cleared', cleared, 'log', logs))
  on conflict (path) do update set data = excluded.data;
end $$;
revoke execute on function public.automod_sweep() from public, anon, authenticated;

create or replace function public.docs_after_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.coll = 'reports' then perform public.automod_sweep(); end if;
  return null;
end $$;
drop trigger if exists docs_after_report on public.docs;
create trigger docs_after_report after insert or update on public.docs
  for each row when (new.coll = 'reports') execute function public.docs_after_report();

-- ---------- Private messages ----------
-- dm/<first id>_<second id> (ids sorted). Only those two players can read or write it; moderators can read it for reports.
create or replace function public.dm_member(doc text) returns boolean language sql stable as $$
  select auth.uid() is not null and (split_part(doc, '_', 1) = auth.uid()::text or split_part(doc, '_', 2) = auth.uid()::text);
$$;
create or replace function public.dm_check(doc text, d jsonb, prev jsonb, me text) returns void
language plpgsql stable security definer set search_path = public as $$
declare a text := split_part(doc, '_', 1); b text := split_part(doc, '_', 2); other text; msgs jsonb := coalesce(d->'msgs', '[]'::jsonb);
  nowms bigint := (extract(epoch from now()) * 1000)::bigint; oldest bigint; n int;
begin
  if a = '' or b = '' or a >= b or me not in (a, b) or d->>'a' is distinct from a or d->>'b' is distinct from b then
    raise exception 'Not your conversation' using errcode = '42501';
  end if;
  other := case when me = a then b else a end;
  if jsonb_typeof(msgs) <> 'array' or jsonb_array_length(msgs) > 100 then
    raise exception 'Too many messages' using errcode = '42501';
  end if;
  -- Messages already sent can't be changed or removed (only the oldest drop off once there are 100).
  if prev is not null then
    -- Older messages may only drop off when the conversation is full.
    oldest := 0;
    if jsonb_array_length(msgs) >= 100 then select min((m->>'ts')::bigint) into oldest from jsonb_array_elements(msgs) m; end if;
    if exists (select 1 from jsonb_array_elements(coalesce(prev->'msgs','[]'::jsonb)) o
               where (o->>'ts')::bigint >= coalesce(oldest, 0)
                 and not exists (select 1 from jsonb_array_elements(msgs) m where m->>'id' = o->>'id' and m->>'t' = o->>'t' and m->>'f' = o->>'f')) then
      raise exception 'Messages can''t be changed' using errcode = '42501';
    end if;
  end if;
  -- Anything new must be from you, recent, short, and pass the filter.
  select count(*) into n from jsonb_array_elements(msgs) m
    where not exists (select 1 from jsonb_array_elements(coalesce(prev->'msgs','[]'::jsonb)) o where o->>'id' = m->>'id');
  if n = 0 then return; end if;
  if n > 5 then raise exception 'Too many messages at once' using errcode = '42501'; end if;
  if exists (select 1 from jsonb_array_elements(msgs) m
             where not exists (select 1 from jsonb_array_elements(coalesce(prev->'msgs','[]'::jsonb)) o where o->>'id' = m->>'id')
               and (m->>'f' is distinct from me or length(coalesce(m->>'t','')) not between 1 and 500
                    or coalesce((m->>'ts')::bigint, 0) not between nowms - 120000 and nowms + 120000)) then
    raise exception 'Message not allowed' using errcode = '42501';
  end if;
  if exists (select 1 from jsonb_array_elements(msgs) m
             where not exists (select 1 from jsonb_array_elements(coalesce(prev->'msgs','[]'::jsonb)) o where o->>'id' = m->>'id')
               and public.text_violation(m->>'t') is not null) then
    raise exception 'AutoMod blocked that message' using errcode = '42501';
  end if;
  if public.is_restricted(me) or public.is_muted(me) then
    raise exception 'You can''t chat right now' using errcode = '42501';
  end if;
  if not exists (select 1 from public.docs p, public.docs q
                 where p.path = 'players/' || me and q.path = 'players/' || other
                   and p.data->'friends'->>other = 'ok' and q.data->'friends'->>me = 'ok') then
    raise exception 'You can only message friends' using errcode = '42501';
  end if;
  if exists (select 1 from public.docs q where q.path = 'players/' || other and coalesce(q.data->'blocked','[]'::jsonb) ? me) then
    raise exception 'This player blocked you' using errcode = '42501';
  end if;
end $$;

-- ---------- Public welcome page ----------
-- Visitors who aren't logged in can't read any game data. This returns only what the welcome page shows:
-- a few public games (title, creator, genre, picture, counts) and three totals. Nothing private.
create or replace function public.public_showcase() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st jsonb; au jsonb; rv jsonb; nowms bigint := (extract(epoch from now()) * 1000)::bigint; out jsonb;
begin
  select data into st from public.docs where path = 'mod/state'; st := coalesce(st, '{}'::jsonb);
  select data into au from public.docs where path = 'mod/auto'; au := coalesce(au, '{}'::jsonb);
  rv := coalesce(st->'review', '{}'::jsonb);
  with pl as (
    select doc_id as pid, data from public.docs
    where coll = 'players' and not (coalesce(st->'suspended', '{}'::jsonb) ? doc_id)
  ), w as (
    select pl.pid, left(coalesce(pl.data->>'username', 'player'), 16) as creator, x
    from pl, jsonb_array_elements(case when jsonb_typeof(pl.data->'worlds') = 'array' then pl.data->'worlds' else '[]'::jsonb end) x
    where jsonb_typeof(x) = 'object' and coalesce(x->>'id', '') <> ''
  ), pub as (
    select * from w
    where coalesce(x->>'vis', 'public') not in ('unlisted', 'private')
      and not (coalesce(au->'hidden', '{}'::jsonb) ? (x->>'id') and coalesce(st->'auto'->>'on', 'true') <> 'false')
      and not (coalesce(rv->>'on', 'false') = 'true' and not (coalesce(st->'approved', '{}'::jsonb) ? (x->>'id'))
               and not (coalesce(st->'staff', '{}'::jsonb) ? pid) and coalesce((x->>'created')::numeric, 0) >= coalesce((rv->>'since')::numeric, 0))
      and public.text_violation(coalesce(x->>'title', '')) is null
  ), likes as (
    select v.key as id, count(*) as n from pl, jsonb_each(case when jsonb_typeof(pl.data->'votes') = 'object' then pl.data->'votes' else '{}'::jsonb end) v
    where v.value = '1'::jsonb group by v.key
  ), plays as (
    select r.key as id, count(*) as n from pl, jsonb_each(case when jsonb_typeof(pl.data->'records') = 'object' then pl.data->'records' else '{}'::jsonb end) r
    where jsonb_typeof(r.value) = 'object' and coalesce((r.value->>'plays')::numeric, 0) > 0 group by r.key
  ), ranked as (
    select pub.x->>'id' as id, left(coalesce(pub.x->>'title', 'Untitled'), 40) as title, pub.creator,
      coalesce(nullif(left(pub.x->>'genre', 20), ''), 'Other') as genre,
      case when left(coalesce(pub.x->>'thumb', ''), 23) = 'data:image/jpeg;base64,' and length(pub.x->>'thumb') < 60000 then pub.x->>'thumb' end as thumb,
      coalesce(l.n, 0) as likes, coalesce(p.n, 0) as players, coalesce((pub.x->>'updated')::numeric, (pub.x->>'created')::numeric, 0) as upd
    from pub left join likes l on l.id = pub.x->>'id' left join plays p on p.id = pub.x->>'id'
  )
  select jsonb_build_object(
    'players', (select count(*) from pl),
    'online', (select count(*) from pl where coalesce(pl.data->'presence'->>'mode', 'online') <> 'invisible'
                 and coalesce((pl.data->'presence'->>'seen')::numeric, 0) > nowms - 240000),
    'games_total', (select count(*) from pub),
    'games', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'creator', creator, 'genre', genre, 'thumb', thumb, 'likes', likes, 'players', players))
                       from (select * from ranked order by players desc, likes desc, upd desc limit 8) t), '[]'::jsonb))
  into out;
  return out;
exception when others then
  return jsonb_build_object('players', 0, 'online', 0, 'games_total', 0, 'games', '[]'::jsonb);
end $$;
grant execute on function public.public_showcase() to anon, authenticated;

-- ---------- Party voice chat ----------
-- Voice connection details travel on a private live channel named voice:<leader id>:<party id>.
-- Only the leader and players who accepted that party's invite may join it.
create or replace function public.voice_ok(topic text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare parts text[]; leader text; pid text; me text := auth.uid()::text; l jsonb; m jsonb;
begin
  if me is null or topic !~ '^voice:[0-9a-fA-F-]{36}:[a-z0-9]{6,24}$' then return false; end if;
  parts := string_to_array(topic, ':'); leader := parts[2]; pid := parts[3];
  if public.is_restricted(me) or public.is_muted(me) then return false; end if;
  select data into l from public.docs where path = 'players/' || leader;
  if l is null or l->'party'->>'id' is distinct from pid then return false; end if;
  if me = leader then return true; end if;
  if not (coalesce(l->'party'->'inv', '{}'::jsonb) ? me) then return false; end if;
  select data into m from public.docs where path = 'players/' || me;
  return coalesce(m->'partyOf'->>'l' = leader and m->'partyOf'->>'id' = pid, false);
end $$;
grant execute on function public.voice_ok(text) to authenticated;

do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'realtime' and table_name = 'messages') then
    execute 'drop policy if exists "party voice read" on realtime.messages';
    execute 'create policy "party voice read" on realtime.messages for select to authenticated using (realtime.topic() like ''voice:%'' and public.voice_ok(realtime.topic()))';
    execute 'drop policy if exists "party voice send" on realtime.messages';
    execute 'create policy "party voice send" on realtime.messages for insert to authenticated with check (realtime.topic() like ''voice:%'' and public.voice_ok(realtime.topic()))';
  end if;
end $$;

-- ---------- Security event log ----------
-- Honeypot trips and other security signals land here. Only this function writes it (it runs with
-- elevated rights); regular players can't read or write it, but moderators can read it.
create or replace function public.log_security_event(p_kind text, p_detail text) returns void
language plpgsql security definer set search_path = public as $$
declare cur jsonb; arr jsonb; recent int; nowms bigint := (extract(epoch from now()) * 1000)::bigint; ev jsonb;
begin
  if p_kind not in ('honeypot', 'bad_signup', 'rate', 'other') then return; end if;
  select data into cur from public.docs where path = 'sec/events';
  arr := coalesce(cur->'events', '[]'::jsonb);
  select count(*) into recent from jsonb_array_elements(arr) e where coalesce((e->>'at')::bigint, 0) > nowms - 60000;
  if recent >= 30 then return; end if;
  ev := jsonb_build_object('at', nowms, 'kind', p_kind,
        'detail', left(regexp_replace(coalesce(p_detail, ''), '[[:cntrl:]]', ' ', 'g'), 120));
  arr := jsonb_build_array(ev) || arr;
  arr := coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements(arr) x limit 200) t), '[]'::jsonb);
  insert into public.docs (path, data) values ('sec/events', jsonb_build_object('events', arr, 'updated', nowms))
    on conflict (path) do update set data = excluded.data;
end $$;
grant execute on function public.log_security_event(text, text) to anon, authenticated;

-- ---------- Who can read and write what ----------
drop policy if exists "read docs" on public.docs;
create policy "read docs" on public.docs for select to authenticated using (
  coll in ('players','usernames','chat','mod')
  or (coll = 'sec' and public.is_staff())
  or (coll = 'dm' and (public.dm_member(doc_id) or public.is_staff()))
  or (coll = 'reports' and (doc_id = auth.uid()::text or public.is_staff()))
  or (coll = 'projects' and (data->>'owner' = auth.uid()::text or coalesce(data->'editors','{}'::jsonb) ? auth.uid()::text or public.is_staff()))
);

drop policy if exists "create docs" on public.docs;
create policy "create docs" on public.docs for insert to authenticated with check (
  public.is_staff()
  or (coll in ('players','chat','reports') and doc_id = auth.uid()::text)
  or (coll = 'usernames' and data->>'owner' = auth.uid()::text)
  or (coll = 'projects' and data->>'owner' = auth.uid()::text)
  or (coll = 'dm' and public.dm_member(doc_id))
);

drop policy if exists "change docs" on public.docs;
create policy "change docs" on public.docs for update to authenticated using (
  public.is_staff()
  or (coll in ('players','chat','reports') and doc_id = auth.uid()::text)
  or (coll = 'usernames' and data->>'owner' = auth.uid()::text)
  or (coll = 'projects' and (data->>'owner' = auth.uid()::text or coalesce(data->'editors','{}'::jsonb) ? auth.uid()::text))
  or (coll = 'dm' and public.dm_member(doc_id))
) with check (
  public.is_staff()
  or (coll in ('players','chat','reports') and doc_id = auth.uid()::text)
  or (coll = 'usernames' and data->>'owner' = auth.uid()::text)
  or (coll = 'projects')
  or (coll = 'dm' and public.dm_member(doc_id))
);

drop policy if exists "delete docs" on public.docs;
create policy "delete docs" on public.docs for delete to authenticated using (
  public.is_staff()
  or (coll in ('players','chat','reports') and doc_id = auth.uid()::text)
  or (coll = 'usernames' and data->>'owner' = auth.uid()::text)
  or (coll = 'projects' and data->>'owner' = auth.uid()::text)
  or (coll = 'dm' and public.dm_member(doc_id))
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
