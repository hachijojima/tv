// node supabase/tests/paired-five-o-clock.mjs /absolute/path/to/@electric-sql/pglite/dist/index.js
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const {PGlite}=await import(process.argv[2]);
const db=new PGlite();
const read=name=>readFileSync(new URL(`../migrations/${name}`,import.meta.url),'utf8');
const base=read('0002_clean_rebuild.sql');
await db.exec('create role anon; create role authenticated; create function public.is_admin() returns boolean language sql as $$select true$$;');
await db.exec(base.slice(base.indexOf('create table public.content_items'),base.indexOf('create or replace function public.handle_new_user')));
await db.exec(base.slice(base.indexOf('create or replace function public.fmh_solar_seconds'),base.indexOf('alter table public.profiles enable')));
await db.exec(read('0012_replace_solar_approximation_with_naoj_calendar.sql').replace('select public.cron_regenerate_schedule();',''));
for(const name of ['0013_add_content_rights_cleared.sql','0014_replace_sunset_camera.sql','0015_add_five_o_clock_song.sql','0016_rename_song_display.sql','0017_replace_ended_sunset_stream.sql'])await db.exec(read(name));
await db.exec(`insert into content_items(family_code,youtube_id,title,duration_secs,rights_cleared) values
 ('music','music000001','Music',420,null),('hachijo_taiko','taiko000001','Taiko',7200,null),
 ('power_push','power000001','Power',240,null),('sports','sport000001','Sports',3600,null),
 ('hachijo_picks','picks000001','Picks',360,null),
 ('five_o_clock_song','song0000001','OLD A',300,true),('five_o_clock_song','song0000002','OLD B',240,false),('five_o_clock_song','song0000003','OLD C',180,null);
 select regenerate_schedule('2030-12-23T03:00:00+09:00');
 insert into schedule_items(family_code,youtube_id,title,start_at,end_at)
 values('five_o_clock_song','song0000001','ごじのうた',now()-interval '2 days',now()-interval '2 days'+interval '5 minutes');`);
const queryRows=async()=> (await db.query('select * from schedule_items order by start_at')).rows;
const before=await queryRows();
const beforeLibrary=(await db.query('select * from content_items order by youtube_id')).rows;
const oldSlots=before.filter(x=>x.family_code==='five_o_clock_song'&&+x.start_at>+new Date());
assert.equal(oldSlots.length,3);
await db.exec(`insert into schedule_items(family_code,youtube_id,title,start_at,end_at)
 values('island_view','SilNYdV2HNs','COLLISION','${new Date(+oldSlots[0].end_at+1000).toISOString()}','${new Date(+oldSlots[0].end_at+60000).toISOString()}');`);
await assert.rejects(db.exec(read('0020_pair_five_o_clock_songs.sql')),/overlap another special/);
await db.exec('rollback;');
assert.deepEqual((await db.query('select * from content_items order by youtube_id')).rows,beforeLibrary,'a collision rolls back the entire migration');
await db.exec("delete from schedule_items where title='COLLISION';");
await db.exec(read('0020_pair_five_o_clock_songs.sql'));
const library=(await db.query('select * from content_items order by youtube_id')).rows;
const goji=library.filter(x=>x.family_code==='five_o_clock_song');
assert.equal(goji.length,10);
assert.ok(goji.every(x=>x.channel_name==='VOCAL PASSION'&&x.rights_cleared===null));
for(const old of beforeLibrary){
 const expected={...old,family_code:old.family_code==='five_o_clock_song'?'after_five_o_clock_song':old.family_code};
 assert.deepEqual(library.find(x=>x.id===old.id),expected,'retain old IDs, metadata and rights');
}
const migrated=await queryRows();
const gojiById=new Map(goji.map(x=>[x.youtube_id,x]));
const windows=[];
for(const old of oldSlots){
 const first=migrated.find(x=>x.family_code==='five_o_clock_song'&&+x.start_at===+old.start_at);
 assert.ok(first);const duration=gojiById.get(first.youtube_id).duration_secs;
 assert.equal(+first.end_at-+first.start_at,duration*1000);
 const following=migrated.find(x=>x.id===old.id);
 assert.equal(following.family_code,'after_five_o_clock_song');assert.equal(following.title,'ごじすぎのうた');
 assert.equal(following.youtube_id,old.youtube_id);assert.equal(+following.start_at,+first.end_at);
 assert.equal(+following.end_at,+old.end_at+duration*1000);
 windows.push([+old.start_at,+following.end_at]);
}
for(const old of before){
 if(!windows.some(([start,end])=>+old.start_at<end&&+old.end_at>start))assert.deepEqual(migrated.find(x=>x.id===old.id),old,'outside 17:00 windows nothing changes');
 else if(old.family_code!=='five_o_clock_song'){
  const end=windows.find(([start,end])=>+old.start_at<end&&+old.end_at>start)[1];
  const actual=migrated.find(x=>x.id===old.id);
  if(+old.end_at<=end)assert.equal(actual,undefined,'only fully consumed normal slots disappear');
  else assert.deepEqual(actual,{...old,start_at:new Date(end),start_offset_seconds:(old.start_offset_seconds||0)+(end-+old.start_at)/1000},'trim only the consumed normal introduction and preserve absolute playback position');
 }
}
await db.exec(read('0020_pair_five_o_clock_songs.sql'));
assert.deepEqual(await queryRows(),migrated,'migration retry does not add a second opening song');
const checkContinuity=rows=>{for(let i=1;i<rows.length;i++)assert.equal(+rows[i-1].end_at,+rows[i].start_at,'no gap or overlap');};
checkContinuity(migrated.filter(x=>+x.start_at>=+new Date('2030-12-23T03:00:00+09:00')));

