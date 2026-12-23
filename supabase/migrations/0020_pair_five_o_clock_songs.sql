-- VOCAL PASSION at 17:00, followed immediately by the existing daily songs.
-- Daily independent random selection for the new first song; retain the old
-- shuffled queue for the second song. Do not regenerate unrelated programmes.
begin;

alter table public.content_items drop constraint content_items_family_code_check;
alter table public.content_items add constraint content_items_family_code_check
 check (family_code in ('music','hachijo_taiko','power_push','sports','hachijo_picks','five_o_clock_song','after_five_o_clock_song'));
alter table public.schedule_items drop constraint schedule_items_family_code_check;
alter table public.schedule_items add constraint schedule_items_family_code_check
 check (family_code in ('music','hachijo_taiko','power_push','sports','hachijo_picks','island_view','tokyo_relay','five_o_clock_song','after_five_o_clock_song'));
alter table public.content_items drop constraint if exists after_five_o_clock_song_duration_check;
alter table public.content_items add constraint after_five_o_clock_song_duration_check
 check (family_code <> 'after_five_o_clock_song' or duration_secs <= 600);

create temporary table fmh_new_goji(youtube_id text primary key,title text,duration_secs integer) on commit drop;
insert into fmh_new_goji values
 ('q9KTi1TdBgM','スタンド・バイ・ミー｜VOCAL PASSION',173),
 ('hL86PZXz7v8','キミロマン|  VOCAL PASSION  |  八丈島children''s choir',177),
 ('w_GX5i9s-84','マリーゴールド ｜VOCAL PASSION',308),
 ('KWBrMoaW5TY','Far Away |  VOCAL PASSION  |  八丈島children''s choir',220),
 ('JjFgF8xoS5o','おんがく♪MUSIC |  VOCAL PASSION  |  八丈島children''s choir',296),
 ('gC0w-w5QCjk','It''s My Life  |  VOCAL PASSION  |  八丈島children''s choir',278),
 ('G9TzraGDaSs','Firework | VOCAL PASSION | 八丈島children''s choir',308),
 ('rokJ9PaYIas','チェリー ｜VOCAL PASSION',206),
 ('KNQJigTiMRs','3月9日 | VOCAL PASSION',266),
 ('NG0aJvk96hU','Starting Now ~新しい私へ~ | 八丈島VOCAL PASSION',247);

update public.content_items set family_code='after_five_o_clock_song'
 where family_code='five_o_clock_song' and youtube_id not in (select youtube_id from fmh_new_goji);
insert into public.content_items(family_code,youtube_id,title,channel_name,duration_secs,rights_cleared)
 select 'five_o_clock_song',youtube_id,title,'VOCAL PASSION',duration_secs,null from fmh_new_goji
 on conflict(youtube_id) do nothing;
do $$
begin
 if exists(select youtube_id,title,duration_secs from fmh_new_goji
           except select youtube_id,title,duration_secs from public.content_items where family_code='five_o_clock_song' and channel_name='VOCAL PASSION') then
  raise exception 'VOCAL PASSION library does not match the reviewed ten videos';
 end if;
end;
$$;

