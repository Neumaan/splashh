import {
  themeOverrideSchema,
  type PageDocumentV1Draft,
  type PageScene,
  type PageTheme,
  type ThemeAppearanceValues,
  type ThemeOverride,
  type ThemeSnapshotDocument,
} from "@saas/api-contract";
import { themePresets } from "@saas/config/themes";
import { defaultPageTheme } from "@saas/page-renderer";

/**
 * The T08.01 theme command layer: pure theme-document operations the design
 * panel applies as single undoable page-state edits. Applying a preset
 * replaces the page appearance (including fonts, backdrop, buttons and the
 * declared mode) in one operation while preserving explicit section/block
 * overrides; every reset removes only its own level (CUS-01).
 *
 * T08.02 adds the scene commands: the scene is page-level timing policy that
 * overrides only which backdrop shows (the Day phase renders the light
 * variant's backdrop, Night the dark variant's), so a preset application
 * replaces the backdrop values while the scene keeps deciding when they
 * switch (CUS-02).
 */

/** The theme a document without one renders with: the Peach starter. */
export function documentTheme(document: PageDocumentV1Draft): PageTheme {
  return document.theme ?? defaultPageTheme();
}

/**
 * One timing choice the scene control offers: `undefined` removes the scene
 * so the backdrop follows the theme's appearance variant again; a locked or
 * visitor-local choice creates or replaces the scene.
 */
export type SceneTimingChoice =
  | { readonly timing: "locked"; readonly phase: "day" | "night" }
  | { readonly timing: "visitor-local" }
  | undefined;

/** Sets (or removes) the page-level scene timing policy as one edit. */
export function setSceneTiming(
  document: PageDocumentV1Draft,
  choice: SceneTimingChoice,
): PageDocumentV1Draft {
  if (choice === undefined) {
    if (document.scene === undefined) {
      return document;
    }
    const withoutScene = { ...document };
    delete withoutScene.scene;
    return withoutScene;
  }
  const scene: PageScene = choice;
  return { ...document, scene };
}

/**
 * Replaces one variant's backdrop (the Day phase reads the light variant,
 * the Night phase the dark variant) as one undoable edit.
 */
export function setVariantBackdrop(
  document: PageDocumentV1Draft,
  variant: "light" | "dark",
  backdrop: ThemeAppearanceValues["backdrop"],
): PageDocumentV1Draft {
  const theme = documentTheme(document);
  return {
    ...document,
    theme: {
      ...theme,
      [variant]: { ...theme[variant], backdrop },
    },
  };
}

function presetById(presetId: PageTheme["presetId"]) {
  return themePresets.find((preset) => preset.id === presetId);
}

/**
 * Applies one of the six presets as a single replacement of the page
 * appearance: both variants and the preset's declared default mode, keeping
 * block-type defaults and local section/block overrides.
 */
export function applyThemePreset(
  document: PageDocumentV1Draft,
  presetId: PageTheme["presetId"],
): PageDocumentV1Draft {
  const preset = presetById(presetId);
  if (preset === undefined) {
    return document;
  }
  const current = documentTheme(document);
  return {
    ...document,
    theme: {
      ...current,
      presetId,
      sourceThemeId: undefined,
      mode: preset.defaultMode,
      light: preset.light,
      dark: preset.dark,
    },
  };
}

/**
 * Applies a private theme snapshot: appearance and block-type defaults are
 * copied in (provenance records the source; no linked updates), while local
 * section/block overrides stay.
 */
export function applyThemeSnapshot(
  document: PageDocumentV1Draft,
  snapshot: ThemeSnapshotDocument,
  snapshotId: string,
): PageDocumentV1Draft {
  const current = documentTheme(document);
  return {
    ...document,
    theme: {
      ...current,
      presetId: undefined,
      sourceThemeId: snapshotId,
      mode: snapshot.mode,
      light: snapshot.light,
      dark: snapshot.dark,
      typeDefaults: snapshot.typeDefaults,
    },
  };
}

