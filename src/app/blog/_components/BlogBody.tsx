import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Image from "next/image";
import { blogImageWidth, blogImageCaption } from "@/lib/blog/images";
import { safeBlogImage } from "@/lib/blog/types";
import styles from "../blog.module.css";
export function BlogBody({ content }: { content: string }) {
  return <div className={styles.prose}><Markdown remarkPlugins={[remarkGfm]} skipHtml components={{
    h1: ({ children }) => <h2>{children}</h2>,
    a: ({ href, children }) => <a href={href} rel="noopener noreferrer">{children}</a>,
    p: ({ children, node }) => node?.children.some(child => child.type === "element" && child.tagName === "img") ? <div>{children}</div> : <p>{children}</p>,
    img: ({ src, alt, title }) => typeof src === "string" && safeBlogImage(src) ? <figure className={styles.bodyImageFrame} style={{ width: `${blogImageWidth(title)}%` }}><Image src={src} alt={alt || ""} width={1440} height={960} unoptimized sizes="(max-width: 760px) 100vw, 760px" className={styles.bodyImage} />{blogImageCaption(title) ? <figcaption className={styles.imageCaption}>{blogImageCaption(title)}</figcaption> : null}</figure> : null,
    table: ({ children }) => <div className={styles.tableWrap}><table>{children}</table></div>,
  }}>{content}</Markdown></div>;
}
