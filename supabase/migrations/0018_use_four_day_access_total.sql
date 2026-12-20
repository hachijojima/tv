-- Count the current JST date and the previous three dates.
-- Existing daily counts and the access-recording function remain valid.
create or replace function public.access_total() returns bigint
language sql stable security definer set search_path=public as $$
  select coalesce(sum(count), 0)::bigint
  from public.daily_access
  where day between ((now() at time zone 'Asia/Tokyo')::date - 3)
    and (now() at time zone 'Asia/Tokyo')::date
$$;
