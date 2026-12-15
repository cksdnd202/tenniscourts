/** Preview never changes stored visibility and cannot be enabled in production. */
export const isFutsalPreview = () => process.env.NODE_ENV === "development" && process.env.COURTS_FUTSAL_PREVIEW === "1";
export const courtVisibilityFilter = () => isFutsalPreview() ? "use_or_not.eq.true,and(sport_type.eq.futsal,use_or_not.eq.false)" : "use_or_not.eq.true";
export function previewCourts<T extends { sport_type?: string; use_or_not?: boolean | null }>(courts: T[]): T[] {
 return isFutsalPreview() ? courts.map(c => c.sport_type === "futsal" ? {...c, use_or_not: true} : c) : courts;
}