do $patch$
declare function_sql text; old_fragment text; new_fragment text;
begin
 select pg_get_functiondef('public.regenerate_schedule(timestamptz)'::regprocedure) into function_sql;
 if position('fmh_daily_song_pairs' in function_sql)>0 then return; end if;

 old_fragment := $old$  song_start timestamptz; song_pos integer := 1;$old$;
 new_fragment := $new$  song_start timestamptz; song_pos integer := 1;
  daily_songs record; selected_goji record;$new$;
 if position(old_fragment in function_sql)=0 then raise exception 'paired songs declaration target missing'; end if;
 function_sql := replace(function_sql,old_fragment,new_fragment);

 old_fragment := $old$  truncate fmh_queue;$old$;
 new_fragment := $new$  create temporary table if not exists fmh_daily_song_pairs (
    day date primary key, goji_id text, goji_secs integer, after_id text, after_secs integer
  ) on commit drop;
  truncate fmh_daily_song_pairs;
  truncate fmh_queue;$new$;
 if position(old_fragment in function_sql)=0 then raise exception 'paired songs queue target missing'; end if;
 function_sql := replace(function_sql,old_fragment,new_fragment);

 old_fragment := $old$  insert into fmh_queue select 'five_o_clock_song', row_number() over (order by random()), youtube_id, title, duration_secs, null from public.content_items where family_code='five_o_clock_song';$old$;
 new_fragment := $new$  insert into fmh_queue select 'after_five_o_clock_song', row_number() over (order by random()), youtube_id, title, duration_secs, null from public.content_items where family_code='after_five_o_clock_song';$new$;
 if position(old_fragment in function_sql)=0 then raise exception 'paired songs shuffle target missing'; end if;
 function_sql := replace(function_sql,old_fragment,new_fragment);

 old_fragment := $old$    -- Reserve 17:00–17:10 only for deciding whether SUNSET runs.
    if sunset_start < song_start + interval '10 minutes' and sunset_end > song_start then$old$;
 new_fragment := $new$    if not exists(select 1 from fmh_daily_song_pairs where day=local_day) then
      select * into selected_goji from public.content_items where family_code='five_o_clock_song' order by random() limit 1;
      if not found then raise exception 'ごじのうたのLibraryに曲を追加してください'; end if;
      select * into selected from fmh_queue where family_code='after_five_o_clock_song' order by ord offset song_pos-1 limit 1;
      if not found then
        update fmh_queue set ord=floor(random()*1000000) where family_code='after_five_o_clock_song';
        song_pos := 1;
        select * into selected from fmh_queue where family_code='after_five_o_clock_song' order by ord limit 1;
      end if;
      if not found then raise exception 'ごじすぎのうたのLibraryに曲を追加してください'; end if;
      song_pos := song_pos + 1;
      insert into fmh_daily_song_pairs values(local_day,selected_goji.youtube_id,selected_goji.duration_secs,selected.youtube_id,selected.duration_secs);
    end if;
    select * into daily_songs from fmh_daily_song_pairs where day=local_day;
    -- Preserve the original ten-minute SUNSET exclusion, extending it only
    -- when the two complete songs require more time.
    if sunset_start < song_start + make_interval(secs=>greatest(600,daily_songs.goji_secs+daily_songs.after_secs)) and sunset_end > song_start then$new$;
 if position(old_fragment in function_sql)=0 then raise exception 'paired songs sunset target missing'; end if;
 function_sql := replace(function_sql,old_fragment,new_fragment);

 old_fragment := $old$    if cursor_at = song_start then
      select * into selected from fmh_queue where family_code='five_o_clock_song' order by ord offset song_pos-1 limit 1;
      if not found then
        update fmh_queue set ord=floor(random()*1000000) where family_code='five_o_clock_song';
        song_pos := 1;
        select * into selected from fmh_queue where family_code='five_o_clock_song' order by ord limit 1;
      end if;
      if not found then raise exception 'ごじのうたのLibraryに曲を追加してください'; end if;
      song_pos := song_pos + 1;
      natural_end := cursor_at + make_interval(secs=>selected.duration_secs);
      insert into public.schedule_items(family_code,youtube_id,title,start_at,end_at)
        values ('five_o_clock_song',selected.youtube_id,'ごじのうた',cursor_at,natural_end);
      cursor_at := natural_end;
      continue;
    end if;$old$;
 new_fragment := $new$    if cursor_at = song_start then
      natural_end := cursor_at + make_interval(secs=>daily_songs.goji_secs);
      insert into public.schedule_items(family_code,youtube_id,title,start_at,end_at)
        values ('five_o_clock_song',daily_songs.goji_id,'ごじのうた',cursor_at,natural_end);
      cursor_at := natural_end;
      natural_end := cursor_at + make_interval(secs=>daily_songs.after_secs);
      insert into public.schedule_items(family_code,youtube_id,title,start_at,end_at)
        values ('after_five_o_clock_song',daily_songs.after_id,'ごじすぎのうた',cursor_at,natural_end);
      cursor_at := natural_end;
      continue;
    end if;$new$;
 if position(old_fragment in function_sql)=0 then raise exception 'paired songs playback target missing'; end if;
 function_sql := replace(function_sql,old_fragment,new_fragment);
 execute function_sql;
end;
$patch$;

-- Repair only future 17:00 windows, keeping the already chosen old songs.
do $schedule$
declare old_song record; first_song record; pair_end timestamptz;
begin
 for old_song in select * from public.schedule_items
   where family_code='five_o_clock_song' and start_at>now()
   and youtube_id in (select youtube_id from public.content_items where family_code='after_five_o_clock_song')
   order by start_at
 loop
  select * into first_song from public.content_items where family_code='five_o_clock_song' order by random() limit 1;
  pair_end := old_song.end_at + make_interval(secs=>first_song.duration_secs);
  if exists(select 1 from public.schedule_items where id<>old_song.id
    and start_at<pair_end and end_at>old_song.end_at
    and family_code in ('island_view','tokyo_relay','five_o_clock_song','after_five_o_clock_song')) then
   raise exception 'A future paired song would overlap another special slot; no changes applied';
  end if;
  delete from public.schedule_items where id<>old_song.id and start_at>=old_song.end_at and end_at<=pair_end;
  update public.schedule_items
   set start_offset_seconds=coalesce(start_offset_seconds,0)+extract(epoch from pair_end-start_at)::integer,
       start_at=pair_end
   where id<>old_song.id and start_at>=old_song.end_at and start_at<pair_end and end_at>pair_end;
  update public.schedule_items set family_code='after_five_o_clock_song',title='ごじすぎのうた',
    start_at=old_song.start_at+make_interval(secs=>first_song.duration_secs),end_at=pair_end where id=old_song.id;
  insert into public.schedule_items(family_code,youtube_id,title,start_at,end_at)
   values('five_o_clock_song',first_song.youtube_id,'ごじのうた',old_song.start_at,old_song.start_at+make_interval(secs=>first_song.duration_secs));
 end loop;
end;
$schedule$;

commit;
