-- Step 5: several destinations per post, no-container (flatbed) posts, route matches.
-- A truck owner in Dar es Salaam can say "going to Rwanda, Bukavu or Goma" in one post,
-- a cargo owner can ask for a flatbed with no container, and both sides see who matches.

-- 1. Destinations. to_places holds 1..3 place codes; to_place stays equal to the first one.
alter table public.posts add column to_places text[];
update public.posts set to_places = array[to_place];
alter table public.posts alter column to_places set not null;
alter table public.posts add constraint posts_to_places_check
  check (cardinality(to_places) between 1 and 3
         and to_place = to_places[1]
         and not (from_place = any (to_places)));
create index posts_to_places on public.posts using gin (to_places);

-- 2. No container. container_state 'none' means loose cargo or a flatbed truck:
--    then sizes is empty and shipping_lines is {NONE}.
alter table public.posts drop constraint posts_container_state_check;
alter table public.posts drop constraint posts_sizes_check;
alter table public.posts add constraint posts_container_state_check
  check (container_state in ('empty', 'loaded', 'none'));
alter table public.posts add constraint posts_sizes_check
  check (sizes <@ array['20ft', '40ft'] and (
    (container_state = 'none' and cardinality(sizes) = 0 and shipping_lines = array['NONE'])
    or (container_state <> 'none' and cardinality(sizes) between 1 and 2)));

-- 3. When the owner last looked at the matches for a post.
alter table public.posts add column matches_seen_at timestamptz not null default now();

-- 4. Board view gains the destination list (appended, so existing readers keep working).
create or replace view public.board_posts as
  select p.id, p.kind, p.from_place, p.to_place, p.shipping_lines, p.sizes,
         p.container_state, p.trucks_count, p.available_on, p.note,
         p.created_at, p.expires_at, p.owner_id,
         pp.full_name as owner_name, pp.company as owner_company, pp.role as owner_role,
         p.to_places
  from public.posts p
  join public.public_profiles pp on pp.id = p.owner_id
  where p.status = 'active' and p.expires_at > now();

-- 5. create_post takes a list of destinations and normalises no-container posts.
drop function public.create_post(text, text, text, text[], text[], text, int, date, text);
create function public.create_post(
  p_kind text, p_from text, p_to text[], p_lines text[], p_sizes text[],
  p_state text, p_trucks int, p_date date, p_note text
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  new_id uuid;
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_lines text[] := p_lines;
  v_sizes text[] := p_sizes;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = uid and status = 'active') then
    raise exception 'profile required' using errcode = '28000';
  end if;
  if p_to is null or cardinality(p_to) not between 1 and 3 then
    raise exception 'bad destinations' using errcode = '22023';
  end if;
  if (select count(distinct x) from unnest(p_to) x) <> cardinality(p_to) then
    raise exception 'duplicate destination' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_to) x where not exists (select 1 from public.places where code = x)) then
    raise exception 'unknown place' using errcode = '23503';
  end if;
  if p_date < current_date - 1 or p_date > current_date + 60 then
    raise exception 'date out of range' using errcode = '22023';
  end if;
  if p_state = 'none' then
    v_lines := array['NONE'];
    v_sizes := '{}';
  end if;
  if (select count(*) from public.posts
       where owner_id = uid and status = 'active' and expires_at > now()) >= 3 then
    raise exception 'too many active posts' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.posts
              where owner_id = uid and kind = p_kind and from_place = p_from and to_places = p_to
                and sizes = v_sizes and created_at > now() - interval '24 hours'
                and status = 'active') then
    raise exception 'duplicate post' using errcode = 'P0002';
  end if;
  if not public.check_rate_limit('user:' || uid, 'post_create', 5, interval '24 hours') then
    raise exception 'rate limited' using errcode = 'P0003';
  end if;

  insert into public.posts (owner_id, kind, from_place, to_place, to_places, shipping_lines, sizes,
                            container_state, trucks_count, available_on, note)
  values (uid, p_kind, p_from, p_to[1], p_to, v_lines, v_sizes, p_state, p_trucks, p_date, clean_note)
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.create_post(text, text, text[], text[], text[], text, int, date, text) from public, anon;
grant execute on function public.create_post(text, text, text[], text[], text[], text, int, date, text) to authenticated;

-- 6. Matches: live posts of the other kind, same origin, a shared destination,
--    available within a week of this post's date. Closest date first.
--    Reads only board_posts, so it is safe for anonymous visitors.
create function public.match_posts(p_post_id uuid, p_limit int default 10)
returns setof public.board_posts
language sql stable
as $$
  select m.*
  from public.board_posts s
  join public.board_posts m
    on m.kind <> s.kind
   and m.owner_id <> s.owner_id
   and m.from_place = s.from_place
   and m.to_places && s.to_places
   and m.available_on between s.available_on - 7 and s.available_on + 7
  where s.id = p_post_id
  order by abs(m.available_on - s.available_on), m.created_at desc
  limit p_limit;
$$;
grant execute on function public.match_posts(uuid, int) to anon, authenticated;

-- 7. My posts with match counts, for the member's own page and the header badge.
create function public.my_posts()
returns table (
  id uuid, kind text, from_place text, to_places text[], shipping_lines text[], sizes text[],
  container_state text, trucks_count int, available_on date, note text, status text,
  created_at timestamptz, expires_at timestamptz, match_count int, new_match_count int
)
language sql stable
as $$
  select p.id, p.kind, p.from_place, p.to_places, p.shipping_lines, p.sizes,
         p.container_state, p.trucks_count, p.available_on, p.note,
         case when p.status = 'active' and p.expires_at <= now() then 'expired' else p.status end,
         p.created_at, p.expires_at,
         (select count(*) from public.match_posts(p.id, 1000))::int,
         (select count(*) from public.match_posts(p.id, 1000) m where m.created_at > p.matches_seen_at)::int
  from public.posts p
  where p.owner_id = auth.uid()
  order by (p.status = 'active' and p.expires_at > now()) desc, p.created_at desc;
$$;
revoke all on function public.my_posts() from public, anon;
grant execute on function public.my_posts() to authenticated;

create function public.my_new_matches()
returns int
language sql stable
as $$
  select coalesce(sum(new_match_count), 0)::int from public.my_posts() where status = 'active';
$$;
revoke all on function public.my_new_matches() from public, anon;
grant execute on function public.my_new_matches() to authenticated;

-- The owner opened the matches: nothing is "new" any more. Column grants forbid a direct update.
create function public.mark_matches_seen(p_post_id uuid)
returns void
language sql security definer set search_path = public
as $$
  update public.posts set matches_seen_at = now()
   where id = p_post_id and owner_id = auth.uid();
$$;
revoke all on function public.mark_matches_seen(uuid) from public, anon;
grant execute on function public.mark_matches_seen(uuid) to authenticated;
