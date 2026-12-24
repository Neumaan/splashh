import { shortLinkSourceCategories } from "@saas/config/short-links";
import type { ShortLinkSourceCategory } from "@saas/config/short-links";

/**
 * Shared click-buffer aggregate shape, field encoding and parsing (T07.03,
 * D112-D113). Memory, Upstash and the Inngest drain use this one codec so the
 * stored field format cannot drift between tiers.
 */
export interface ClickAggregate {
  readonly linkId: string;
  readonly period: string;
  readonly source: ShortLinkSourceCategory;
  readonly count: number;
}

const FIELD_SEPARATOR = "|";
const FIELD_PARTS = 3;
const KNOWN_SOURCES = new Set<string>(shortLinkSourceCategories);

export function isShortLinkSourceCategory(
  value: string,
): value is ShortLinkSourceCategory {
  return KNOWN_SOURCES.has(value);
}

export function clickBufferField(
  entry: Pick<ClickAggregate, "linkId" | "period" | "source">,
): string {
  return [entry.linkId, entry.period, entry.source].join(FIELD_SEPARATOR);
}

function parseCount(raw: unknown): number | undefined {
  const value =
    typeof raw === "number"
      ? raw
      : typeof raw === "string" && raw.trim().length > 0
        ? Number(raw)
        : Number.NaN;
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseClickBufferField(
  field: string,
  raw: unknown,
): ClickAggregate | undefined {
  const parts = field.split(FIELD_SEPARATOR);
  if (parts.length !== FIELD_PARTS) {
    return undefined;
  }
  const [linkId, period, source] = parts;
  if (
    linkId === undefined ||
    period === undefined ||
    source === undefined ||
    linkId.length === 0 ||
    !isShortLinkSourceCategory(source)
  ) {
    return undefined;
  }
  const at = new Date(period);
  if (Number.isNaN(at.getTime())) {
    return undefined;
  }
  const count = parseCount(raw);
  if (count === undefined) {
    return undefined;
  }
  return { linkId, period: at.toISOString(), source, count };
}

export function parseClickBufferHash(raw: unknown): ClickAggregate[] {
  if (!isRecord(raw)) {
    return [];
  }
  const entries: ClickAggregate[] = [];
  for (const [field, value] of Object.entries(raw)) {
    const parsed = parseClickBufferField(field, value);
    if (parsed !== undefined) {
      entries.push(parsed);
    }
  }
  return entries;
}
