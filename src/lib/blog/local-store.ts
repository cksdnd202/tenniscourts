import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { BlogPost } from "./types";
// Explicit opt-in only: never fall back to local data on a production DB error.
export function isLocalBlogEnabled() { return process.env.NODE_ENV === "development" && process.env.BLOG_LOCAL_STORE === "1"; }
export const localBlogDirectory = path.join(process.cwd(), ".local", "blog");
const file = path.join(localBlogDirectory, "posts.json");
export async function readLocalPosts(): Promise<BlogPost[]> {
  try { return JSON.parse(await readFile(file, "utf8")) as BlogPost[]; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; throw error; }
}
let pending: Promise<unknown> = Promise.resolve();
export function mutateLocalPosts<T>(update: (posts: BlogPost[]) => { posts: BlogPost[]; result: T }): Promise<T> {
  const work = pending.catch(() => undefined).then(async () => {
    const { posts, result } = update(await readLocalPosts());
    await mkdir(localBlogDirectory, { recursive: true });
    const temp = `${file}.${crypto.randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify(posts, null, 2));
    await rename(temp, file);
    return result;
  });
  pending = work;
  return work;
}