/**
 * Extracts the private named snapshot from a page theme: appearance and
 * block-type defaults only — never content, local overrides, SEO or
 * publication state.
 */
export function extractThemeSnapshot(
  document: PageDocumentV1Draft,
): ThemeSnapshotDocument {
  const theme = documentTheme(document);
  return {
    mode: theme.mode,
    light: theme.light,
    dark: theme.dark,
    ...(theme.typeDefaults === undefined
      ? {}
      : { typeDefaults: theme.typeDefaults }),
  };
}

/** Edits one of the four palette roles on one variant. */
export function setPaletteRole(
  document: PageDocumentV1Draft,
  variant: "light" | "dark",
  role: "page" | "text" | "accent" | "onAccent",
  color: string,
): PageDocumentV1Draft {
  const theme = documentTheme(document);
  return {
    ...document,
    theme: {
      ...theme,
      [variant]: {
        ...theme[variant],
        palette: { ...theme[variant].palette, [role]: color },
      },
    },
  };
}

/**
 * Sets the page's heading or body font selection (T08.03): a curated family
 * clears any uploaded asset from the slot (the family keeps its own stack),
 * while an uploaded sanitized font asset rides over the curated fallback.
 */
export function setThemeFont(
  document: PageDocumentV1Draft,
  slot: "heading" | "body",
  selection:
    | { readonly curated: PageTheme["light"]["typography"]["headingFont"] }
    | { readonly assetId: string },
): PageDocumentV1Draft {
  const theme = documentTheme(document);
  const fontKey = slot === "heading" ? "headingFont" : "bodyFont";
  const assetKey =
    slot === "heading" ? "headingFontAssetId" : "bodyFontAssetId";
  const patch =
    "curated" in selection
      ? { [fontKey]: selection.curated, [assetKey]: undefined }
      : { [assetKey]: selection.assetId };
  return {
    ...document,
    theme: {
      ...theme,
      light: {
        ...theme.light,
        typography: { ...theme.light.typography, ...patch },
      },
      dark: {
        ...theme.dark,
        typography: { ...theme.dark.typography, ...patch },
      },
    },
  };
}

/** Declares the appearance mode: Fixed light, Fixed dark or Visitor system. */
export function setThemeMode(
  document: PageDocumentV1Draft,
  mode: PageTheme["mode"],
): PageDocumentV1Draft {
  return {
    ...document,
    theme: { ...documentTheme(document), mode },
  };
}

/** The appearance groups that are variant-independent by design. */
export type SharedAppearanceGroup = "typography" | "controls" | "surface";

/**
 * Edits one finite control or decoration opt-in on both variants: the
 * controls are variant-independent, so a visitor-system page keeps one
 * choice across its light and dark appearance.
 */
export function setAppearanceControl(
  document: PageDocumentV1Draft,
  group: SharedAppearanceGroup,
  patch: Record<string, unknown>,
): PageDocumentV1Draft {
  const theme = documentTheme(document);
  return {
    ...document,
    theme: {
      ...theme,
      light: {
        ...theme.light,
        [group]: { ...theme.light[group], ...patch },
      },
      dark: {
        ...theme.dark,
        [group]: { ...theme.dark[group], ...patch },
      },
    },
  };
}

/** Sets (or merges) one block's override entry. */
export function setBlockOverride(
  document: PageDocumentV1Draft,
  blockId: string,
  patch: ThemeOverride,
): PageDocumentV1Draft {
  const theme = documentTheme(document);
  const existing = theme.overrides?.blocks;
  const previous = existing?.[blockId];
  const merged: ThemeOverride = previous
    ? mergeOverrides(previous, patch)
    : patch;
  return {
    ...document,
    theme: {
      ...theme,
      overrides: {
        ...theme.overrides,
        blocks: { ...existing, [blockId]: merged },
      },
    },
  };
}

