/**
 * Next has already decoded the URL segment once. Convert only the remaining
 * encoded colon used by stable chapter IDs; avoid general URI decoding.
 */
export function normalizeChapterId(id: string): string {
  return id.replace(/%3a/gi, ":");
}