async function generate(date,firstDuration,afterDuration){
 await db.exec(`update content_items set duration_secs=${firstDuration} where family_code='five_o_clock_song';
 update content_items set duration_secs=${afterDuration} where family_code='after_five_o_clock_song';
 truncate schedule_items; select regenerate_schedule('${date}T03:00:00+09:00');`);
 const rows=await queryRows();checkContinuity(rows);
 const start=+new Date(`${date}T17:00:00+09:00`);
 const first=rows.find(x=>+x.start_at===start);assert.equal(first.family_code,'five_o_clock_song');assert.equal(first.title,'ごじのうた');
 assert.equal(+first.end_at-start,firstDuration*1000);
 const following=rows.find(x=>+x.start_at===+first.end_at);assert.equal(following.family_code,'after_five_o_clock_song');assert.equal(following.title,'ごじすぎのうた');
 assert.equal(+following.end_at-+following.start_at,afterDuration*1000);
 const solar=(await db.query(`select sunset_seconds from solar_calendar where month_day='${date.slice(5)}'`)).rows[0].sunset_seconds;
 const overlaps=solar-600<61200+Math.max(600,firstDuration+afterDuration)&&solar+600>61200;
 const sunsets=rows.filter(x=>x.title==='SUNSET'&&+x.start_at>=+new Date(`${date}T00:00:00+09:00`)&&+x.start_at<+new Date(`${date}T23:59:59+09:00`));
 assert.equal(sunsets.length,overlaps?0:1,`SUNSET priority ${date}`);
 if(sunsets.length)assert.equal(sunsets[0].youtube_id,'SWjwYvrGQYc');
 const relay=rows.find(x=>+x.start_at===+new Date(`${date}T22:30:00+09:00`));assert.equal(relay.family_code,'tokyo_relay');assert.equal(+relay.end_at-+relay.start_at,1200000);
 const songs=rows.filter(x=>x.family_code==='after_five_o_clock_song');assert.equal(songs.length,3);assert.equal(new Set(songs.map(x=>x.youtube_id)).size,3,'old songs retain their one-pass shuffle');
}
for(let day=0;day<365;day++)await generate(new Date(Date.UTC(2026,0,1+day)).toISOString().slice(0,10),308,564);
for(const [first,after] of [[173,76],[600,600]])for(let month=1;month<=12;month++)await generate(`2026-${String(month).padStart(2,'0')}-15`,first,after);
await db.exec("delete from content_items where family_code='five_o_clock_song' and youtube_id<>'q9KTi1TdBgM'; truncate schedule_items; select regenerate_schedule('2026-06-01T03:00:00+09:00');");
assert.ok((await queryRows()).filter(x=>x.family_code==='five_o_clock_song').every(x=>x.youtube_id==='q9KTi1TdBgM'),'independent daily choice permits repeats');
await assert.rejects(db.exec("update content_items set duration_secs=601 where family_code='five_o_clock_song'"));
await assert.rejects(db.exec("update content_items set duration_secs=601 where family_code='after_five_o_clock_song'"));
const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
const nodes={};const context={document:{body:{classList:{contains:()=>false}},querySelector:s=>nodes[s]??={}},Intl,Date};vm.createContext(context);
vm.runInContext(app.slice(0,app.indexOf('const sb ='))+app.slice(app.indexOf('const familyName'),app.indexOf('const desktopAudioUI')),context);
for(const prefix of ['now','next'])for(const [family,label] of [['five_o_clock_song','ごじのうた'],['after_five_o_clock_song','ごじすぎのうた']]){
 Object.assign(context,{prefix,family});vm.runInContext("showProgram(prefix,{family_code:family,title:'PRIVATE TRACK'})",context);
 assert.equal(nodes[`#${prefix}-family`].textContent,label);assert.equal(nodes[`#${prefix}-title`].textContent,'');
}
await db.close();
console.log('Paired 17:00 songs passed: migration rollback/preservation/retry, 389 annual/boundary schedules, full lengths, shuffle, SUNSET, relay, continuity, duration limits, NOW/NEXT.');
