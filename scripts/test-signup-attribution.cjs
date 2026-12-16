const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
(async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key,created_at timestamptz,is_anonymous boolean);
    create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    grant usage on schema auth to authenticated;`);
  await db.exec(fs.readFileSync('supabase/migrations/20261216022118_signup_attribution.sql', 'utf8'));
  const uid = '00000000-0000-0000-0000-000000000001';
  const sid = '00000000-0000-0000-0000-000000000011';
  await db.query('insert into auth.users values ($1,now(),false)', [uid]);
  await db.query('insert into auth.sessions values ($1,$2,now())', [sid,uid]);
  const claims = async (user = uid, session = sid) => db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({sub:user,session_id:session})]);
  const record = async (source,platform) => (await db.query('select public.record_signup_attribution($1,$2) ok',[source,platform])).rows[0].ok;
  await claims(); await db.exec('set role authenticated');
  assert.equal(await record('app','android'),true);
  assert.equal(await record('web','web'),false); // Login on another surface cannot overwrite.
  assert.equal((await db.query('select source from public.signup_attributions')).rows[0].source,'app');
  await assert.rejects(db.query('delete from public.signup_attributions'));
  await assert.rejects(record('app','web'));
  await db.exec('reset role');
  const old = '00000000-0000-0000-0000-000000000002';
  await db.query("insert into auth.users values ($1,now()-interval '1 day',false)",[old]);
  await db.query("insert into auth.sessions values ('00000000-0000-0000-0000-000000000012',$1,now())",[old]);
  await claims(old,'00000000-0000-0000-0000-000000000012');
  await db.exec('set role authenticated');
  assert.equal(await record('web','web'),false); // Historical signup remains unknown.
  assert.equal((await db.query('select * from public.signup_attributions')).rows.length,0); // RLS.
  await db.exec('reset role');
  const fresh = '00000000-0000-0000-0000-000000000003';
  await db.query("insert into auth.users values ($1,now()-interval '5 minutes',false)",[fresh]);
  await db.query("insert into auth.sessions values ('00000000-0000-0000-0000-000000000013',$1,now())",[fresh]);
  await claims(fresh,'00000000-0000-0000-0000-000000000013');
  await db.exec('set role authenticated');
  assert.equal(await record('web','web'),false); // Recent account's later login isn't first signup.
  await db.exec('reset role;set role anon');
  await assert.rejects(record('web','web'));
  await db.close();
  console.log('Signup attribution: initial signup, immutability, old/later login exclusion, RLS and anonymous denial passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
