import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";
const folder = await mkdtemp(path.join(tmpdir(), "courts-blog-test-"));
for (const file of ["types", "validation", "images"]) {
 const source = (await readFile(`src/lib/blog/${file}.ts`, "utf8")).replace('"mdast-util-from-markdown"', JSON.stringify(createRequire(import.meta.url).resolve("mdast-util-from-markdown")));
 await writeFile(path.join(folder, `${file}.js`), ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText);
}
const require = createRequire(import.meta.url);
const { validateBlogInput } = require(path.join(folder,"validation.js"));
const { getBlogContentImages, assertBlogThumbnail, getBlogEditorBlocks, blogImageMarkdown, blogImageWidth, blogImageCaption } = require(path.join(folder,"images.js"));
const { safeBlogImage, isPublished, isAiGeneratedBlogImage } = require(path.join(folder,"types.js"));
const valid = { title:"테니스 코트 예약 가이드", slug:"court-guide", content:"## 준비하기\n\n함께 운동해요.", sport:"tennis", status:"draft" };
await test("발행 조건과 이미지 URL 검증", () => {
 assert.equal(validateBlogInput(valid).status, "draft");
 assert.throws(() => validateBlogInput({ ...valid, status:"published" }), /요약/);
 assert.throws(() => validateBlogInput({ ...valid, slug:"../../admin" }), /주소/);
 assert.throws(() => validateBlogInput({ ...valid, slug:"category" }), /주소/);
 assert.throws(() => validateBlogInput({ ...valid, sport:"football" }), /종목/);
 assert.throws(() => validateBlogInput({ ...valid, thumbnail_url:"javascript:alert(1)" }), /HTTPS/);
 assert.throws(() => validateBlogInput({ ...valid, title:"a".repeat(151) }), /길이/);
 for (const url of ["javascript:alert(1)", "data:text/html,a", "//evil.test/a", "/\\evil.test/a", "https://user:pass@example.com/a"]) assert.equal(safeBlogImage(url), null);
 assert.equal(safeBlogImage("/api/blog/media/a.png"), "/api/blog/media/a.png");
 assert.equal(isPublished({ status:"draft", published_at:new Date().toISOString() }), false);
 assert.equal(isPublished({ status:"published", published_at:"2999-01-01" }), false);
});
await test("본문 이미지 추출과 대표 이미지 선택 검증", () => {
 const content = '![코트 사진](/court.png)\n\n![같은 사진](/court.png)\n\n![참조 사진][cover]\n\n[cover]: https://example.com/court(1).jpg "설명"\n\n`![코드](/ignored.png)`\n\n```\n![코드 블록](/ignored2.png)\n```\n\n![위험](javascript:alert(1))';
 assert.deepEqual(getBlogContentImages(content), [{url:"/court.png",alt:"코트 사진"},{url:"https://example.com/court(1).jpg",alt:"참조 사진"}]);
 assert.doesNotThrow(() => assertBlogThumbnail({...valid,content,thumbnail_url:"/court.png"}));
 assert.doesNotThrow(() => assertBlogThumbnail({...valid,content,thumbnail_url:"/api/blog/media/independent-cover.png"}));
 assert.doesNotThrow(() => assertBlogThumbnail({...valid,content:"이미지 없는 본문",thumbnail_url:"/api/blog/media/new-cover.png"}));
 assert.doesNotThrow(() => assertBlogThumbnail({...valid,content:"이미지 없는 본문",thumbnail_url:"/api/blog/media/new-cover.png"},{content,thumbnail_url:"/court.png"}));
 assert.doesNotThrow(() => assertBlogThumbnail({...valid,content,thumbnail_url:"/legacy.png"},{content:"기존 글",thumbnail_url:"/legacy.png"}));
 assert.doesNotThrow(() => assertBlogThumbnail({...valid,content:"이미지 삭제",thumbnail_url:"/court.png"}));
 assert.throws(() => assertBlogThumbnail({...valid,thumbnail_url:"javascript:alert(1)"}), /대표 이미지/);
});
await test("이미지 편집 블록의 위치와 대체 설명 왕복 보존", () => {
 const content = '앞 문장\n\n![첫 이미지](/court.png)\n\n중간 문장\n\n![두 번째][photo]\n\n끝 문장\n\n[photo]: /court.png';
 const blocks = getBlogEditorBlocks(content);
 assert.equal(blocks.filter(block => block.type === "image").length, 2);
 assert.equal(blocks.map(block => content.slice(block.start, block.end)).join(""), content);
 const image = blocks.find(block => block.type === "image");
 const alt = '초록 코트 [왼쪽] \"네트\"';
 const updated = content.slice(0, image.start) + blogImageMarkdown(image.url, alt) + content.slice(image.end);
 assert.equal(getBlogEditorBlocks(updated).find(block => block.type === "image").alt, alt);
 assert.ok(updated.endsWith('[photo]: /court.png'));
 assert.equal(getBlogEditorBlocks('`![코드](/code.png)`').filter(block => block.type === "image").length, 0);
 assert.equal(getBlogEditorBlocks("")[0].type, "text");
 assert.throws(() => blogImageMarkdown("javascript:alert(1)", "이미지"), /주소/);
});
await test("본문 이미지 크기 저장과 대체 설명 수정 시 비율 보존", () => {
 const markdown = blogImageMarkdown("/court.png", "코트", 62, '원래 제목');
 const block = getBlogEditorBlocks(markdown).find(block => block.type === "image");
 assert.equal(block.width, 62);
 assert.equal(blogImageWidth(block.title), 62);
 const changed = blogImageMarkdown(block.url, "새 설명", block.width, block.title);
 assert.equal(getBlogEditorBlocks(changed).find(block => block.type === "image").width, 62);
 assert.ok(changed.includes("원래 제목"));
 assert.equal(blogImageWidth(null), 100);
 assert.equal(blogImageWidth("ck-width:999%"), 100);
 assert.equal(blogImageWidth("ck-width:1%"), 20);
 assert.equal(blogImageWidth("ck-width:evil%"), 100);
 assert.equal(getBlogEditorBlocks(blogImageMarkdown("/court.png", "코트", 100, block.title)).find(block => block.type === "image").width, 100);
});
await test("이미지 캡션은 대체 텍스트·너비와 독립적으로 왕복 저장", () => {
 const caption = 'AI로 생성한 이미지입니다 · "코트" [참고] <script>';
 const markdown = blogImageMarkdown("/court.webp?ck_ai=1", "코트와 라켓", 62, "원래 제목", caption);
 const block = getBlogEditorBlocks(markdown).find(block => block.type === "image");
 assert.equal(block.caption, caption);
 assert.equal(block.alt, "코트와 라켓");
 assert.equal(block.width, 62);
 assert.equal(blogImageCaption(block.title), caption);
 const changedAlt = getBlogEditorBlocks(blogImageMarkdown(block.url, "변경한 대체 텍스트", block.width, block.title)).find(block => block.type === "image");
 assert.equal(changedAlt.caption, caption);
 assert.equal(changedAlt.alt, "변경한 대체 텍스트");
 const changedCaption = getBlogEditorBlocks(blogImageMarkdown(block.url, block.alt, 80, block.title, "짧은 캡션")).find(block => block.type === "image");
 assert.equal(changedCaption.caption, "짧은 캡션");
 assert.equal(changedCaption.alt, "코트와 라켓");
 assert.equal(changedCaption.width, 80);
 assert.equal(getBlogEditorBlocks(blogImageMarkdown(block.url, block.alt, block.width, block.title, "")).find(block => block.type === "image").caption, "");
 assert.equal(blogImageCaption("일반 이미지 제목"), "");
 assert.equal(blogImageCaption("ck-caption:%INVALID"), "");
});
await test("AI 이미지 출처 정보는 캡션과 별도로 유지", () => {
 assert.equal(isAiGeneratedBlogImage("/api/blog/media/a.webp?ck_ai=1"), true);
 assert.equal(isAiGeneratedBlogImage("https://example.com/photo.webp?size=2&ck_ai=1"), true);
 assert.equal(isAiGeneratedBlogImage("/api/blog/media/user-upload.webp"), false);
 assert.equal(isAiGeneratedBlogImage("/photo.webp?ck_ai=0"), false);
 assert.equal(getBlogContentImages("![코트](/photo.webp?ck_ai=1)")[0].url, "/photo.webp?ck_ai=1");
});
await test("실제 PostgreSQL에서 RLS, 발행 URL, 최근 30일 인기 순위와 중복 조회 차단 검증", async () => {
 const db = new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]); grant usage on schema public to anon, authenticated, service_role;`);
  const migration = (await readdir("supabase/migrations")).find(n => n.endsWith("_create_editorial_blog.sql"));
  await db.exec(await readFile(`supabase/migrations/${migration}`, "utf8"));
  const insert = `insert into public.blog_posts (slug,title,excerpt,content,sport,status,thumbnail_url,thumbnail_alt,published_at) values ($1,'글 제목','요약','본문','tennis',$2,'https://example.com/a.png','코트 사진',$3)`;
  await db.query(insert, ["public-post","published","2026-01-01T00:00:00Z"]);
  await db.query(insert, ["draft-post","draft",null]);
  await db.query(insert, ["future-post","published","2999-01-01T00:00:00Z"]);
  for (const role of ["anon", "authenticated"]) {
   await db.exec(`set role ${role}`);
   assert.deepEqual((await db.query("select slug from public.blog_posts")).rows, [{ slug:"public-post" }]);
   await assert.rejects(db.query(insert, ["forbidden-post","draft",null]), /permission denied/);
   await assert.rejects(db.exec("update public.blog_posts set title = '공격'"), /permission denied/);
   await assert.rejects(db.exec("delete from public.blog_posts"), /permission denied/);
   await db.exec("reset role");
  }
  await db.exec("set role service_role");
  assert.equal((await db.query("select count(*)::int as count from public.blog_posts")).rows[0].count,3);
  await db.exec("update public.blog_posts set content = '수정된 본문' where slug = 'public-post'");
  await db.exec("update public.blog_posts set status = 'draft' where slug = 'public-post'");
  await assert.rejects(db.exec("update public.blog_posts set slug = 'new-address' where slug = 'public-post'"), /URLs cannot change/);
  await db.exec("reset role");
  await assert.rejects(db.query(insert,["public-post","draft",null]), /duplicate key/);
  const bucket = (await db.query("select public,file_size_limit from storage.buckets where id='blog-media'")).rows[0];
  assert.equal(bucket.public,true); assert.equal(Number(bucket.file_size_limit),5242880);
  const popularityMigration = (await readdir("supabase/migrations")).find(n => n.endsWith("_editorial_blog_popularity.sql"));
  await db.exec(await readFile(`supabase/migrations/${popularityMigration}`, "utf8"));
  assert.deepEqual((await db.query("select * from public.popular_editorial_blog_posts(null)")).rows, []);
  const ids = [];
  for (let i = 0; i < 5; i++) {
    const row = (await db.query(`insert into public.blog_posts (slug,title,excerpt,content,sport,status,thumbnail_url,thumbnail_alt,published_at) values ($1,'인기 글','요약','본문',$2,'published','https://example.com/a.png','코트',now()-make_interval(days => $3)) returning id`, [`rank-${i}`, i === 1 ? "badminton" : "tennis", i])).rows[0];
    ids.push(row.id);
    for (let j = 0; j <= i; j++) await db.query(`insert into public.blog_post_views (post_id,visitor_hash,view_window,viewed_at) values ($1,$2,now(),now())`, [row.id, j.toString(16).padStart(64,"0")]);
  }
  // Older / future events cannot inflate a recent ranking.
  for (let i = 10; i < 30; i++) await db.query(`insert into public.blog_post_views values ($1,$2,now(),now()-interval '31 days')`, [ids[0], i.toString(16).padStart(64,"0")]);
  await db.query(`insert into public.blog_post_views values ($1,$2,now(),now()+interval '1 day')`, [ids[0], "f".repeat(64)]);
  await db.exec("set role service_role");
  const ranks = (await db.query("select * from public.popular_editorial_blog_posts(null)")).rows;
  assert.deepEqual(ranks.map(r => r.post_id), [ids[4],ids[3],ids[2]]);
  assert.deepEqual(ranks.map(r => Number(r.view_count)), [5,4,3]);
  const badminton = (await db.query("select * from public.popular_editorial_blog_posts('badminton')")).rows;
  assert.equal(badminton.length,1); assert.equal(badminton[0].post_id,ids[1]);
  assert.equal((await db.query("select public.record_editorial_blog_view('rank-0',$1) as counted", ["e".repeat(64)])).rows[0].counted,true);
  assert.equal((await db.query("select public.record_editorial_blog_view('rank-0',$1) as counted", ["e".repeat(64)])).rows[0].counted,false);
  assert.equal((await db.query("select public.record_editorial_blog_view('draft-post',$1) as counted", ["e".repeat(64)])).rows[0].counted,false);
  assert.equal((await db.query("select public.record_editorial_blog_view('future-post',$1) as counted", ["e".repeat(64)])).rows[0].counted,false);
  await db.exec("reset role");
  await db.query("update public.blog_posts set status='draft' where id=$1",[ids[4]]);
  assert.deepEqual((await db.query("select * from public.popular_editorial_blog_posts(null)")).rows.map(r => r.post_id), [ids[3],ids[2],ids[0]]);
  for (const role of ["anon","authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.exec("select * from public.blog_post_views"), /permission denied/);
    await assert.rejects(db.exec("select * from public.popular_editorial_blog_posts(null)"), /permission denied/);
    await assert.rejects(db.query("select public.record_editorial_blog_view('rank-0',$1)",["d".repeat(64)]), /permission denied/);
    await db.exec("reset role");
  }

 } finally { await db.close(); }
});
await rm(folder, { recursive:true });
