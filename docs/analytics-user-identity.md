# 로그인 회원의 분석 식별자

웹은 루트 `PostHogProvider`의 `AnalyticsIdentity`에서 Supabase 인증 상태를 구독한다.
`INITIAL_SESSION`으로 새로고침 시 기존 세션을 복원하고, 로그인·로그아웃·다른 탭의 인증 변경에도 동기화한다.
비익명 Supabase 회원 UUID만 전달하며 이름·이메일·전화번호는 전달하지 않는다.

- GA4 웹 속성(G-P5WNNV82W4): `gtag`의 전역 설정과 해당 태그의 `config.user_id`에 UUID를 설정한다. 로그아웃 시 `null`로 해제한다. `send_page_view: false`로 식별자 갱신에 따른 중복 페이지뷰를 방지한다. `user_id`는 예약된 시스템 설정이므로 이벤트 매개변수나 맞춤 측정기준으로 등록하지 않는다. 기존 GTM/직접 태그 이벤트는 이후 같은 태그의 설정을 사용한다.
- PostHog: 로그인 시 `identify(UUID)`를 사용한다. 로그아웃과 다른 계정으로의 전환 시 `reset()`으로 기존 식별자를 먼저 지워 회원 간 이벤트 병합을 방지한다. 페이지 복원 시 남아 있는 이전 로그인 식별자도 확인한다.
- 앱: 기존 `apps/mobile/src/app/_layout.tsx`의 `identifyAnalyticsUser`가 같은 UUID를 Firebase Analytics User-ID에 연결한다. 이번 변경은 웹 전용이며 앱 분석을 웹 속성으로 중복 전송하지 않는다.

실제 운영 도메인의 production 빌드에서만 실행하며 개발·미리보기·앱 웹뷰에서는 실행하지 않는다. 분석 SDK 오류가 인증을 막지 않도록 각 SDK 호출을 분리한다.

## 검증

```sh
node scripts/test-analytics-identity.cjs
node scripts/test-app-promotion-analytics.cjs
npm run build
```

배포 후 로그인한 테스트 계정으로 시설 조회·예약 클릭을 발생시키고 PostHog의 해당 UUID 및 GA4/BigQuery의 `user_id`를 대조한다. 로그아웃 후 새 이벤트에 이전 UUID가 붙지 않는지도 확인한다. 로컬에서는 운영 데이터 제외 조건으로 실제 분석 요청을 보내지 않는다.

## 집계 시 주의

웹 회원 행동 연결은 배포 후 인증 상태가 복원된 시점부터 가능하다. 익명 상태의 최초 페이지뷰나 과거의 식별자 없는 기록을 특정 계정으로 확정하지 않는다. PostHog는 identify에 따라 같은 브라우저의 익명 기록을 연결할 수 있지만 이를 과거 전체 기록의 복원으로 간주하지 않는다.
가입자 수와 가입 시각의 기준은 계속 Supabase의 실제 계정 생성일이다. 이 변경은 로그인 식별자 연결이며, 별도 `sign_up` 이벤트나 DB 가입 경로 저장을 추가하지 않는다. 웹과 앱 GA4 속성은 별개이므로 속성 간 확인에는 각각의 조회가 필요하다.
