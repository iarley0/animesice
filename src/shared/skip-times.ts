export type SkipSegmentType = "op" | "ed";

export interface SkipSegment {
  type: SkipSegmentType;
  start: number;
  end: number;
}

export function normalizeSkipSegments(
  raw: unknown,
  maxDuration?: number,
): SkipSegment[] {
  if (!Array.isArray(raw)) return [];
  const valid: SkipSegment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const type = record.type;
    const start = record.start;
    const end = record.end;
    if (
      (type === "op" || type === "ed") &&
      typeof start === "number" &&
      typeof end === "number" &&
      Number.isFinite(start) &&
      Number.isFinite(end) &&
      start >= 0 &&
      start < end &&
      (maxDuration === undefined || end <= maxDuration)
    ) {
      valid.push({ type, start, end });
    }
  }

  valid.sort((a, b) => a.start - b.start || a.end - b.end);

  const deduped: SkipSegment[] = [];
  const lastEndByType: Partial<Record<SkipSegmentType, number>> = {};
  for (const segment of valid) {
    const previousEnd = lastEndByType[segment.type];
    if (previousEnd !== undefined && segment.start < previousEnd) continue;
    deduped.push(segment);
    lastEndByType[segment.type] = segment.end;
  }
  return deduped;
}

export function findActiveSkipSegment(
  segments: readonly SkipSegment[],
  currentTime: number,
): SkipSegment | null {
  if (!Number.isFinite(currentTime)) return null;
  for (const segment of segments) {
    if (currentTime >= segment.start && currentTime < segment.end) {
      return segment;
    }
  }
  return null;
}

export function skipTargetTime(
  segment: SkipSegment,
  mediaDuration: number,
): number {
  if (
    Number.isFinite(mediaDuration) &&
    mediaDuration > 0 &&
    segment.end >= mediaDuration
  ) {
    return Math.max(segment.start, Math.max(0, mediaDuration - 0.1));
  }
  return segment.end;
}

export function skipSegmentLabel(type: SkipSegmentType): string {
  return type === "op" ? "Pular abertura" : "Pular encerramento";
}
