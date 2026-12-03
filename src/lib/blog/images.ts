import { fromMarkdown } from "mdast-util-from-markdown";
import { safeBlogImage, type BlogInput } from "./types";

export type BlogContentImage = { url: string; alt: string };

/** Parse the same Markdown image syntax as the article renderer, excluding code/HTML. */
export function getBlogContentImages(content: string): BlogContentImage[] {
  const root = fromMarkdown(content);
  const definitions = new Map<string, string>();
  type Node = (typeof root.children)[number];
  const walk = (node: Node | typeof root, visit: (node: Node | typeof root) => void) => {
    visit(node);
    if ("children" in node) for (const child of node.children) walk(child as Node, visit);
  };
  walk(root, node => { if (node.type === "definition") definitions.set(node.identifier, node.url); });
  const images = new Map<string, BlogContentImage>();
  walk(root, node => {
    const raw = node.type === "image" ? node.url : node.type === "imageReference" ? definitions.get(node.identifier) : undefined;
    if (!raw) return;
    const url = safeBlogImage(raw);
    if (!url) return;
    const alt = "alt" in node ? node.alt?.trim() ?? "" : "";
    if (!images.has(url) || (!images.get(url)!.alt && alt)) images.set(url, { url, alt });
  });
  return [...images.values()];
}

export function assertBlogThumbnail(input: BlogInput) {
  // A cover may be selected from the body or uploaded independently.
  if (input.thumbnail_url && !safeBlogImage(input.thumbnail_url)) throw new Error("올바른 대표 이미지 주소를 입력해 주세요.");
}

export type BlogEditorBlock =
  | { type: "text"; start: number; end: number; text: string }
  | { type: "image"; start: number; end: number; url: string; alt: string; title: string; width: number; caption: string };

/** Preserve source offsets so editing one image never rewrites the surrounding Markdown. */
export function getBlogEditorBlocks(content: string): BlogEditorBlock[] {
  const root = fromMarkdown(content);
  const definitions = new Map<string, string>();
  const titles = new Map<string, string>();
  type Node = (typeof root.children)[number];
  const walk = (node: Node | typeof root, visit: (node: Node | typeof root) => void) => {
    visit(node);
    if ("children" in node) for (const child of node.children) walk(child as Node, visit);
  };
  walk(root, node => { if (node.type === "definition") { definitions.set(node.identifier, node.url); titles.set(node.identifier, node.title ?? ""); } });
  const images: Extract<BlogEditorBlock, { type: "image" }>[] = [];
  walk(root, node => {
    const raw = node.type === "image" ? node.url : node.type === "imageReference" ? definitions.get(node.identifier) : undefined;
    const url = raw && safeBlogImage(raw);
    const title = node.type === "image" ? node.title ?? "" : node.type === "imageReference" ? titles.get(node.identifier) ?? "" : "";
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (url && start !== undefined && end !== undefined) images.push({ type: "image", start, end, url, alt: "alt" in node ? node.alt ?? "" : "", title, width: blogImageWidth(title), caption: blogImageCaption(title) });
  });
  const blocks: BlogEditorBlock[] = [];
  let cursor = 0;
  for (const image of images.sort((a, b) => a.start - b.start)) {
    blocks.push({ type: "text", start: cursor, end: image.start, text: content.slice(cursor, image.start) }, image);
    cursor = image.end;
  }
  blocks.push({ type: "text", start: cursor, end: content.length, text: content.slice(cursor) });
  return blocks;
}

export function blogImageWidth(title?: string | null) {
  const match = title?.match(/(?:^|\s)ck-width:(\d+)%$/);
  return match ? Math.max(20, Math.min(100, Number(match[1]))) : 100;
}

export function blogImageCaption(title?: string | null) {
  const match = title?.match(/(?:^|\s)ck-caption:([^\s]*)/);
  if (!match) return "";
  try { return decodeURIComponent(match[1]); }
  catch { return ""; }
}

export function blogImageMarkdown(url: string, alt: string, width = 100, originalTitle = "", caption?: string) {
  const safe = safeBlogImage(url);
  if (!safe) throw new Error("올바른 이미지 주소가 아닙니다.");
  const escapedAlt = alt.replace(/\\/g, "\\\\").replace(/\[/g, "\\[").replace(/\]/g, "\\]").replace(/[\r\n]+/g, " ");
  const title = originalTitle.replace(/(?:^|\s)ck-width:\d+%$/, "").replace(/(?:^|\s)ck-caption:[^\s]*/g, "").trim();
  const captionValue = (caption ?? blogImageCaption(originalTitle)).replace(/[\r\n]+/g, " ").slice(0, 300);
  const metadata = [title, captionValue ? `ck-caption:${encodeURIComponent(captionValue)}` : "", width < 100 ? `ck-width:${Math.max(20, Math.min(100, Math.round(width)))}%` : ""].filter(Boolean).join(" ");
  const suffix = metadata ? ` "${metadata.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : "";
  return `![${escapedAlt}](<${safe.replace(/</g, "%3C").replace(/>/g, "%3E")}>${suffix})`;
}
