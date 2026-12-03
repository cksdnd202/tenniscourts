// End-to-end checks are confined to the explicitly enabled local file store.
import assert from "node:assert/strict";
import http from "node:http";
import { readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
const base = "http://127.0.0.1:3000";
const initial = await fetch(`${base}/api/admin/blog`);
assert.equal(initial.headers.get("x-blog-store"), "local", "Refusing writes outside isolated local preview");
assert.equal(initial.status, 200);
const slug = `local-check-${crypto.randomUUID()}`;
const payload = { title: "로컬 저장 검증", slug, excerpt: "검색과 발행을 확인하는 임시 로컬 글입니다.", content: "## 안전한 본문\n\n<script>alert('xss')</script>\n\n[unsafe](javascript:alert(1))\n\n본문 확인용 문장\n\n![Courts Korea](/courtskroea_ogimg.png)", sport: "basketball", status: "draft", author: "Courts Korea", thumbnail_url: "/courtskroea_ogimg.png", thumbnail_alt: "Courts Korea", featured: false, seo_title: "로컬 SEO 검증", seo_description: "검색 설명 확인" };
let id; let uploaded;
async function save(body, method = "POST") {
 const response = await fetch(`${base}/api/admin/blog`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
 return { status: response.status, body: await response.json() };
}
try {
 let result = await save(payload); assert.equal(result.status,201); let post = result.body.post; id = post.id;
 assert.equal((await fetch(`${base}/blog/${slug}`)).status,404,"draft detail must be 404");
 assert.equal((await (await fetch(`${base}/api/blog/search?q=${slug}`)).json()).total,0);
 const revised = await save({ ...post, content: `${post.content}\n\n수정된 문장` }, "PUT"); assert.equal(revised.status,200);
 assert.equal((await save({ ...post, title: "stale edit" }, "PUT")).status,400,"stale edits must be rejected");
 post = revised.body.post;
 assert.equal((await save(payload)).status,400,"duplicate slug must be rejected");
 const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jp1kAAAAASUVORK5CYII=", "base64");
 const form = new FormData(); form.set("file",new File([image],"thumbnail.png",{type:"image/png"}));
 const upload = await fetch(`${base}/api/admin/blog/media`,{method:"POST",body:form}); assert.equal(upload.status,201); uploaded = (await upload.json()).url;
 const fetched = await fetch(`${base}${uploaded}`); assert.equal(fetched.headers.get("content-type"),"image/png"); assert.deepEqual(Buffer.from(await fetched.arrayBuffer()),image);
 const invalid = new FormData(); invalid.set("file", new File(["<svg><script/></svg>"],"bad.png",{type:"image/png"}));
 assert.equal((await fetch(`${base}/api/admin/blog/media`,{method:"POST",body:invalid})).status,400);
 result = await save({ ...post, status:"published", thumbnail_url:uploaded, content:`${post.content}\n\n![업로드 이미지](${uploaded})` },"PUT"); assert.equal(result.status,200); post = result.body.post;
 const article = await fetch(`${base}/blog/${slug}`); assert.equal(article.status,200);
 const html = await article.text();
 assert.match(html, /<link rel="canonical" href="https:\/\/courtskorea.com\/blog\/local-check-/);
 assert.match(html, /property="og:type" content="article"/); assert.match(html,/name="description" content="검색 설명 확인"/);
 assert.match(html, /application\/ld\+json/); assert.match(html,/BlogPosting/); assert.match(html,/BreadcrumbList/);
 assert.match(html, /<h2>安全한 본문<\/h2>|<h2>안전한 본문<\/h2>/); assert.match(html, /수정된 문장/);
 assert.ok(!/<script>alert\('xss'\)<\/script>/.test(html)); assert.ok(!/href="javascript:/.test(html));
 const search = await (await fetch(`${base}/api/blog/search?q=${encodeURIComponent("로컬 저장 검증")}&sport=basketball`)).json();
 assert.equal(search.total,1); assert.equal(search.posts[0].id,id); assert.ok(!("content" in search.posts[0]));
 assert.equal((await save({ ...post, slug:`${slug}-changed` },"PUT")).status,400,"published URL must remain stable");
 result = await save({ ...post, status:"draft" },"PUT"); assert.equal(result.status,200);
 assert.equal((await fetch(`${base}/blog/${slug}`)).status,404);
 assert.equal((await fetch(`${base}/blog/category/football`)).status,404);
 assert.equal((await fetch(`${base}/blog?page=999`)).status,404);
 const unauthorized = await new Promise((resolve, reject) => {
  const req = http.get(`${base}/api/admin/blog`, { headers: { Host: "courtskorea.com" } }, res => { res.resume(); resolve(res.statusCode); });
  req.on("error", reject);
 });
 assert.equal(unauthorized,401);
 const crossOrigin = await fetch(`${base}/api/admin/blog`,{method:"POST",headers:{Origin:"https://unrelated.example","Content-Type":"application/json"},body:JSON.stringify(payload)});
 assert.equal(crossOrigin.status,403);
 console.log("PASS: draft→edit→image upload→publish→SSR/SEO/search→unpublish; duplicate/stale/unsafe input and unauthorized requests rejected.");
} finally {
 // Remove only records/assets created by this check; preserve other local edits.
 if (id) {
  const file = path.join(process.cwd(),".local/blog/posts.json");
  const posts = JSON.parse(await readFile(file,"utf8"));
  const temp = `${file}.check.tmp`;
  await writeFile(temp,JSON.stringify(posts.filter(p => p.id !== id),null,2)); await rename(temp,file);
 }
 if (uploaded) { const { unlink } = await import("node:fs/promises"); await unlink(path.join(process.cwd(),".local/blog/media",path.basename(uploaded))).catch(()=>{}); }
}
