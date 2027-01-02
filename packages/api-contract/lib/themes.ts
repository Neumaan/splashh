import { limits } from "@saas/config/limits";
import { oc } from "@orpc/contract";
import { z } from "zod";

import { declaredErrors } from "./errors";
import { themeTypeDefaultsSchema } from "./page-document";
import { themeAppearanceValuesSchema, themeModeSchema } from "./theme";

/**
 * The private named theme snapshot contract (T08.01, CUS-01): owner-scoped
 * copies of a page theme's appearance and block-type defaults — never
 * content, local overrides, SEO or publication state, with no linked updates
 * and no public sharing. The 50-per-creator quota and 80-character name cap
 * come from `@saas/config/limits`; saving under a taken name is an explicit
 * `name_taken` outcome so the client offers Replace or Save as new.
 */

/** Private snapshot names are unique per creator, up to 80 characters. */
export const themeSnapshotNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(limits.themes.nameMaxChars);
export type ThemeSnapshotName = z.infer<typeof themeSnapshotNameSchema>;

/**
 * The copied values: the declared mode, both complete variants and the
 * block-type defaults. Provenance fields (`presetId`, `sourceThemeId`) and
 * local section/block overrides are never copied into a snapshot.
 */
export const themeSnapshotDocumentSchema = z.strictObject({
  mode: themeModeSchema,
  light: themeAppearanceValuesSchema,
  dark: themeAppearanceValuesSchema,
  typeDefaults: themeTypeDefaultsSchema.optional(),
});
export type ThemeSnapshotDocument = z.infer<typeof themeSnapshotDocumentSchema>;

/** Current availability of one asset a snapshot references. */
export const themeSnapshotAssetSchema = z.strictObject({
  assetId: z.uuid(),
  ready: z.boolean(),
});
export type ThemeSnapshotAssetView = z.infer<typeof themeSnapshotAssetSchema>;

export const themeSnapshotViewSchema = z.strictObject({
  id: z.uuid(),
  name: themeSnapshotNameSchema,
  theme: themeSnapshotDocumentSchema,
  assets: z.array(themeSnapshotAssetSchema),
  updatedAt: z.iso.datetime(),
});
export type ThemeSnapshotView = z.infer<typeof themeSnapshotViewSchema>;

export const themesListInputSchema = z.strictObject({});
export type ThemesListInput = z.infer<typeof themesListInputSchema>;

export const themesListOutputSchema = z.strictObject({
  snapshots: z.array(themeSnapshotViewSchema),
});
export type ThemesListOutput = z.infer<typeof themesListOutputSchema>;

export const themesGetInputSchema = z.strictObject({
  themeId: z.uuid(),
});
export type ThemesGetInput = z.infer<typeof themesGetInputSchema>;

export const themesDeleteInputSchema = z.strictObject({
  themeId: z.uuid(),
});
export type ThemesDeleteInput = z.infer<typeof themesDeleteInputSchema>;

export const themesDeleteOutputSchema = z.strictObject({
  deleted: z.literal(true),
});
export type ThemesDeleteOutput = z.infer<typeof themesDeleteOutputSchema>;

/**
 * One save: creating a new snapshot, or explicitly replacing an existing one
 * the creator chose after a `name_taken` refusal.
 */
export const themesSaveInputSchema = z.discriminatedUnion("operation", [
  z.strictObject({
    operation: z.literal("create"),
    name: themeSnapshotNameSchema,
    theme: themeSnapshotDocumentSchema,
  }),
  z.strictObject({
    operation: z.literal("replace"),
    themeId: z.uuid(),
    name: themeSnapshotNameSchema,
    theme: themeSnapshotDocumentSchema,
  }),
]);
export type ThemesSaveInput = z.infer<typeof themesSaveInputSchema>;

/** The explicit refusals a save can produce (Replace or Save as new, retry). */
export const themesSaveOutputSchema = z.union([
  z.strictObject({
    status: z.literal("saved"),
    snapshot: themeSnapshotViewSchema,
  }),
  z.strictObject({
    status: z.literal("name_taken"),
    name: themeSnapshotNameSchema,
  }),
  z.strictObject({ status: z.literal("quota_exceeded") }),
  z.strictObject({ status: z.literal("asset_unavailable"), assetId: z.uuid() }),
]);
export type ThemesSaveOutput = z.infer<typeof themesSaveOutputSchema>;

export const themesContract = {
  list: oc
    .route({
      method: "POST",
      path: "/themes/list",
      summary: "List the owner's private named theme snapshots",
    })
    .input(themesListInputSchema)
    .output(themesListOutputSchema)
    .errors(declaredErrors),
  get: oc
    .route({
      method: "POST",
      path: "/themes/get",
      summary:
        "Read one private theme snapshot with current asset availability",
    })
    .input(themesGetInputSchema)
    .output(themeSnapshotViewSchema)
    .errors(declaredErrors),
  save: oc
    .route({
      method: "POST",
      path: "/themes/save",
      summary: "Create or explicitly replace a private named theme snapshot",
    })
    .input(themesSaveInputSchema)
    .output(themesSaveOutputSchema)
    .errors(declaredErrors),
  delete: oc
    .route({
      method: "POST",
      path: "/themes/delete",
      summary: "Delete a private theme snapshot, releasing its references",
    })
    .input(themesDeleteInputSchema)
    .output(themesDeleteOutputSchema)
    .errors(declaredErrors),
};

/**
 * Collects the media assets a snapshot document references: the ready
 * uploaded still-image backdrops of both variants. The server acquires
 * these references when saving (T08.01).
 */
export function collectThemeSnapshotAssetIds(
  theme: ThemeSnapshotDocument,
): readonly string[] {
  const assetIds: string[] = [];
  for (const variant of ["light", "dark"] as const) {
    const backdrop = theme[variant].backdrop;
    if (backdrop.kind === "image") {
      assetIds.push(backdrop.assetId);
    }
    const typography = theme[variant].typography;
    if (typography.headingFontAssetId !== undefined) {
      assetIds.push(typography.headingFontAssetId);
    }
    if (typography.bodyFontAssetId !== undefined) {
      assetIds.push(typography.bodyFontAssetId);
    }
  }
  if (theme.typeDefaults !== undefined) {
    for (const override of Object.values(theme.typeDefaults)) {
      if (override.typography?.headingFontAssetId !== undefined) {
        assetIds.push(override.typography.headingFontAssetId);
      }
      if (override.typography?.bodyFontAssetId !== undefined) {
        assetIds.push(override.typography.bodyFontAssetId);
      }
    }
  }
  return assetIds;
}
