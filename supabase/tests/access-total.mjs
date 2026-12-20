// node supabase/tests/access-total.mjs /absolute/path/to/@electric-sql/pglite/dist/index.js
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite} = await import(process.argv[2]);
const db = new PGlite();
const read = name => readFileSync(new URL(`../migrations/${name}`,import.meta.url),'utf8');
await db.exec('create role anon; create role authenticated;');
await db.exec(read('0008_replace_presence_with_daily_access.sql'));
await db.exec(`insert into daily_access(day,count)
 select (now() at time zone 'Asia/Tokyo')::date + offset_day, amount
 from (values (-6,1000000),(-5,100000),(-4,10000),(-3,1000),(-2,100),(-1,10),(0,1),(1,10000000)) as fixtures(offset_day,amount);`);
const total = async () => Number((await db.query('select access_total() as total')).rows[0].total);
assert.equal(await total(),1111111,'baseline counts seven JST dates');
const before = (await db.query('select * from daily_access order by day')).rows;
await db.exec(read('0018_use_four_day_access_total.sql'));
assert.equal(await total(),1111,'four dates: today through three days ago, excluding older and future dates');
await db.exec(read('0019_use_three_day_access_total.sql'));
assert.equal(await total(),111,'three dates: today through two days ago, excluding older and future dates');
assert.deepEqual((await db.query('select * from daily_access order by day')).rows,before,'migration preserves recorded daily counts');
await db.exec("set time zone 'Pacific/Honolulu'; set role anon;");
assert.equal(await total(),111,'anonymous callers retain access and use JST regardless of connection timezone');
assert.equal(Number((await db.query('select record_access() as total')).rows[0].total),112,'recording returns the new three-day total');
await assert.rejects(db.query('select * from daily_access'),'daily counts remain private');
await db.exec('reset role; truncate daily_access;');
assert.equal(await total(),0,'empty totals return zero');
await db.close();
console.log('Three-day access total passed: date boundaries, data preservation, JST, anonymous RPC permissions, recording and empty totals.');