function mergeOverrides(
  base: ThemeOverride,
  patch: ThemeOverride,
): ThemeOverride {
  return {
    ...(base.palette !== undefined || patch.palette !== undefined
      ? { palette: { ...base.palette, ...patch.palette } }
      : {}),
    ...(base.typography !== undefined || patch.typography !== undefined
      ? { typography: { ...base.typography, ...patch.typography } }
      : {}),
    ...(base.controls !== undefined || patch.controls !== undefined
      ? { controls: { ...base.controls, ...patch.controls } }
      : {}),
    ...(base.surface !== undefined || patch.surface !== undefined
      ? { surface: { ...base.surface, ...patch.surface } }
      : {}),
    ...(patch.backdrop !== undefined || base.backdrop !== undefined
      ? { backdrop: patch.backdrop ?? base.backdrop }
      : {}),
  };
}

/**
 * Removes one property from a block's override (Reset this override). The
 * cleaned record re-derives its type through the shared override schema, so
 * no hand-narrowed shape can drift from the contract.
 */
export function resetBlockOverrideProperty(
  document: PageDocumentV1Draft,
  blockId: string,
  group: "palette" | "typography" | "controls" | "surface",
  property: string,
): PageDocumentV1Draft {
  const theme = documentTheme(document);
  const existing = theme.overrides?.blocks;
  const override = existing?.[blockId];
  if (override === undefined) {
    return document;
  }
  const groupValue = override[group];
  if (groupValue === undefined || !(property in groupValue)) {
    return document;
  }
  const nextRecord: Record<string, unknown> = { ...override };
  const nextGroup: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(groupValue)) {
    if (key !== property) {
      nextGroup[key] = value;
    }
  }
  if (Object.keys(nextGroup).length > 0) {
    nextRecord[group] = nextGroup;
  } else {
    delete nextRecord[group];
  }
  const cleaned = themeOverrideSchema.safeParse(nextRecord);
  if (!cleaned.success || Object.keys(cleaned.data).length === 0) {
    return resetBlockOverride(document, blockId);
  }
  return {
    ...document,
    theme: {
      ...theme,
      overrides: {
        ...theme.overrides,
        blocks: { ...existing, [blockId]: cleaned.data },
      },
    },
  };
}

/** Removes one block's whole override entry (Block reset). */
export function resetBlockOverride(
  document: PageDocumentV1Draft,
  blockId: string,
): PageDocumentV1Draft {
  const theme = documentTheme(document);
  const existing = theme.overrides?.blocks;
  if (existing === undefined || !(blockId in existing)) {
    return document;
  }
  const blocks = { ...existing };
  delete blocks[blockId];
  return {
    ...document,
    theme: {
      ...theme,
      overrides: {
        ...theme.overrides,
        blocks: Object.keys(blocks).length === 0 ? undefined : blocks,
      },
    },
  };
}

/** Removes one section's overrides (Section reset; sections arrive with T08.06). */
export function resetSectionOverrides(
  document: PageDocumentV1Draft,
  sectionId: string,
): PageDocumentV1Draft {
  const theme = documentTheme(document);
  const existing = theme.overrides?.sections;
  if (existing === undefined || !(sectionId in existing)) {
    return document;
  }
  const sections = { ...existing };
  delete sections[sectionId];
  return {
    ...document,
    theme: {
      ...theme,
      overrides: {
        ...theme.overrides,
        sections: Object.keys(sections).length === 0 ? undefined : sections,
      },
    },
  };
}

/**
 * Reset all appearance (CUS-01): the complete Peach starter theme with type
 * defaults, section/block overrides and the scene cleared (T08.02). Content,
 * membership, visibility, schedule snapshots and live state are untouched
 * because only the theme and scene fields are replaced.
 */
export function resetAllAppearance(
  document: PageDocumentV1Draft,
): PageDocumentV1Draft {
  const withoutScene = { ...document };
  delete withoutScene.scene;
  return { ...withoutScene, theme: defaultPageTheme() };
}
