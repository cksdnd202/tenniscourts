import { BLOG_LABELS, type BlogSport } from "@/lib/blog/types";
import styles from "../blog.module.css";

export function BlogSportChip({ sport }: { sport: BlogSport }) {
  return <span className={styles.category} data-sport={sport}>{BLOG_LABELS[sport]}</span>;
}
