# 신규 가입 경로 기록

`public.signup_attributions`는 Supabase 신규 비익명 회원의 최초 가입 완료 경로를 기록한다.

- source: `web` 또는 `app`
- platform: `web`, `android`, `ios`
- signed_up_at: 클라이언트 시간이 아닌 auth.users.created_at
- user_id당 한 행. 앱으로 다시 로그인해도 웹 가입이 앱 가입으로 바뀌지 않는다.
- 기록 없음은 `미확인`. 과거 계정의 로그인 기기로 가입 경로를 추정하지 않는다.
- 모바일 브라우저(카카오·인스타 인앱브라우저 포함)는 웹, Courts Korea 네이티브 앱은 앱이다.
- 웹의 네이티브 WebView에서는 기록하지 않고 네이티브 앱이 기록해 경합을 피한다.
- 개발 웹/개발 앱/preview 앱은 기록하지 않는다. Firebase·PostHog 수집 활성화 여부와 독립된 DB 기록이다.

RPC는 로그인한 회원 본인의 검증된 JWT session_id만 사용한다. 계정 생성 30분 이내이며 해당 계정 생성 2분 이내에 생성된 최초 세션에서만 최초 경로를 저장한다. 회원 ID나 생성일은 클라이언트가 지정할 수 없다. 이 기간에 통신이 계속 실패하거나 가입 후 최초 콜백을 완료하지 않은 회원은 미확인으로 남는다. 사용자 제공 source는 통계용이며 보안·권한 판정에 사용하지 않는다.

웹 구독 콜백은 Supabase 인증 잠금 안에서 RPC를 await하지 않는다. 모바일은 세션을 복원한 뒤 effect에서 요청한다. 실패가 로그인·온보딩을 막지 않는다.

## 배포 순서

1. 신규 마이그레이션 적용(2026-12-16 운영 적용 완료).
2. 웹 배포.
3. 신규 네이티브 앱 빌드·검증·출시. 기존 앱은 신규 RPC를 호출하지 않으므로 앱 업데이트 전 가입자는 미확인일 수 있다.

이 작업은 가입 경로 기록 기능만 변경하며, 별도 `fix/mobile-analytics-release` 브랜치의 Firebase 수집 수정은 포함하지 않는다. 출시 시 두 작업을 검토·통합해야 한다.

## 일별 KPI 조회 예시

```sql
select (u.created_at at time zone 'Asia/Seoul')::date as signup_date,
       count(*) filter (where a.source = 'web') as web_signups,
       count(*) filter (where a.source = 'app') as app_signups,
       count(*) filter (where a.user_id is null) as unknown_signups,
       count(*) as total_signups
from auth.users u
left join public.signup_attributions a on a.user_id = u.id
where not coalesce(u.is_anonymous, false)
  and u.created_at >= :from_kst_boundary
  and u.created_at < :to_kst_boundary
group by 1 order by 1;
```

웹＋앱＋미확인＝전체 신규 가입자. 조회는 승인된 서버/관리 분석 연결로만 수행한다.

## 검증

- `node scripts/test-signup-attribution.cjs`: 로컬 PGlite에 실제 마이그레이션 실행. 신규 앱 가입 기록, 덮어쓰기 방지, 과거·후속 로그인 제외, 타인 행 RLS, 익명 역할 쓰기 차단 검증.
- 모바일 TypeScript 검사.
- 웹 production build (`npm run build -- --webpack`; 외부 node_modules 심볼릭 링크를 허용하지 않는 Turbopack 환경 우회).
- 운영 DB의 RLS·권한 및 미인증 호출 차단을 확인했다. 실제 카카오 신규 가입 검증은 배포 후 수행해야 한다.
