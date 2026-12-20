-- Count the current JST date and the previous two dates.
create or replace function public.access_total() returns bigint
language sql stable security definer set search_path=public as $$
  select coalesce(sum(count), 0)::bigint
  from public.daily_access
  where day between ((now() at time zone 'Asia/Tokyo')::date - 2)
    and (now() at time zone 'Asia/Tokyo')::date
$$;
