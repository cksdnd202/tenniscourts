// Isolated local preview data. Never inserts records into Supabase.
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";
const root = path.join(process.cwd(), ".local", "blog");
await mkdir(root, { recursive: true });
await mkdir(path.join(root, "artwork"), { recursive: true });
const palette = { tennis: ["#829e83", "#526e55", "#d9e7c8"], badminton: ["#98aabb", "#668399", "#f4efe3"], basketball: ["#c69b79", "#a07759", "#efe0c6"] };
for (const [sport, [background, court, lines]] of Object.entries(palette)) {
  const equipment = sport === "tennis"
    ? '<ellipse cx="730" cy="310" rx="66" ry="92" transform="rotate(35 730 310)" fill="none" stroke="#efe9d7" stroke-width="11"/><path d="m691 377-87 119" stroke="#efe9d7" stroke-width="19"/><path d="m696 275 99 65m-111-32 99 65m-73-105-66 89m95-71-66 89" stroke="#efe9d7" stroke-width="2"/><circle cx="455" cy="370" r="35" fill="#d5e47e"/><path d="M430 346q44 16 47 51" fill="none" stroke="#eff4be" stroke-width="3"/>'
    : sport === "badminton"
      ? '<g transform="translate(640 240) rotate(24)"><path d="m-63 0 126 0-40 140h-46Z" fill="#eeeae0"/><path d="m-45 0 30 132M-15 0l10 130M15 0l-10 130M45 0 15 132" stroke="#9ca4a6" stroke-width="3"/><ellipse cx="0" cy="140" rx="26" ry="22" fill="#e6cf9c"/></g>'
      : '<circle cx="650" cy="330" r="100" fill="#b06d3f" stroke="#784b31" stroke-width="4"/><path d="M551 330h198M650 231v198M575 264q130 65 0 132M725 264q-130 65 0 132" fill="none" stroke="#654a38" stroke-width="5"/>';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="720" viewBox="0 0 1200 720"><rect width="1200" height="720" fill="${background}"/><g transform="rotate(-14 600 360)"><rect x="100" y="110" width="1000" height="500" fill="${court}"/><g fill="none" stroke="${lines}" stroke-width="4" opacity=".6"><path d="M135 145h930v430H135ZM600 145v430M135 360h930M340 145v430M860 145v430"/></g></g>${equipment}<text x="56" y="663" fill="${lines}" font-family="Arial,sans-serif" font-size="20" letter-spacing="3">COURTS KOREA</text></svg>`;
  await writeFile(path.join(root, "artwork", `${sport}.svg`), svg);
}
try { await access(path.join(root, "posts.json")); console.log("Local blog preview already exists; kept unchanged."); process.exit(0); } catch {}
const stories = [
  ["tennis", "before-your-first-tennis-booking", "첫 테니스 코트 예약,\n무엇부터 확인하면 좋을까요?", "실내와 야외, 코트 종류부터 이용 시간까지. 나에게 맞는 코트를 찾기 전 알아두면 좋은 것들을 정리했어요.", "예약 전에 확인할 세 가지", "코트를 고를 때는 위치만큼이나 이용 조건이 중요해요. 함께 운동할 사람, 이동 거리, 운동 가능한 시간을 먼저 정해보세요.", "실내 코트는 날씨의 영향을 덜 받고, 야외 코트는 계절의 분위기를 느끼며 운동할 수 있어요. 코트별 운영 시간과 예약 조건은 시설의 공식 안내에서 확인하세요."],
  ["badminton", "badminton-court-checklist", "배드민턴 치러 가기 전,\n가방에 챙겨둘 것들", "라켓만 있으면 될까요? 실내화부터 셔틀콕까지, 첫 체육관 방문을 조금 더 편하게 만드는 준비 이야기.", "체육관에 맞는 준비", "라켓과 셔틀콕을 챙겼다면 실내 전용 운동화도 확인해 보세요. 바닥을 보호하기 위해 신발을 구분하는 체육관이 있어요.", "시설마다 개인 장비 대여 여부와 준비물이 다를 수 있어요. 방문하기 전에 이용 안내를 읽고, 필요한 장비를 직접 챙기는 편이 좋아요."],
  ["basketball", "finding-your-basketball-court", "우리 동네 농구 코트,\n이렇게 찾아보세요", "함께 뛸 친구는 정했는데 코트가 고민이라면. 실내외 코트를 고를 때 살펴볼 조건들을 소개해요.", "함께 뛰기 좋은 장소 찾기", "농구 코트는 실내 체육관과 야외 코트의 이용 방식이 다를 수 있어요. 인원과 시간을 정한 다음 장소를 찾아보세요.", "코트 전체를 빌려야 하는지, 개인도 이용할 수 있는지 먼저 확인하세요. 야외 코트는 조명과 운영 시간도 함께 살펴보면 좋아요."],
  ["tennis", "indoor-or-outdoor-tennis", "실내 코트와 야외 코트 사이,\n오늘의 선택은?", "날씨와 이동 거리, 함께하는 사람까지. 다음 테니스 약속을 잡을 때 생각해 볼 작은 기준들.", "오늘의 운동에 맞춰서", "비 예보가 있는 날과 바람이 잔잔한 날, 코트를 고르는 기준은 달라질 수 있어요. 운동의 목적과 오늘의 상황을 함께 생각해 보세요.", "실내외 구분 외에도 바닥 재질, 조명, 휴게 공간을 살펴보세요. 실제 시설 상태와 이용 조건은 운영기관 안내를 기준으로 확인해 주세요."],
  ["badminton", "sharing-a-badminton-court", "배드민턴 코트에서\n함께 지키면 좋은 약속", "즐거운 랠리는 작은 배려에서 시작돼요. 처음 만난 사람과도 편하게 운동하는 코트 이용 이야기.", "서로의 경기를 존중하기", "옆 코트로 셔틀콕이 넘어갔을 때는 플레이가 잠시 멈출 때까지 기다려 보세요. 서로를 배려하면 모두가 편하게 운동할 수 있어요.", "운동 전후로 시설 안내에 맞춰 정리하고, 이용 시간이 끝나면 다음 사람을 위해 자리를 비워주세요. 각 체육관의 수칙을 먼저 확인하는 것도 좋은 습관이에요."],
  ["basketball", "basketball-with-friends", "다시 만나 농구 한 게임,\n약속을 잡는 즐거움", "오랜만에 모인 친구들과 가볍게 한 게임. 장소와 시간을 정하는 것부터 다음 경기를 준비해 봐요.", "다시 모일 수 있는 시간", "모두가 편하게 갈 수 있는 장소와 충분히 쉴 수 있는 시간을 정해보세요. 경기 사이에 여유가 있으면 이야기를 나눌 시간도 생겨요.", "예약 전에 인원 제한과 취소 규정, 대관 범위를 확인해 보세요. 준비한 공과 개인 물병을 챙기고, 시설의 이용 안내에 맞춰 즐겨주세요."],
];
const posts = stories.map(([sport, slug, title, excerpt, heading, first, second], index) => {
 const date = new Date(Date.UTC(2026, 11, 2 - index, 3)).toISOString();
 return { id: crypto.randomUUID(), sport, slug, title: title.replaceAll("\n", " "), excerpt, content: `${first}\n\n## ${heading}\n\n${second}\n\n### 예약 전에 한 번 더 확인해요\n\n- 시설의 공식 예약 페이지에서 이용 조건 확인하기\n- 함께 이용하는 사람과 날짜, 시간 정하기\n- 준비물과 취소 규정 읽어보기\n\n> 시설별로 운영 방식이 달라요. 예약 전 최신 공식 안내를 확인해 주세요.\n\n## 다음 운동을 계획해 보세요\n\n좋아하는 운동을 일상에서 더 자주 만날 수 있도록, 나에게 맞는 코트를 천천히 찾아보세요.\n\n[Courts Korea에서 코트 둘러보기](/${sport})`, thumbnail_url: `/blog-preview/${sport}.svg`, thumbnail_alt: sport === "tennis" ? "초록색 테니스 코트와 라켓의 일러스트" : sport === "badminton" ? "파란색 배드민턴 코트와 셔틀콕의 일러스트" : "따뜻한 갈색 농구 코트와 공의 일러스트", author:"Courts Korea", status:"published", featured: index === 0, seo_title:"", seo_description:"", published_at: date, created_at:date, updated_at:date };
});
await writeFile(path.join(root, "posts.json"), JSON.stringify(posts, null, 2), { flag: "wx" });
console.log("Created 6 local preview articles. Production database unchanged.");
