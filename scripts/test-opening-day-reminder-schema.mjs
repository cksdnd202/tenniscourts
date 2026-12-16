import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
try {
  await db.exec(`create schema auth; create schema private;
    create role anon; create role authenticated; create role service_role;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as 'select null::uuid';
    create table public.courtinfo(id uuid primary key, slug text, basic_court_name text);
    create table public.court_booking_rules(id uuid primary key, court_id uuid);
    create table public.app_notifications(
      id uuid primary key default gen_random_uuid(), user_id uuid, type text, title text, body text,
      path text, source_key text unique, source_id uuid, metadata jsonb, occurred_at timestamptz, expires_at timestamptz);`);
  await db.exec(await readFile(new URL('../supabase/migrations/20261003051935_notification_foundation.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261216035843_multisport_opening_day_reminders.sql', import.meta.url), 'utf8'));
  await db.exec(`create trigger create_booking_open_app_notification_trigger after insert or update of status
    on public.notification_deliveries for each row execute function private.create_booking_open_app_notification();
    insert into auth.users values ('00000000-0000-4000-8000-000000000001');
    insert into public.courtinfo values ('00000000-0000-4000-8000-000000000002','test','오가낭뜰 풋살장');
    insert into public.court_booking_rules values ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002');
    insert into public.notification_subscriptions(id,user_id,booking_rule_id,lead_minutes,notify_at_minutes)
      values ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003',0,540);
    insert into public.booking_open_occurrences(id,booking_rule_id,opens_at,time_confirmed)
      values ('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000003','2026-12-20T23:59:00+09:00',false);
    insert into public.notification_deliveries(subscription_id,occurrence_id,scheduled_for,status,sent_at)
      values ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000005','2026-12-20T09:00:00+09:00','sent','2026-12-20T09:00:00+09:00');`);
  const { rows } = await db.query('select body,metadata from app_notifications');
  assert.equal(rows.length, 1); assert.match(rows[0].body, /정확한 오픈 시간은 미확인/); assert.doesNotMatch(rows[0].body, /0분 뒤/);
  assert.equal(rows[0].metadata.delivery_ids.length, 1);
  await assert.rejects(db.exec('update notification_subscriptions set notify_at_minutes=1440'));
  await assert.rejects(db.exec('update notification_subscriptions set notify_at_minutes=-1'));
  await assert.rejects(db.exec('update notification_subscriptions set lead_minutes=10'));
  await db.exec('update notification_subscriptions set notify_at_minutes=0');
  await db.exec('update notification_subscriptions set notify_at_minutes=1439');
  await db.exec('update notification_subscriptions set notify_at_minutes=null,lead_minutes=10');
  assert.equal((await db.query('select notify_at_minutes from notification_subscriptions')).rows[0].notify_at_minutes, null);
  console.log('DB 마이그레이션·시각 범위 제약·기존 사전 알림·알림함 문구 검증 통과 (로컬 PGlite, 운영 DB 변경 없음)');
} finally { await db.close(); }
