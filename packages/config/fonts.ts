/**
 * The Spec 8 curated font library (T08.03, CUS-03): the six confirmed
 * families, their licence records and the measured bytes of every shipped
 * self-hosted subset file. The contract, renderer, editor and publish review
 * read this module instead of writing literals.
 *
 * Public delivery is self-hosted first-party only: no request ever goes to a
 * third-party font host, and a page loads only the families its theme uses
 * (the host ships @font-face rules; browsers fetch just the subset files the
 * rendered text resolves to).
 *
 * `delivered` is a delivery fact, not a product choice: the four families
 * beyond the two platform faces (D219) ship only after the written D54
 * licence exception is recorded (O-S8-06 — every family is OFL-1.1, which the
 * automatic allowance does not cover). Until their files ship, publish review
 * blocks a theme that selects one; the published choice is never silently
 * substituted with another family.
 */

/** The curated library's six confirmed families, in catalogue order. */
export const curatedFontFamilyKeys = [
  "bricolage-grotesque",
  "dm-sans",
  "playfair-display",
  "lora",
  "space-mono",
  "noto-sans-devanagari",
] as const;
export type CuratedFontFamilyKey = (typeof curatedFontFamilyKeys)[number];

/** The scripts the library promises; other scripts render through system fallbacks. */
export const fontScriptKinds = ["latin", "devanagari"] as const;
export type FontScriptKind = (typeof fontScriptKinds)[number];

/** The family used as the Devanagari fallback when a selected face lacks the script. */
export const curatedFontFallbackFamily: CuratedFontFamilyKey =
  "noto-sans-devanagari";

/** The licence that governs every family in the curated library. */
export const curatedFontLicenceId = "OFL-1.1" as const;

export interface CuratedFontFamily {
  readonly key: CuratedFontFamilyKey;
  /** The family name shown to creators. */
  readonly name: string;
  /** The scripts the family's own files cover. */
  readonly scripts: readonly FontScriptKind[];
  /**
   * Whether the family's subset files are shipped on the public host. The
   * four non-platform families await the written D54 licence exception
   * (O-S8-06) and stay blocked in publish review until their files ship.
   */
  readonly delivered: boolean;
}

export const curatedFontFamilies: readonly CuratedFontFamily[] = [
  {
    key: "bricolage-grotesque",
    name: "Bricolage Grotesque",
    scripts: ["latin"],
    delivered: true,
  },
  {
    key: "dm-sans",
    name: "DM Sans",
    scripts: ["latin"],
    delivered: true,
  },
  {
    key: "playfair-display",
    name: "Playfair Display",
    scripts: ["latin"],
    delivered: false,
  },
  { key: "lora", name: "Lora", scripts: ["latin"], delivered: false },
  {
    key: "space-mono",
    name: "Space Mono",
    scripts: ["latin"],
    delivered: false,
  },
  {
    key: "noto-sans-devanagari",
    name: "Noto Sans Devanagari",
    scripts: ["latin", "devanagari"],
    delivered: false,
  },
];

/** One shipped self-hosted subset file of a delivered family. */
export interface CuratedFontFace {
  readonly family: CuratedFontFamilyKey;
  /** The CSS family name the public host's @font-face rules register. */
  readonly familyName: string;
  readonly subset: FontScriptKind;
  /** The measured shipped file size in bytes; apps/marketing tests verify it against the built asset. */
  readonly byteLength: number;
}

/**
 * The shipped subset files. Today these are the platform's two variable
 * faces (D219), delivered through `@saas/ui/fonts.css`; the entries carry the
 * measured bytes the cold-load budget counts. Curated variable files follow
 * library policy; uploads are static WOFF2 only.
 */
export const curatedFontFaces: readonly CuratedFontFace[] = [
  {
    family: "bricolage-grotesque",
    familyName: "Bricolage Grotesque Variable",
    subset: "latin",
    byteLength: 41248,
  },
  {
    family: "dm-sans",
    familyName: "DM Sans Variable",
    subset: "latin",
    byteLength: 36932,
  },
];

export interface CuratedFontLicenceRecord {
  readonly licenceId: typeof curatedFontLicenceId;
  /** Where the public host serves the licence text accompanying the shipped files. */
  readonly documentPath: string;
}

/** The licence record preserved for every family's shipped files (OFL redistribution obligation). */
export const curatedFontLicenceRecords: Readonly<
  Record<CuratedFontFamilyKey, CuratedFontLicenceRecord>
> = {
  "bricolage-grotesque": {
    licenceId: curatedFontLicenceId,
    documentPath: "/licenses/fonts/bricolage-grotesque/OFL.txt",
  },
  "dm-sans": {
    licenceId: curatedFontLicenceId,
    documentPath: "/licenses/fonts/dm-sans/OFL.txt",
  },
  "playfair-display": {
    licenceId: curatedFontLicenceId,
    documentPath: "/licenses/fonts/playfair-display/OFL.txt",
  },
  lora: {
    licenceId: curatedFontLicenceId,
    documentPath: "/licenses/fonts/lora/OFL.txt",
  },
  "space-mono": {
    licenceId: curatedFontLicenceId,
    documentPath: "/licenses/fonts/space-mono/OFL.txt",
  },
  "noto-sans-devanagari": {
    licenceId: curatedFontLicenceId,
    documentPath: "/licenses/fonts/noto-sans-devanagari/OFL.txt",
  },
};

/** True when the family's subset files are shipped on the public host. */
export function isCuratedFontFamilyDelivered(
  key: CuratedFontFamilyKey,
): boolean {
  return curatedFontFamilies.some(
    (family) => family.key === key && family.delivered,
  );
}

/** Every catalogued family whose own files do not cover the script. */
export function curatedFamiliesMissingScript(
  script: FontScriptKind,
): readonly CuratedFontFamilyKey[] {
  return curatedFontFamilies
    .filter((family) => !family.scripts.includes(script))
    .map((family) => family.key);
}

/**
 * The measured initial font bytes a published page using these families
 * fetches on a cold load: one shipped latin subset per distinct family, plus
 * the fallback family's shipped devanagari subset whenever a used family
 * lacks that script (the automatically fetched fallback subset counts toward
 * D223's ceiling even before Devanagari text appears).
 */
export function curatedFontColdLoadBytes(
  families: readonly CuratedFontFamilyKey[],
): number {
  const used = [...new Set(families)];
  let bytes = 0;
  for (const key of used) {
    for (const face of curatedFontFaces) {
      if (face.family === key && face.subset === "latin") {
        bytes += face.byteLength;
      }
    }
  }
  const fallbackNeeded = used.some((key) =>
    curatedFamiliesMissingScript("devanagari").includes(key),
  );
  if (fallbackNeeded) {
    for (const face of curatedFontFaces) {
      if (
        face.family === curatedFontFallbackFamily &&
        face.subset === "devanagari"
      ) {
        bytes += face.byteLength;
      }
    }
  }
  return bytes;
}
