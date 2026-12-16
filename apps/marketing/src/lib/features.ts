import type { MarketingAction } from "./actions";
import { assertNonEmpty } from "./validation";

/**
 * Shared feature overview and detail-page contract (T05.11, D219, D225, D226).
 *
 * This module defines the five phase-one feature areas and validates caller-
 * supplied catalog entries. Spec 16 owns positioning, copy, and publication
 * inventory; `apps/marketing` does not publish `/features` routes or product
 * claims until approved content and assets arrive (O-S5-02, O-S5-05).
 */

export const FEATURE_AREA_IDS = [
  "pages",
  "newsletter",
  "quizzes",
  "booking",
  "analytics",
] as const;

export type FeatureAreaId = (typeof FEATURE_AREA_IDS)[number];

interface FeatureImage {
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
}

interface FeatureBenefit {
  readonly title: string;
  readonly description: string;
}

interface FeatureStep {
  readonly title: string;
  readonly description: string;
}

export interface FeatureDetailEntry {
  readonly id: FeatureAreaId;
  readonly name: string;
  readonly href: string;
  readonly eyebrow?: string | undefined;
  readonly headline: string;
  readonly summary: string;
  readonly description: string;
  readonly image: FeatureImage | null;
  readonly cta: MarketingAction;
  readonly secondaryCta?: MarketingAction | undefined;
  readonly benefits: readonly FeatureBenefit[];
  readonly howItWorks: readonly FeatureStep[];
  readonly relatedIds: readonly FeatureAreaId[];
}

export function isFeatureAreaId(value: string): value is FeatureAreaId {
  return (FEATURE_AREA_IDS as readonly string[]).includes(value);
}

function assertFeatureField(value: string, fieldName: string): void {
  assertNonEmpty(value, `Feature ${fieldName}`);
}

function assertPositiveInteger(value: number, fieldName: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(
      `Feature ${fieldName} must be a positive integer to prevent layout shift.`,
    );
  }
}

function validateFeatureImage(
  image: FeatureImage | null,
  id: FeatureAreaId,
): void {
  if (image === null) {
    return;
  }
  assertFeatureField(image.src, `${id}.image.src`);
  assertFeatureField(image.alt, `${id}.image.alt`);
  assertPositiveInteger(image.width, `${id}.image.width`);
  assertPositiveInteger(image.height, `${id}.image.height`);
}

function validateFeatureSections(entry: FeatureDetailEntry): void {
  const { id } = entry;
  if (entry.benefits.length === 0) {
    throw new Error(`Feature ${id}.benefits must contain at least one item.`);
  }
  for (const [index, benefit] of entry.benefits.entries()) {
    assertFeatureField(benefit.title, `${id}.benefits[${String(index)}].title`);
    assertFeatureField(
      benefit.description,
      `${id}.benefits[${String(index)}].description`,
    );
  }
  if (entry.howItWorks.length === 0) {
    throw new Error(`Feature ${id}.howItWorks must contain at least one step.`);
  }
  for (const [index, step] of entry.howItWorks.entries()) {
    assertFeatureField(step.title, `${id}.howItWorks[${String(index)}].title`);
    assertFeatureField(
      step.description,
      `${id}.howItWorks[${String(index)}].description`,
    );
  }
}

function validateFeatureEntry(entry: FeatureDetailEntry): void {
  const { id } = entry;
  assertFeatureField(entry.name, `${id}.name`);
  assertFeatureField(entry.href, `${id}.href`);
  assertFeatureField(entry.headline, `${id}.headline`);
  assertFeatureField(entry.summary, `${id}.summary`);
  assertFeatureField(entry.description, `${id}.description`);
  assertFeatureField(entry.cta.label, `${id}.cta.label`);
  assertFeatureField(entry.cta.href, `${id}.cta.href`);
  if (entry.secondaryCta !== undefined) {
    assertFeatureField(entry.secondaryCta.label, `${id}.secondaryCta.label`);
    assertFeatureField(entry.secondaryCta.href, `${id}.secondaryCta.href`);
  }
  validateFeatureImage(entry.image, id);
  validateFeatureSections(entry);
}

function validateRelatedReferences(
  entry: FeatureDetailEntry,
  knownIds: ReadonlySet<FeatureAreaId>,
): void {
  const seen = new Set<FeatureAreaId>();
  for (const relatedId of entry.relatedIds) {
    if (relatedId === entry.id) {
      throw new Error(
        `Feature ${entry.id} cannot reference itself as related.`,
      );
    }
    if (seen.has(relatedId)) {
      throw new Error(
        `Feature ${entry.id} lists duplicate related feature "${relatedId}".`,
      );
    }
    if (!knownIds.has(relatedId)) {
      throw new Error(
        `Feature ${entry.id} references unknown related feature "${relatedId}".`,
      );
    }
    seen.add(relatedId);
  }
}

/**
 * Validates a caller-supplied catalog of feature entries so both the overview
 * and detail templates fail fast on missing copy, unsized images, or broken
 * cross-links.
 */
export function validateFeatureCatalog(
  entries: readonly FeatureDetailEntry[],
): void {
  if (entries.length === 0) {
    throw new Error("Feature catalog must not be empty.");
  }

  const seenIds = new Set<FeatureAreaId>();
  const seenHrefs = new Set<string>();

  for (const entry of entries) {
    if (seenIds.has(entry.id)) {
      throw new Error(`Duplicate feature id "${entry.id}".`);
    }
    if (seenHrefs.has(entry.href)) {
      throw new Error(`Duplicate feature href "${entry.href}".`);
    }
    seenIds.add(entry.id);
    seenHrefs.add(entry.href);
    validateFeatureEntry(entry);
  }

  for (const entry of entries) {
    validateRelatedReferences(entry, seenIds);
  }
}

/** Resolves related entries for a feature in declared order, omitting unknown or self-links. */
export function resolveRelatedFeatures(
  id: FeatureAreaId,
  entries: readonly FeatureDetailEntry[],
): readonly FeatureDetailEntry[] {
  const byId = new Map<FeatureAreaId, FeatureDetailEntry>(
    entries.map((entry) => [entry.id, entry]),
  );
  const current = byId.get(id);
  if (current === undefined) {
    return [];
  }

  const resolved: FeatureDetailEntry[] = [];
  const seen = new Set<FeatureAreaId>();
  for (const relatedId of current.relatedIds) {
    if (relatedId === id || seen.has(relatedId)) {
      continue;
    }
    const target = byId.get(relatedId);
    if (target !== undefined) {
      seen.add(relatedId);
      resolved.push(target);
    }
  }
  return resolved;
}
