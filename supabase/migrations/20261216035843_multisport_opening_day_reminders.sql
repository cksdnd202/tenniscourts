begin;
alter table public.notification_subscriptions
  add column notify_at_minutes smallint;
alter table public.notification_subscriptions
  add constraint notification_subscriptions_notify_at_minutes_check
    check (notify_at_minutes is null or (lead_minutes = 0 and notify_at_minutes between 0 and 1439));
comment on column public.notification_subscriptions.notify_at_minutes is
  '예약 오픈일 당일 사용자가 선택한 한국 시각(자정부터 분). 시설 실제 오픈 시각과 별개. null이면 기존 사전 알림.';
alter table public.booking_open_occurrences
  add column time_confirmed boolean not null default true;
comment on column public.booking_open_occurrences.time_confirmed is
  'false이면 opens_at은 날짜 계산용 한국 시각 23:59 앵커이며 실제 예약 오픈 시각이 아님';
create or replace function private.create_booking_open_app_notification()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  subscription public.notification_subscriptions%rowtype;
  occurrence public.booking_open_occurrences%rowtype;
  booking_rule public.court_booking_rules%rowtype;
  court public.courtinfo%rowtype;
  notification_source_key text;
  notification_title text;
  notification_body text;
  notification_path text;
begin
  if new.status <> 'sent' or (tg_op = 'UPDATE' and old.status = 'sent') then
    return new;
  end if;

  select * into subscription
  from public.notification_subscriptions
  where id = new.subscription_id;
  select * into occurrence
  from public.booking_open_occurrences
  where id = new.occurrence_id;
  select * into booking_rule
  from public.court_booking_rules
  where id = subscription.booking_rule_id;
  select * into court
  from public.courtinfo
  where id = booking_rule.court_id;

  if subscription.id is null or occurrence.id is null or booking_rule.id is null or court.id is null then
    return new;
  end if;

  notification_source_key := 'booking:' || subscription.id::text || ':' || occurrence.id::text;
  notification_title := court.basic_court_name || ' 예약 알림';
  notification_body := case when subscription.notify_at_minutes is not null then
    to_char(occurrence.opens_at at time zone 'Asia/Seoul', 'FMMM월 FMDD일') || '은 예약 오픈일이에요.' || case when not occurrence.time_confirmed then ' 정확한 오픈 시간은 미확인입니다.' else '' end || ' 예약 정보를 확인하세요.'
    else case subscription.lead_minutes
    when 10 then '10분 뒤 예약이 열려요. 눌러서 예약 정보를 확인하세요.'
    when 1440 then '내일 예약이 열려요. 눌러서 예약 정보를 확인하세요.'
    else subscription.lead_minutes::text || '분 뒤 예약이 열려요. 눌러서 예약 정보를 확인하세요.'
  end end;
  notification_path := '/courts/' || coalesce(court.slug, court.id::text)
    || '?ruleId=' || booking_rule.id::text;

  insert into public.app_notifications (
    user_id, type, title, body, path, source_key, source_id, metadata,
    occurred_at, expires_at
  ) values (
    subscription.user_id,
    'booking_open',
    notification_title,
    notification_body,
    notification_path,
    notification_source_key,
    occurrence.id,
    jsonb_build_object('delivery_ids', jsonb_build_array(new.id::text)),
    coalesce(new.sent_at, now()),
    greatest(occurrence.opens_at + interval '7 days', coalesce(new.sent_at, now()) + interval '1 day')
  )
  on conflict (source_key) do update set
    metadata = jsonb_set(
      public.app_notifications.metadata,
      '{delivery_ids}',
      coalesce(public.app_notifications.metadata->'delivery_ids', '[]'::jsonb)
        || jsonb_build_array(new.id::text),
      true
    );

  return new;
end;
$$;

revoke all on function private.create_booking_open_app_notification() from public, anon, authenticated;


commit;
