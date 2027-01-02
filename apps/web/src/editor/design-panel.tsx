import type {
  BlockType,
  PageDocumentV1Draft,
  PageTheme,
  PageScene,
  ThemeAppearanceValues,
  ThemeOverride,
  ThemeSnapshotView,
} from "@saas/api-contract";
import {
  curatedFontFamilies,
  isCuratedFontFamilyDelivered,
  type CuratedFontFamily,
} from "@saas/config/fonts";
import { limits } from "@saas/config/limits";
import {
  themeAlignments,
  themeBlockGaps,
  themeBodySizes,
  themeButtonHeights,
  themeContentWidths,
  themeCornerStyles,
  themeEntrances,
  themeGradientAngleDefault,
  themeGradientAngleMax,
  themeLinkStyles,
  themeOverlayOpacityMaxPercent,
  themeOverlayOpacityStepPercent,
  themePresets,
  themeShadowStyles,
} from "@saas/config/themes";
import {
  resolveThemeAppearance,
  type ThemePropertySource,
} from "@saas/page-renderer";
import {
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Input,
} from "@saas/ui";
import { useCallback, useEffect, useState, type ReactElement } from "react";
import { z } from "zod";

const uuidSchema = z.uuid();
const PERCENT_SCALE = 100;
const PERCENT_MIN = 0;
const PERCENT_STEP = 1;
const FOCAL_POINT_CENTER = 0.5;

/**
 * Parses one finite integer input: `undefined` unless the whole draft is an
 * integer inside its bounds on the confirmed step, so a refused draft never
 * reaches the document.
 */
function parseFiniteInteger(
  candidate: string,
  min: number,
  max: number,
  step: number,
): number | undefined {
  if (candidate.length === 0) {
    return undefined;
  }
  const next = Number(candidate);
  if (
    Number.isInteger(next) &&
    next >= min &&
    next <= max &&
    next % step === 0
  ) {
    return next;
  }
  return undefined;
}

import { useWebTranslator, type WebMessageKey } from "../lib/i18n";
import { getBlockRegistryEntry } from "./block-registry";
import {
  applyThemePreset,
  applyThemeSnapshot,
  documentTheme,
  extractThemeSnapshot,
  flattenAppearance,
  resetAllAppearance,
  resetBlockOverride,
  resetBlockOverrideProperty,
  resetBlockOverridesAll,
  resetTypeDefaultProperty,
  setAppearanceControl,
  setBlockOverride,
  setPaletteRole,
  setSceneTiming,
  setThemeFont,
  setThemeMode,
  setTypeDefault,
  setVariantBackdrop,
  themeBlockStylingMatrix,
  type SceneTimingChoice,
  type ThemeBlockStylingControl,
} from "./theme-commands";
import type { FontAssetOption, FontAssetsPort } from "./font-assets-port";
import type { ImageAssetOption } from "./content-image-fields";
import type { ThemeSnapshotsPort } from "./theme-snapshots-port";

/**
 * The T08.01 design panel plus the T08.05 block-styling layer: preset
 * picker, the four editable palette roles per variant, the finite appearance
 * controls, decoration opt-ins with the Flat look, the resolution inspector
 * with per-target override controls, block-type defaults and the scoped
 * resets (Reset this override / Reset block overrides / Reset all
 * appearance), and the private named-theme surface with explicit Replace or
 * Save as new. Every edit the panel applies is one undoable page-state edit
 * through `onEdit` (CUS-01, CUS-05).
 *
 * T08.02 adds the scene timing control and the page-level backdrop editor
 * (CUS-02): the scene decides when the day and night backdrops show, the
 * backdrop editor edits them in the theme's light and dark variant slots.
 */

export interface DesignPanelProps {
  readonly document: PageDocumentV1Draft;
  readonly selectedBlockId: string | null;
  readonly readOnly: boolean;
  readonly snapshotsPort: ThemeSnapshotsPort;
  readonly fontAssetsPort: FontAssetsPort;
  /** Ready owned assets offered as image backdrops; absent falls back to the asset-id input. */
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
  readonly onEdit: (next: PageDocumentV1Draft, announcement: string) => void;
  readonly onAnnounce: (message: string) => void;
}

type DesignPanelEdit = (
  next: PageDocumentV1Draft,
  announcement: string,
) => void;

export function DesignPanel(props: DesignPanelProps): ReactElement {
  const translator = useWebTranslator();
  const theme = documentTheme(props.document);
  const [variant, setVariant] = useState<"light" | "dark">("light");
  const activeVariant =
    theme.mode === "fixed-dark"
      ? "dark"
      : theme.mode === "visitor-system"
        ? variant
        : "light";
  const edit: DesignPanelEdit = (next, message) => {
    props.onEdit(next, message);
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>{translator.format("editor.theme.panelTitle")}</CardTitle>
        <CardDescription>
          {translator.format("editor.theme.panelDescription")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DesignPanelSections
          document={props.document}
          selectedBlockId={props.selectedBlockId}
          readOnly={props.readOnly}
          snapshotsPort={props.snapshotsPort}
          fontAssetsPort={props.fontAssetsPort}
          readyAssets={props.readyAssets}
          activeVariant={activeVariant}
          variant={variant}
          onVariantChange={setVariant}
          onEdit={edit}
        />
      </CardContent>
    </Card>
  );
}

function DesignPanelSections({
  document,
  selectedBlockId,
  readOnly,
  snapshotsPort,
  fontAssetsPort,
  readyAssets,
  activeVariant,
  variant,
  onVariantChange,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly selectedBlockId: string | null;
  readonly readOnly: boolean;
  readonly snapshotsPort: ThemeSnapshotsPort;
  readonly fontAssetsPort: FontAssetsPort;
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
  readonly activeVariant: "light" | "dark";
  readonly variant: "light" | "dark";
  readonly onVariantChange: (variant: "light" | "dark") => void;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  return (
    <>
      <AppearanceSections
        document={document}
        readOnly={readOnly}
        readyAssets={readyAssets}
        activeVariant={activeVariant}
        variant={variant}
        onVariantChange={onVariantChange}
        onEdit={onEdit}
        fontAssetsPort={fontAssetsPort}
      />
      <ThemeToolingSections
        document={document}
        selectedBlockId={selectedBlockId}
        readOnly={readOnly}
        snapshotsPort={snapshotsPort}
        onEdit={onEdit}
      />
    </>
  );
}

interface AppearanceSectionsProps {
  readonly document: PageDocumentV1Draft;
  readonly readOnly: boolean;
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
  readonly activeVariant: "light" | "dark";
  readonly variant: "light" | "dark";
  readonly onVariantChange: (variant: "light" | "dark") => void;
  readonly onEdit: DesignPanelEdit;
  readonly fontAssetsPort: FontAssetsPort;
}

function AppearanceSections({
  document,
  readOnly,
  readyAssets,
  activeVariant,
  variant,
  onVariantChange,
  onEdit,
  fontAssetsPort,
}: AppearanceSectionsProps): ReactElement {
  const theme = documentTheme(document);
  return (
    <>
      <PresetSection document={document} readOnly={readOnly} onEdit={onEdit} />
      <ModeSection
        document={document}
        theme={theme}
        readOnly={readOnly}
        onEdit={onEdit}
      />
      <SceneSection document={document} readOnly={readOnly} onEdit={onEdit} />
      <BackdropSection
        document={document}
        theme={theme}
        readOnly={readOnly}
        readyAssets={readyAssets}
        onEdit={onEdit}
      />
      <PaletteSection
        document={document}
        theme={theme}
        activeVariant={activeVariant}
        variant={variant}
        onVariantChange={onVariantChange}
        readOnly={readOnly}
        onEdit={onEdit}
      />
      <FontsSection
        document={document}
        theme={theme}
        readOnly={readOnly}
        onEdit={onEdit}
        fontAssetsPort={fontAssetsPort}
      />
      <ControlsSection
        document={document}
        theme={theme}
        readOnly={readOnly}
        onEdit={onEdit}
      />
      <OptInsSection
        document={document}
        theme={theme}
        readOnly={readOnly}
        onEdit={onEdit}
      />
    </>
  );
}

function ThemeToolingSections({
  document,
  selectedBlockId,
  readOnly,
  snapshotsPort,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly selectedBlockId: string | null;
  readonly readOnly: boolean;
  readonly snapshotsPort: ThemeSnapshotsPort;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  return (
    <>
      <ResolutionInspector
        document={document}
        selectedBlockId={selectedBlockId}
        readOnly={readOnly}
        onEdit={onEdit}
      />
      <BulkResetSections
        document={document}
        readOnly={readOnly}
        onEdit={onEdit}
      />
      <SnapshotsSection
        document={document}
        readOnly={readOnly}
        snapshotsPort={snapshotsPort}
        onEdit={onEdit}
      />
    </>
  );
}

function PresetSection({
  document,
  readOnly,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  const theme = documentTheme(document);
  return (
    <fieldset className="flex flex-col gap-3" disabled={readOnly}>
      <legend className="text-control font-semibold">
        {translator.format("editor.theme.presetsLabel")}
      </legend>
      <div className="flex flex-wrap gap-2">
        {themePresets.map((preset) => (
          <Button
            key={preset.id}
            variant={theme.presetId === preset.id ? "primary" : "secondary"}
            aria-pressed={theme.presetId === preset.id}
            onClick={() =>
              onEdit(
                applyThemePreset(document, preset.id),
                translator.format("editor.theme.presetAnnounced", {
                  name: preset.name,
                }),
              )
            }
          >
            {preset.name}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

const MODES = [
  ["fixed-light", "editor.theme.modeFixedLight"],
  ["fixed-dark", "editor.theme.modeFixedDark"],
  ["visitor-system", "editor.theme.modeVisitorSystem"],
] as const;

function ModeSection({
  document,
  theme,
  readOnly,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly theme: PageTheme;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <fieldset className="mt-4 flex flex-col gap-3" disabled={readOnly}>
      <legend className="text-control font-semibold">
        {translator.format("editor.theme.modeLabel")}
      </legend>
      <div className="flex flex-wrap gap-2">
        {MODES.map(([mode, labelKey]) => (
          <Button
            key={mode}
            variant={theme.mode === mode ? "primary" : "secondary"}
            aria-pressed={theme.mode === mode}
            onClick={() =>
              onEdit(setThemeMode(document, mode), translator.format(labelKey))
            }
          >
            {translator.format(labelKey)}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * The scene timing control (T08.02): the page-level policy that decides when
 * the day and night backdrops show, independent of the appearance mode.
 * "Follow theme" is the absence of a scene — the backdrop follows the theme's
 * appearance variant again.
 */
const SCENE_TIMING_CHOICES: readonly (readonly [
  SceneTimingChoice,
  WebMessageKey,
])[] = [
  [undefined, "editor.scene.timingFollowTheme"],
  [{ timing: "locked", phase: "day" }, "editor.scene.timingLockedDay"],
  [{ timing: "locked", phase: "night" }, "editor.scene.timingLockedNight"],
  [{ timing: "visitor-local" }, "editor.scene.timingVisitorLocal"],
];

function timingMatches(
  scene: PageScene | undefined,
  choice: SceneTimingChoice,
): boolean {
  if (choice === undefined) {
    return scene === undefined;
  }
  return (
    scene?.timing === choice.timing &&
    (choice.timing === "visitor-local" || scene.phase === choice.phase)
  );
}

function SceneSection({
  document,
  readOnly,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  const scene = document.scene;
  return (
    <fieldset
      className="mt-4 flex flex-col gap-3"
      disabled={readOnly}
      data-testid="scene-timing"
    >
      <legend className="text-control font-semibold">
        {translator.format("editor.scene.label")}
      </legend>
      <p className="text-help text-muted">
        {translator.format("editor.scene.description")}
      </p>
      <div className="flex flex-wrap gap-2">
        {SCENE_TIMING_CHOICES.map(([choice, labelKey]) => (
          <Button
            key={labelKey}
            variant={timingMatches(scene, choice) ? "primary" : "secondary"}
            aria-pressed={timingMatches(scene, choice)}
            onClick={() =>
              onEdit(
                setSceneTiming(document, choice),
                translator.format(labelKey),
              )
            }
          >
            {translator.format(labelKey)}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

type BackdropSlot = "light" | "dark";

/**
 * The page-level backdrop editor (T08.02): edits the theme's variant
 * backdrops — the Day phase reads the light slot, the Night phase the dark
 * slot. Kind switches seed the palette page color for every second color so
 * no value is invented; finite inputs outside their confirmed bounds are
 * refused instead of entering the document.
 */
/** The Day/Night slot toggle choosing which variant backdrop is edited. */
function BackdropSlotToggle({
  slot,
  onSelect,
}: {
  readonly slot: BackdropSlot;
  readonly onSelect: (slot: BackdropSlot) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex gap-2">
      {(["light", "dark"] as const).map((option) => (
        <Button
          key={option}
          variant={slot === option ? "primary" : "secondary"}
          aria-pressed={slot === option}
          onClick={() => onSelect(option)}
        >
          {translator.format(
            option === "light"
              ? "editor.scene.backdropDay"
              : "editor.scene.backdropNight",
          )}
        </Button>
      ))}
    </div>
  );
}

/** The titled header of the backdrop editor. */
function BackdropSectionHeader(): ReactElement {
  const translator = useWebTranslator();
  return (
    <>
      <legend className="text-control font-semibold">
        {translator.format("editor.scene.backdropLabel")}
      </legend>
      <p className="text-help text-muted">
        {translator.format("editor.scene.backdropDescription")}
      </p>
    </>
  );
}

function BackdropSection({
  document,
  theme,
  readOnly,
  readyAssets,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly theme: PageTheme;
  readonly readOnly: boolean;
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  const [slot, setSlot] = useState<BackdropSlot>("light");
  const [stagedImage, setStagedImage] = useState(false);
  const backdrop = theme[slot].backdrop;
  const palettePage = theme[slot].palette.page;
  return (
    <fieldset
      className="mt-4 flex flex-col gap-3"
      disabled={readOnly}
      data-testid="backdrop-editor"
    >
      <BackdropSectionHeader />
      <BackdropSlotToggle
        slot={slot}
        onSelect={(next) => {
          setSlot(next);
          setStagedImage(false);
        }}
      />
      {stagedImage ? (
        <StagedImageFields
          palettePage={palettePage}
          readyAssets={readyAssets}
          onCancel={() => setStagedImage(false)}
          onCommit={(next) => {
            setStagedImage(false);
            onEdit(
              setVariantBackdrop(document, slot, next),
              translator.format("editor.scene.kindImage"),
            );
          }}
        />
      ) : (
        <CommittedSlotFields
          document={document}
          slot={slot}
          backdrop={backdrop}
          palettePage={palettePage}
          readyAssets={readyAssets}
          onEdit={onEdit}
          onStageImage={() => setStagedImage(true)}
        />
      )}
    </fieldset>
  );
}

/** The kind picker plus the committed fields of the slot's current backdrop. */
function CommittedSlotFields({
  document,
  slot,
  backdrop,
  palettePage,
  readyAssets,
  onEdit,
  onStageImage,
}: {
  readonly document: PageDocumentV1Draft;
  readonly slot: BackdropSlot;
  readonly backdrop: ThemeAppearanceValues["backdrop"];
  readonly palettePage: string;
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
  readonly onEdit: DesignPanelEdit;
  readonly onStageImage: () => void;
}): ReactElement {
  return (
    <>
      <BackdropKindSelect
        document={document}
        slot={slot}
        backdrop={backdrop}
        palettePage={palettePage}
        onStageImage={onStageImage}
        onEdit={onEdit}
      />
      <CommittedBackdropFields
        document={document}
        slot={slot}
        backdrop={backdrop}
        readyAssets={readyAssets}
        onEdit={onEdit}
      />
    </>
  );
}

/**
 * The backdrop kind picker: solid, two-stop gradient, dot grid or image. A
 * kind switch seeds the variant's palette page color for every second color
 * so no value is invented, and the image kind only stages — an image backdrop
 * without its asset is never a valid document.
 */
function labelKeyForKind(kind: string): WebMessageKey {
  if (kind === "gradient") {
    return "editor.scene.kindGradient";
  }
  if (kind === "dot-grid") {
    return "editor.scene.kindDotGrid";
  }
  return "editor.scene.kindSolid";
}

function BackdropKindSelect({
  document,
  slot,
  backdrop,
  palettePage,
  onStageImage,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly slot: BackdropSlot;
  readonly backdrop: ThemeAppearanceValues["backdrop"];
  readonly palettePage: string;
  readonly onStageImage: () => void;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  const apply = (
    labelKey: WebMessageKey,
    next: ThemeAppearanceValues["backdrop"],
  ): void =>
    onEdit(
      setVariantBackdrop(document, slot, next),
      translator.format(labelKey),
    );
  return (
    <label className="flex flex-col gap-1 text-control">
      {translator.format("editor.scene.kindLabel")}
      <select
        aria-label={translator.format("editor.scene.kindLabel")}
        value={backdrop.kind}
        onChange={(event) => {
          const kind = event.target.value;
          if (kind === "image") {
            onStageImage();
            return;
          }
          apply(labelKeyForKind(kind), seedBackdrop(kind, palettePage));
        }}
      >
        {BACKDROP_KINDS.map(([kind, labelKey]) => (
          <option key={kind} value={kind}>
            {translator.format(labelKey)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The seeded backdrop each kind switch commits, from the slot's palette page. */
function seedBackdrop(
  kind: string,
  palettePage: string,
): ThemeAppearanceValues["backdrop"] {
  if (kind === "gradient") {
    return {
      kind: "gradient",
      angle: themeGradientAngleDefault,
      from: palettePage,
      to: palettePage,
    };
  }
  if (kind === "dot-grid") {
    return { kind: "dot-grid", color: palettePage, dotColor: palettePage };
  }
  return { kind: "solid", color: palettePage };
}

const BACKDROP_KINDS: readonly (readonly [
  ThemeAppearanceValues["backdrop"]["kind"],
  WebMessageKey,
])[] = [
  ["solid", "editor.scene.kindSolid"],
  ["gradient", "editor.scene.kindGradient"],
  ["dot-grid", "editor.scene.kindDotGrid"],
  ["image", "editor.scene.kindImage"],
];

type ImageBackdrop = Extract<
  ThemeAppearanceValues["backdrop"],
  { kind: "image" }
>;

/**
 * The staged image backdrop (T08.02): the creator picked the image kind, and
 * the complete backdrop commits only once a ready asset is chosen. Cancelling
 * leaves the document on its previous backdrop untouched.
 */
function StagedImageFields({
  palettePage,
  readyAssets,
  onCommit,
  onCancel,
}: {
  readonly palettePage: string;
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
  readonly onCommit: (backdrop: ImageBackdrop) => void;
  readonly onCancel: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex flex-col gap-2 rounded-md border border-line p-3">
      <p className="text-control font-semibold">
        {translator.format("editor.scene.imageStagedTitle")}
      </p>
      <p className="text-help text-muted">
        {translator.format("editor.scene.imageStagedHelp")}
      </p>
      <ImageAssetPicker
        selectedAssetId={undefined}
        readyAssets={readyAssets}
        onPick={(assetId) =>
          onCommit({
            kind: "image",
            assetId,
            fit: "cover",
            fallbackColor: palettePage,
            overlayColor: palettePage,
            overlayOpacityPercent: 0,
          })
        }
      />
      <Button variant="secondary" onClick={onCancel}>
        {translator.format("common.cancel")}
      </Button>
    </div>
  );
}

/**
 * The fields of the committed backdrop in the edited slot. Every commit writes
 * one complete valid backdrop for its kind; finite inputs outside their
 * confirmed bounds (angle degrees, five-point overlay steps, focal
 * percentages, asset uuids) are refused instead of entering the document.
 */
/** The shared commit callback of the per-kind backdrop field groups. */
function useBackdropApply(
  document: PageDocumentV1Draft,
  slot: BackdropSlot,
  onEdit: DesignPanelEdit,
): (labelKey: WebMessageKey, next: ThemeAppearanceValues["backdrop"]) => void {
  const translator = useWebTranslator();
  return (labelKey, next) =>
    onEdit(
      setVariantBackdrop(document, slot, next),
      translator.format(labelKey),
    );
}

/** The shared shape of one per-kind backdrop field group. */
type BackdropFieldGroupProps<
  K extends ThemeAppearanceValues["backdrop"]["kind"],
> = {
  readonly document: PageDocumentV1Draft;
  readonly slot: BackdropSlot;
  readonly backdrop: Extract<ThemeAppearanceValues["backdrop"], { kind: K }>;
  readonly onEdit: DesignPanelEdit;
};

/** The angle input and two color stops of a two-stop linear gradient. */
function GradientBackdropFields({
  document,
  slot,
  backdrop,
  onEdit,
}: BackdropFieldGroupProps<"gradient">): ReactElement {
  const apply = useBackdropApply(document, slot, onEdit);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <NumberField
        labelKey="editor.scene.gradientAngle"
        helpKey="editor.scene.angleHelp"
        helpValues={{ max: themeGradientAngleMax }}
        value={backdrop.angle}
        min={0}
        max={themeGradientAngleMax}
        step={1}
        onCommit={(angle) =>
          apply("editor.scene.gradientAngle", {
            kind: "gradient",
            angle,
            from: backdrop.from,
            to: backdrop.to,
          })
        }
      />
      <ColorField
        labelKey="editor.scene.gradientFrom"
        value={backdrop.from}
        onCommit={(from) =>
          apply("editor.scene.gradientFrom", {
            kind: "gradient",
            angle: backdrop.angle,
            from,
            to: backdrop.to,
          })
        }
      />
      <ColorField
        labelKey="editor.scene.gradientTo"
        value={backdrop.to}
        onCommit={(to) =>
          apply("editor.scene.gradientTo", {
            kind: "gradient",
            angle: backdrop.angle,
            from: backdrop.from,
            to,
          })
        }
      />
    </div>
  );
}

/** The base and dot colors of the shared dot-grid pattern. */
function DotGridBackdropFields({
  document,
  slot,
  backdrop,
  onEdit,
}: BackdropFieldGroupProps<"dot-grid">): ReactElement {
  const apply = useBackdropApply(document, slot, onEdit);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <ColorField
        labelKey="editor.scene.backdropColor"
        value={backdrop.color}
        onCommit={(color) =>
          apply("editor.scene.backdropColor", {
            kind: "dot-grid",
            color,
            dotColor: backdrop.dotColor,
          })
        }
      />
      <ColorField
        labelKey="editor.scene.dotColor"
        value={backdrop.dotColor}
        onCommit={(dotColor) =>
          apply("editor.scene.dotColor", {
            kind: "dot-grid",
            color: backdrop.color,
            dotColor,
          })
        }
      />
    </div>
  );
}

/**
 * The fields of the committed backdrop in the edited slot. Every commit writes
 * one complete valid backdrop for its kind; finite inputs outside their
 * confirmed bounds (angle degrees, five-point overlay steps, focal
 * percentages, asset uuids) are refused instead of entering the document.
 */
function CommittedBackdropFields({
  document,
  slot,
  backdrop,
  readyAssets,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly slot: BackdropSlot;
  readonly backdrop: ThemeAppearanceValues["backdrop"];
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  if (backdrop.kind === "gradient") {
    return (
      <GradientBackdropFields
        document={document}
        slot={slot}
        backdrop={backdrop}
        onEdit={onEdit}
      />
    );
  }
  if (backdrop.kind === "dot-grid") {
    return (
      <DotGridBackdropFields
        document={document}
        slot={slot}
        backdrop={backdrop}
        onEdit={onEdit}
      />
    );
  }
  if (backdrop.kind === "image") {
    return (
      <ImageBackdropFields
        document={document}
        slot={slot}
        backdrop={backdrop}
        readyAssets={readyAssets}
        onEdit={onEdit}
      />
    );
  }
  return (
    <ColorField
      labelKey="editor.scene.backdropColor"
      value={backdrop.color}
      onCommit={(color) =>
        onEdit(
          setVariantBackdrop(document, slot, { kind: "solid", color }),
          translator.format("editor.scene.backdropColor"),
        )
      }
    />
  );
}

/** The cover/contain fit choice for an image backdrop. */
function ImageFitField({
  backdrop,
  onCommit,
}: {
  readonly backdrop: ImageBackdrop;
  readonly onCommit: (fit: "cover" | "contain") => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <label className="flex flex-col gap-1 text-control">
      {translator.format("editor.scene.imageFit")}
      <select
        aria-label={translator.format("editor.scene.imageFit")}
        value={backdrop.fit}
        onChange={(event) =>
          onCommit(event.target.value === "contain" ? "contain" : "cover")
        }
      >
        <option value="cover">
          {translator.format("editor.scene.fitCover")}
        </option>
        <option value="contain">
          {translator.format("editor.scene.fitContain")}
        </option>
      </select>
    </label>
  );
}

/** The two focal-point axes, shown as whole percentages of the image. */
function ImageFocalFields({
  backdrop,
  onCommit,
}: {
  readonly backdrop: ImageBackdrop;
  readonly onCommit: (focalPoint: { x: number; y: number }) => void;
}): ReactElement {
  return (
    <>
      <PercentField
        labelKey="editor.scene.focalX"
        value={Math.round(
          (backdrop.focalPoint?.x ?? FOCAL_POINT_CENTER) * PERCENT_SCALE,
        )}
        onCommit={(percent) =>
          onCommit({
            x: percent / PERCENT_SCALE,
            y: backdrop.focalPoint?.y ?? FOCAL_POINT_CENTER,
          })
        }
      />
      <PercentField
        labelKey="editor.scene.focalY"
        value={Math.round(
          (backdrop.focalPoint?.y ?? FOCAL_POINT_CENTER) * PERCENT_SCALE,
        )}
        onCommit={(percent) =>
          onCommit({
            x: backdrop.focalPoint?.x ?? FOCAL_POINT_CENTER,
            y: percent / PERCENT_SCALE,
          })
        }
      />
    </>
  );
}

/** The solid fallback color, the explicit overlay color and its strength. */
function ImageOverlayFields({
  backdrop,
  onCommit,
}: {
  readonly backdrop: ImageBackdrop;
  readonly onCommit: (
    patch: Partial<
      Pick<
        ImageBackdrop,
        "fallbackColor" | "overlayColor" | "overlayOpacityPercent"
      >
    >,
  ) => void;
}): ReactElement {
  return (
    <>
      <ColorField
        labelKey="editor.scene.fallbackColor"
        value={backdrop.fallbackColor}
        onCommit={(fallbackColor) => onCommit({ fallbackColor })}
      />
      <ColorField
        labelKey="editor.scene.overlayColor"
        value={backdrop.overlayColor}
        onCommit={(overlayColor) => onCommit({ overlayColor })}
      />
      <NumberField
        labelKey="editor.scene.overlayOpacity"
        helpKey="editor.scene.overlayHelp"
        helpValues={{
          max: themeOverlayOpacityMaxPercent,
          step: themeOverlayOpacityStepPercent,
        }}
        value={backdrop.overlayOpacityPercent}
        min={0}
        max={themeOverlayOpacityMaxPercent}
        step={themeOverlayOpacityStepPercent}
        onCommit={(overlayOpacityPercent) =>
          onCommit({ overlayOpacityPercent })
        }
      />
    </>
  );
}

/**
 * The fields of a committed image backdrop: the ready-asset picker, the fit,
 * the focal point, the solid fallback, the overlay color and its five-point
 * strength. Each field commits one complete backdrop value.
 */
function ImageBackdropFields({
  document,
  slot,
  backdrop,
  readyAssets,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly slot: BackdropSlot;
  readonly backdrop: ImageBackdrop;
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  const apply = (labelKey: WebMessageKey, next: ImageBackdrop): void =>
    onEdit(
      setVariantBackdrop(document, slot, next),
      translator.format(labelKey),
    );
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <ImageAssetPicker
        selectedAssetId={backdrop.assetId}
        readyAssets={readyAssets}
        onPick={(assetId) =>
          apply("editor.scene.imageAsset", { ...backdrop, assetId })
        }
      />
      <ImageFitField
        backdrop={backdrop}
        onCommit={(fit) => apply("editor.scene.imageFit", { ...backdrop, fit })}
      />
      <ImageFocalFields
        backdrop={backdrop}
        onCommit={(focalPoint) =>
          apply("editor.scene.focalX", { ...backdrop, focalPoint })
        }
      />
      <ImageOverlayFields
        backdrop={backdrop}
        onCommit={(patch) =>
          apply("editor.scene.overlayColor", { ...backdrop, ...patch })
        }
      />
    </div>
  );
}

/**
 * The image asset selection: ready owned assets when a list is supplied, or
 * an asset-id input that commits only a complete uuid (the same seam state
 * image blocks ship: the library-backed list arrives with the picker wiring).
 */
function ImageAssetPicker({
  selectedAssetId,
  readyAssets,
  onPick,
}: {
  readonly selectedAssetId: string | undefined;
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
  readonly onPick: (assetId: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  const [draft, setDraft] = useState("");
  const options = (readyAssets ?? []).map((asset) => ({
    value: asset.id,
    label: asset.label ?? asset.id,
  }));
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1 text-control">
        {translator.format("editor.scene.imageAsset")}
        {options.length > 0 ? (
          <select
            aria-label={translator.format("editor.scene.imageAsset")}
            value={selectedAssetId ?? ""}
            onChange={(event) => onPick(event.target.value)}
          >
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ) : (
          <Input
            type="text"
            value={draft}
            placeholder={translator.format(
              "editor.scene.imageAssetPlaceholder",
            )}
            onChange={(event) => {
              setDraft(event.target.value);
              const trimmed = event.target.value.trim();
              if (uuidSchema.safeParse(trimmed).success) {
                onPick(trimmed);
                setDraft("");
              }
            }}
          />
        )}
      </label>
      {options.length === 0 ? (
        <p className="text-help text-muted">
          {translator.format("editor.scene.imageAssetHelp")}
        </p>
      ) : null}
    </div>
  );
}

/** One canonical hex color input; the native picker only emits that shape. */
function ColorField({
  labelKey,
  value,
  onCommit,
}: {
  readonly labelKey: WebMessageKey;
  readonly value: string;
  readonly onCommit: (value: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <label className="flex items-center gap-2 text-control">
      <input
        type="color"
        aria-label={translator.format(labelKey)}
        value={value}
        onChange={(event) => onCommit(event.target.value)}
      />
      {translator.format(labelKey)}
    </label>
  );
}

/**
 * One finite integer input: a value is committed only when it is an integer
 * inside its bounds on the confirmed step, so the document never holds a
 * refused draft.
 */
function NumberField({
  labelKey,
  helpKey,
  helpValues,
  value,
  min,
  max,
  step,
  onCommit,
}: {
  readonly labelKey: WebMessageKey;
  readonly helpKey: WebMessageKey;
  readonly helpValues: Record<string, number>;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly onCommit: (value: number) => void;
}): ReactElement {
  const translator = useWebTranslator();
  // The raw draft stays visible while the creator types; only a value on the
  // confirmed step inside its bounds commits, and blur snaps an uncommitted
  // draft back to the stored value.
  const [raw, setRaw] = useState<string | null>(null);
  const shown = raw ?? String(value);
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1 text-control">
        {translator.format(labelKey)}
        <Input
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={step}
          value={shown}
          onBlur={() => setRaw(null)}
          onChange={(event) => {
            setRaw(event.target.value);
            const next = parseFiniteInteger(event.target.value, min, max, step);
            if (next !== undefined) {
              onCommit(next);
            }
          }}
        />
      </label>
      <p className="text-help text-muted">
        {translator.format(helpKey, helpValues)}
      </p>
    </div>
  );
}

/** A focal-point axis: whole percentages, stored normalized 0-1 (T08.02). */
function PercentField({
  labelKey,
  value,
  onCommit,
}: {
  readonly labelKey: WebMessageKey;
  readonly value: number;
  readonly onCommit: (percent: number) => void;
}): ReactElement {
  return (
    <NumberField
      labelKey={labelKey}
      helpKey="editor.scene.focalHelp"
      helpValues={{}}
      value={value}
      min={PERCENT_MIN}
      max={PERCENT_SCALE}
      step={PERCENT_STEP}
      onCommit={onCommit}
    />
  );
}

const PALETTE_ROLES = [
  ["page", "editor.theme.palettePage"],
  ["text", "editor.theme.paletteText"],
  ["accent", "editor.theme.paletteAccent"],
  ["onAccent", "editor.theme.paletteOnAccent"],
] as const;
function PaletteSection({
  document,
  theme,
  activeVariant,
  variant,
  onVariantChange,
  readOnly,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly theme: PageTheme;
  readonly activeVariant: "light" | "dark";
  readonly variant: "light" | "dark";
  readonly onVariantChange: (variant: "light" | "dark") => void;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <fieldset className="mt-4 flex flex-col gap-3" disabled={readOnly}>
      <legend className="text-control font-semibold">
        {translator.format("editor.theme.paletteLabel")}
      </legend>
      {theme.mode === "visitor-system" ? (
        <VariantToggle variant={variant} onChange={onVariantChange} />
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        {PALETTE_ROLES.map(([role, labelKey]) => (
          <PaletteRoleField
            key={role}
            document={document}
            variant={activeVariant}
            role={role}
            labelKey={labelKey}
            value={theme[activeVariant].palette[role]}
            onEdit={onEdit}
          />
        ))}
      </div>
    </fieldset>
  );
}

function VariantToggle({
  variant,
  onChange,
}: {
  readonly variant: "light" | "dark";
  readonly onChange: (variant: "light" | "dark") => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex gap-2">
      {(["light", "dark"] as const).map((option) => (
        <Button
          key={option}
          variant={variant === option ? "primary" : "secondary"}
          aria-pressed={variant === option}
          onClick={() => onChange(option)}
        >
          {translator.format(
            option === "light"
              ? "editor.theme.paletteLightVariant"
              : "editor.theme.paletteDarkVariant",
          )}
        </Button>
      ))}
    </div>
  );
}

function PaletteRoleField({
  document,
  variant,
  role,
  labelKey,
  value,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly variant: "light" | "dark";
  readonly role: "page" | "text" | "accent" | "onAccent";
  readonly labelKey: WebMessageKey;
  readonly value: string;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <label className="flex items-center gap-2 text-control">
      <input
        type="color"
        aria-label={translator.format(labelKey)}
        value={value}
        onChange={(event) => {
          onEdit(
            setPaletteRole(document, variant, role, event.target.value),
            translator.format(labelKey),
          );
        }}
      />
      {translator.format(labelKey)}
    </label>
  );
}

const FONT_FAMILY_LABELS: Readonly<
  Record<CuratedFontFamily["key"], WebMessageKey>
> = {
  "bricolage-grotesque": "editor.theme.fontFamilyBricolageGrotesque",
  "dm-sans": "editor.theme.fontFamilyDmSans",
  "playfair-display": "editor.theme.fontFamilyPlayfairDisplay",
  lora: "editor.theme.fontFamilyLora",
  "space-mono": "editor.theme.fontFamilySpaceMono",
  "noto-sans-devanagari": "editor.theme.fontFamilyNotoSansDevanagari",
};

const FONT_UPLOAD_VALUE_PREFIX = "asset:";

function fontOptionLabel(
  translator: ReturnType<typeof useWebTranslator>,
  family: CuratedFontFamily,
): string {
  const label = translator.format(FONT_FAMILY_LABELS[family.key]);
  return isCuratedFontFamilyDelivered(family.key)
    ? label
    : translator.format("editor.theme.fontPendingOption", { name: label });
}

function selectedFontValue(font: string, assetId: string | undefined): string {
  return assetId === undefined ? font : `${FONT_UPLOAD_VALUE_PREFIX}${assetId}`;
}

/** One font slot's select control: curated families plus the owner's uploads. */
function FontSelectField({
  slot,
  labelKey,
  font,
  assetId,
  fontAssets,
  onSelect,
}: {
  readonly slot: "heading" | "body";
  readonly labelKey: WebMessageKey;
  readonly font: string;
  readonly assetId: string | undefined;
  readonly fontAssets: readonly FontAssetOption[];
  readonly onSelect: (slot: "heading" | "body", value: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <label className="flex flex-col gap-1 text-control">
      {translator.format(labelKey)}
      <select
        aria-label={translator.format(labelKey)}
        value={selectedFontValue(font, assetId)}
        onChange={(event) => {
          onSelect(slot, event.target.value);
        }}
      >
        {curatedFontFamilies.map((family) => (
          <option
            key={family.key}
            value={family.key}
            disabled={!isCuratedFontFamilyDelivered(family.key)}
          >
            {fontOptionLabel(translator, family)}
          </option>
        ))}
        {fontAssets.length > 0 ? (
          <optgroup label={translator.format("editor.theme.fontUploadedGroup")}>
            {fontAssets.map((asset) => (
              <option
                key={asset.assetId}
                value={`${FONT_UPLOAD_VALUE_PREFIX}${asset.assetId}`}
              >
                {asset.filename}
              </option>
            ))}
          </optgroup>
        ) : null}
      </select>
    </label>
  );
}

/** Loads the owner's ready uploaded fonts; an unavailable port yields none. */
function useFontAssets(port: FontAssetsPort): readonly FontAssetOption[] {
  const [fontAssets, setFontAssets] = useState<readonly FontAssetOption[]>([]);
  useEffect(() => {
    let active = true;
    void port
      .list()
      .then((assets) => {
        if (active) {
          setFontAssets(assets);
        }
        return undefined;
      })
      .catch(() => {
        // An unavailable library leaves the curated families selectable.
      });
    return () => {
      active = false;
    };
  }, [port]);
  return fontAssets;
}

/**
 * Applies one font-slot selection and returns the edit announcement. Every
 * enabled option is either a delivered curated family or an uploaded asset,
 * so an unknown value returns no edit (the theme stays untouched).
 */
function applyFontSelection(
  document: PageDocumentV1Draft,
  slot: "heading" | "body",
  value: string,
  fontAssets: readonly FontAssetOption[],
  translator: ReturnType<typeof useWebTranslator>,
):
  | { readonly document: PageDocumentV1Draft; readonly announcement: string }
  | undefined {
  const uploaded = fontAssets.find(
    (asset) => `${FONT_UPLOAD_VALUE_PREFIX}${asset.assetId}` === value,
  );
  const family = curatedFontFamilies.find((entry) => entry.key === value);
  let next: PageDocumentV1Draft;
  let label: string;
  if (uploaded !== undefined) {
    next = setThemeFont(document, slot, { assetId: uploaded.assetId });
    label = uploaded.filename;
  } else if (family !== undefined) {
    next = setThemeFont(document, slot, { curated: family.key });
    label = fontOptionLabel(translator, family);
  } else {
    return undefined;
  }
  return {
    document: next,
    announcement: translator.format(
      slot === "heading"
        ? "editor.theme.headingFontAnnounced"
        : "editor.theme.bodyFontAnnounced",
      { name: label },
    ),
  };
}

/**
 * The T08.03 font pairing controls: one heading and one body selection over
 * the curated library plus the owner's uploaded fonts. A family whose files
 * have not shipped yet (O-S8-06) is offered disabled rather than selectable,
 * so no theme can silently fall back from a choice the host cannot deliver.
 */
function FontsSection({
  document,
  theme,
  readOnly,
  onEdit,
  fontAssetsPort,
}: {
  readonly document: PageDocumentV1Draft;
  readonly theme: PageTheme;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
  readonly fontAssetsPort: FontAssetsPort;
}): ReactElement {
  const translator = useWebTranslator();
  const fontAssets = useFontAssets(fontAssetsPort);
  const select = (slot: "heading" | "body", value: string): void => {
    const selection = applyFontSelection(
      document,
      slot,
      value,
      fontAssets,
      translator,
    );
    if (selection === undefined) {
      return;
    }
    onEdit(selection.document, selection.announcement);
  };
  return (
    <fieldset
      className="mt-4 flex flex-col gap-3"
      disabled={readOnly}
      data-testid="theme-fonts"
    >
      <legend className="text-control font-semibold">
        {translator.format("editor.theme.fontsLabel")}
      </legend>
      <div className="grid grid-cols-2 gap-3">
        <FontSelectField
          slot="heading"
          labelKey="editor.theme.controlHeadingFont"
          font={theme.light.typography.headingFont}
          assetId={theme.light.typography.headingFontAssetId}
          fontAssets={fontAssets}
          onSelect={select}
        />
        <FontSelectField
          slot="body"
          labelKey="editor.theme.controlBodyFont"
          font={theme.light.typography.bodyFont}
          assetId={theme.light.typography.bodyFontAssetId}
          fontAssets={fontAssets}
          onSelect={select}
        />
      </div>
    </fieldset>
  );
}

type ControlKey = keyof PageTheme["light"]["controls"];
type AnyControlKey = ControlKey | "bodySize";

/** A partial patch of the controls group of a theme override. */
type ThemeControlsPatch = Partial<PageTheme["light"]["controls"]>;

type FiniteControlEntry<K extends string> = readonly [
  K,
  WebMessageKey,
  readonly string[],
  Partial<Record<string, WebMessageKey>>,
];

/**
 * Every finite appearance control keyed by name: the one source the
 * page-level section, the per-target override levels and the type defaults
 * render through. The value lists come from `@saas/config/themes`, so the
 * editor offers exactly the confirmed choices.
 */
const CONTROL_ENTRY_BY_KEY: {
  readonly [K in AnyControlKey]: FiniteControlEntry<K>;
} = {
  bodySize: [
    "bodySize",
    "editor.theme.controlBodySize",
    themeBodySizes.map((value) => String(value)),
    {},
  ],
  corners: [
    "corners",
    "editor.theme.controlCorners",
    themeCornerStyles,
    {
      square: "editor.theme.valueSquare",
      rounded: "editor.theme.valueRounded",
      pill: "editor.theme.valuePill",
    },
  ],
  buttonHeight: [
    "buttonHeight",
    "editor.theme.controlButtonHeight",
    themeButtonHeights.map((value) => String(value)),
    {},
  ],
  blockGap: [
    "blockGap",
    "editor.theme.controlBlockGap",
    themeBlockGaps.map((value) => String(value)),
    {},
  ],
  contentWidth: [
    "contentWidth",
    "editor.theme.controlContentWidth",
    themeContentWidths.map((value) => String(value)),
    {},
  ],
  alignment: [
    "alignment",
    "editor.theme.controlAlignment",
    themeAlignments,
    {
      start: "editor.theme.valueStart",
      center: "editor.theme.valueCentre",
      end: "editor.theme.valueEnd",
    },
  ],
  linkStyle: [
    "linkStyle",
    "editor.theme.controlLinkStyle",
    themeLinkStyles,
    {
      filled: "editor.theme.valueFilled",
      outline: "editor.theme.valueOutline",
    },
  ],
  shadow: [
    "shadow",
    "editor.theme.controlShadow",
    themeShadowStyles,
    {
      none: "editor.theme.valueNone",
      soft: "editor.theme.valueSoft",
      lifted: "editor.theme.valueLifted",
    },
  ],
  entrance: [
    "entrance",
    "editor.theme.controlEntrance",
    themeEntrances,
    {
      none: "editor.theme.valueNone",
      fade: "editor.theme.valueFade",
      rise: "editor.theme.valueRise",
    },
  ],
};

/** The page-level controls render order (body size first, as before). */
const PAGE_CONTROL_KEYS: readonly ControlKey[] = [
  "corners",
  "buttonHeight",
  "blockGap",
  "contentWidth",
  "alignment",
  "linkStyle",
  "shadow",
  "entrance",
];

function ControlsSection({
  document,
  theme,
  readOnly,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly theme: PageTheme;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <fieldset
      className="mt-4 flex flex-col gap-3"
      disabled={readOnly}
      data-testid="theme-controls"
    >
      <legend className="text-control font-semibold">
        {translator.format("editor.theme.controlsLabel")}
      </legend>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-control">
          {translator.format("editor.theme.controlBodySize")}
          <BodySizeSelect
            document={document}
            entry={CONTROL_ENTRY_BY_KEY.bodySize}
            theme={theme}
            onEdit={onEdit}
          />
        </label>
        {PAGE_CONTROL_KEYS.map((key) => (
          <label key={key} className="flex flex-col gap-1 text-control">
            {translator.format(CONTROL_ENTRY_BY_KEY[key][1])}
            <ControlSelect
              document={document}
              entry={CONTROL_ENTRY_BY_KEY[key]}
              theme={theme}
              onEdit={onEdit}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The shared finite-choice select shell both control groups render through. */
function FiniteSelectShell({
  labelKey,
  value,
  values,
  labels,
  onSelect,
}: {
  readonly labelKey: WebMessageKey;
  readonly value: string;
  readonly values: readonly string[];
  readonly labels: Partial<Record<string, WebMessageKey>>;
  readonly onSelect: (next: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <select
      aria-label={translator.format(labelKey)}
      value={value}
      onChange={(event) => onSelect(event.target.value)}
    >
      {values.map((option) => (
        <option key={option} value={option}>
          {translator.format(labels[option] ?? "editor.theme.pxValue", {
            value: option,
          })}
        </option>
      ))}
    </select>
  );
}

function BodySizeSelect({
  document,
  entry,
  theme,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly entry: FiniteControlEntry<"bodySize">;
  readonly theme: PageTheme;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const [key, labelKey, values, labels] = entry;
  const translator = useWebTranslator();
  return (
    <FiniteSelectShell
      labelKey={labelKey}
      values={values}
      labels={labels}
      value={String(theme.light.typography[key])}
      onSelect={(next) =>
        onEdit(
          setAppearanceControl(document, "typography", {
            [key]: Number.parseInt(next, 10),
          }),
          translator.format(labelKey),
        )
      }
    />
  );
}

function ControlSelect<K extends ControlKey>({
  document,
  entry,
  theme,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly entry: FiniteControlEntry<K>;
  readonly theme: PageTheme;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const [key, labelKey, values, labels] = entry;
  const translator = useWebTranslator();
  return (
    <FiniteSelectShell
      labelKey={labelKey}
      values={values}
      labels={labels}
      value={String(theme.light.controls[key])}
      onSelect={(next) =>
        onEdit(
          setAppearanceControl(document, "controls", {
            [key]: isNumericControlKey(key) ? Number.parseInt(next, 10) : next,
          }),
          translator.format(labelKey),
        )
      }
    />
  );
}

/** The controls whose contract values are numbers, not finite words. */
const NUMERIC_CONTROL_KEYS: readonly string[] = [
  "buttonHeight",
  "blockGap",
  "contentWidth",
];

function isNumericControlKey(key: string): boolean {
  return NUMERIC_CONTROL_KEYS.includes(key);
}

const OPT_INS = [
  ["paper", "editor.theme.optInPaper"],
  ["tape", "editor.theme.optInTape"],
  ["hardShadow", "editor.theme.optInHardShadow"],
] as const;

function OptInsSection({
  document,
  theme,
  readOnly,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly theme: PageTheme;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <fieldset className="mt-4 flex flex-col gap-2" disabled={readOnly}>
      <legend className="text-control font-semibold">
        {translator.format("editor.theme.optInsLabel")}
      </legend>
      {OPT_INS.map(([key, labelKey]) => (
        <label key={key} className="flex items-center gap-2 text-control">
          <Checkbox
            aria-label={translator.format(labelKey)}
            checked={theme.light.surface[key]}
            onCheckedChange={(checked) => {
              onEdit(
                setAppearanceControl(document, "surface", {
                  [key]: checked === true,
                }),
                translator.format(labelKey),
              );
            }}
          />
          {translator.format(labelKey)}
        </label>
      ))}
      <Button
        variant="secondary"
        disabled={readOnly}
        onClick={() =>
          onEdit(
            flattenAppearance(document),
            translator.format("editor.theme.flatLookAnnounced"),
          )
        }
      >
        {translator.format("editor.theme.flatLook")}
      </Button>
    </fieldset>
  );
}

/**
 * One per-target styling control, discriminated by the appearance group it
 * lives in (body text size is typography; the rest are controls). The finite
 * values and labels come from the shared `CONTROL_ENTRY_BY_KEY` record.
 */
type StylingDescriptor =
  | {
      readonly key: "bodySize";
      readonly group: "typography";
      readonly labelKey: WebMessageKey;
      readonly values: readonly string[];
      readonly labels: Partial<Record<string, WebMessageKey>>;
    }
  | {
      readonly key: Exclude<ThemeBlockStylingControl, "bodySize">;
      readonly group: "controls";
      readonly labelKey: WebMessageKey;
      readonly values: readonly string[];
      readonly labels: Partial<Record<string, WebMessageKey>>;
    };

function stylingDescriptor(key: ThemeBlockStylingControl): StylingDescriptor {
  const entry = CONTROL_ENTRY_BY_KEY[key];
  const base = {
    labelKey: entry[1],
    values: entry[2],
    labels: entry[3],
  };
  if (key === "bodySize") {
    return { key, group: "typography", ...base };
  }
  return { key, group: "controls", ...base };
}

/** The stored value of one control at one resolution level, for the select. */
function stylingLevelValue(
  level: ThemeOverride | undefined,
  descriptor: StylingDescriptor,
): string {
  if (descriptor.group === "typography") {
    return String(level?.typography?.[descriptor.key] ?? "");
  }
  return String(level?.controls?.[descriptor.key] ?? "");
}

/** Parses one confirmed finite choice back into its typed value. */
function finiteChoice<V>(values: readonly V[], next: string): V {
  const found = values.find((value) => String(value) === next);
  if (found === undefined) {
    // The select only offers these values; anything else is a bug.
    throw new TypeError("unsupported styling choice");
  }
  return found;
}

/** The override patch that writes one control at one resolution level. */
/** The controls-group choice parser for each per-target styling control. */
const CONTROL_CHOICE_PARSER: Record<
  Exclude<ThemeBlockStylingControl, "bodySize">,
  (next: string) => ThemeControlsPatch
> = {
  buttonHeight: (next) => ({
    buttonHeight: finiteChoice(themeButtonHeights, next),
  }),
  corners: (next) => ({ corners: finiteChoice(themeCornerStyles, next) }),
  linkStyle: (next) => ({ linkStyle: finiteChoice(themeLinkStyles, next) }),
  shadow: (next) => ({ shadow: finiteChoice(themeShadowStyles, next) }),
  entrance: (next) => ({ entrance: finiteChoice(themeEntrances, next) }),
};

/** The override patch that writes one control at one resolution level. */
function stylingLevelPatch(
  descriptor: StylingDescriptor,
  next: string,
): ThemeOverride {
  if (descriptor.group === "typography") {
    return { typography: { bodySize: finiteChoice(themeBodySizes, next) } };
  }
  return { controls: CONTROL_CHOICE_PARSER[descriptor.key](next) };
}

function stylingDescriptorsFor(
  blockType: BlockType,
): readonly StylingDescriptor[] {
  return themeBlockStylingMatrix[blockType].map(stylingDescriptor);
}

const SOURCE_LABELS = {
  theme: "editor.theme.sourceTheme",
  type: "editor.theme.sourceType",
  section: "editor.theme.sourceSection",
  block: "editor.theme.sourceBlock",
} as const;

function ResolutionInspector({
  document,
  selectedBlockId,
  readOnly,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly selectedBlockId: string | null;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const theme = documentTheme(document);
  const selected =
    (document.blocks ?? [])
      .flatMap((item) =>
        item.type === "section" ? (item.blocks ?? []) : [item],
      )
      .find((block) => block.id === selectedBlockId) ?? null;
  if (selected === null) {
    return <InspectorEmpty />;
  }
  const resolved = resolveThemeAppearance(theme, "light", {
    blockType: selected.type,
    blockId: selected.id,
  });
  return (
    <div className="mt-6" data-testid="theme-resolution">
      <h3 className="text-control font-semibold">
        <InspectorTitle />
      </h3>
      <ProvenanceList
        descriptors={stylingDescriptorsFor(selected.type)}
        provenance={resolved.provenance}
      />
      <OverrideControls
        document={document}
        blockId={selected.id}
        override={theme.overrides?.blocks?.[selected.id]}
        readOnly={readOnly}
        onEdit={onEdit}
      />
      <TypeDefaultControls
        document={document}
        blockType={selected.type}
        readOnly={readOnly}
        onEdit={onEdit}
      />
    </div>
  );
}

/** The winning source for every meaningful control of the selected target. */
function ProvenanceList({
  descriptors,
  provenance,
}: {
  readonly descriptors: readonly StylingDescriptor[];
  readonly provenance: Readonly<Record<string, ThemePropertySource>>;
}): ReactElement {
  return (
    <dl className="mt-2 flex flex-col gap-1">
      {descriptors.map((descriptor) => (
        <div
          key={descriptor.key}
          className="flex justify-between gap-2 text-control"
        >
          <dt>
            <ControlLabel labelKey={descriptor.labelKey} />
          </dt>
          <dd>
            <SourceLabel
              source={
                provenance[`${descriptor.group}.${descriptor.key}`] ?? "theme"
              }
            />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function InspectorTitle(): ReactElement {
  return <>{useWebTranslator().format("editor.theme.inspectorTitle")}</>;
}

function InspectorEmpty(): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="mt-6">
      <h3 className="text-control font-semibold">
        {translator.format("editor.theme.inspectorTitle")}
      </h3>
      <p className="text-help text-muted">
        {translator.format("editor.theme.inspectorNoBlock")}
      </p>
    </div>
  );
}

function ControlLabel({ labelKey }: { readonly labelKey: WebMessageKey }) {
  return <>{useWebTranslator().format(labelKey)}</>;
}

function SourceLabel({ source }: { readonly source: string }) {
  const key =
    source === "type"
      ? SOURCE_LABELS.type
      : source === "section"
        ? SOURCE_LABELS.section
        : source === "block"
          ? SOURCE_LABELS.block
          : SOURCE_LABELS.theme;
  return <>{useWebTranslator().format(key)}</>;
}

/**
 * The finite select one resolution level (block override or type default)
 * offers for one styling control: `Inherited` resets the property at that
 * level, a value writes it there.
 */
function StylingLevelSelect({
  descriptor,
  value,
  onSet,
  onReset,
}: {
  readonly descriptor: StylingDescriptor;
  readonly value: string;
  readonly onSet: (next: string) => void;
  readonly onReset: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <label className="flex flex-col gap-1 text-control">
      {translator.format(descriptor.labelKey)}
      <select
        aria-label={translator.format(descriptor.labelKey)}
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          if (next === "") {
            onReset();
            return;
          }
          onSet(next);
        }}
      >
        <option value="">{translator.format("editor.theme.inherited")}</option>
        {descriptor.values.map((option) => (
          <option key={option} value={option}>
            {translator.format(
              descriptor.labels[option] ?? "editor.theme.pxValue",
              { value: option },
            )}
          </option>
        ))}
      </select>
    </label>
  );
}

/** One finite select writing a single block's override entry. */
function BlockOverrideSelect({
  document,
  blockId,
  descriptor,
  value,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly blockId: string;
  readonly descriptor: StylingDescriptor;
  readonly value: string;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <StylingLevelSelect
      descriptor={descriptor}
      value={value}
      onSet={(next) =>
        onEdit(
          setBlockOverride(
            document,
            blockId,
            stylingLevelPatch(descriptor, next),
          ),
          translator.format(descriptor.labelKey),
        )
      }
      onReset={() =>
        onEdit(
          resetBlockOverrideProperty(
            document,
            blockId,
            descriptor.group,
            descriptor.key,
          ),
          translator.format(descriptor.labelKey),
        )
      }
    />
  );
}

function OverrideControls({
  document,
  blockId,
  override,
  readOnly,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly blockId: string;
  readonly override: ThemeOverride | undefined;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  const selected =
    (document.blocks ?? [])
      .flatMap((item) =>
        item.type === "section" ? (item.blocks ?? []) : [item],
      )
      .find((block) => block.id === blockId) ?? null;
  if (selected === null) {
    return <></>;
  }
  return (
    <fieldset
      className="mt-3 flex flex-col gap-2"
      disabled={readOnly}
      data-testid="theme-block-override"
    >
      <legend className="text-help font-semibold">
        {translator.format("editor.theme.blockOverrideLabel")}
      </legend>
      {stylingDescriptorsFor(selected.type).map((descriptor) => (
        <BlockOverrideSelect
          key={descriptor.key}
          document={document}
          blockId={blockId}
          descriptor={descriptor}
          value={stylingLevelValue(override, descriptor)}
          onEdit={onEdit}
        />
      ))}
      <Button
        variant="secondary"
        disabled={readOnly || override === undefined}
        onClick={() =>
          onEdit(
            resetBlockOverride(document, blockId),
            translator.format("editor.theme.resetOverrideAnnounced"),
          )
        }
      >
        {translator.format("editor.theme.resetOverride")}
      </Button>
    </fieldset>
  );
}

/**
 * The block-type defaults level of the inspector (T08.05): the same
 * meaningful per-target controls, written to the type's default entry so
 * every block of that type resolves them.
 */
/** One finite select writing the selected block type's default entry. */
function TypeDefaultSelect({
  document,
  blockType,
  descriptor,
  value,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly blockType: BlockType;
  readonly descriptor: StylingDescriptor;
  readonly value: string;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <StylingLevelSelect
      descriptor={descriptor}
      value={value}
      onSet={(next) =>
        onEdit(
          setTypeDefault(
            document,
            blockType,
            stylingLevelPatch(descriptor, next),
          ),
          translator.format(descriptor.labelKey),
        )
      }
      onReset={() =>
        onEdit(
          resetTypeDefaultProperty(
            document,
            blockType,
            descriptor.group,
            descriptor.key,
          ),
          translator.format(descriptor.labelKey),
        )
      }
    />
  );
}

function TypeDefaultControls({
  document,
  blockType,
  readOnly,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly blockType: BlockType;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  const typeDefault = documentTheme(document).typeDefaults?.[blockType];
  const typeLabel = translator.format(
    getBlockRegistryEntry(blockType).labelKey,
  );
  return (
    <fieldset
      className="mt-3 flex flex-col gap-2"
      disabled={readOnly}
      data-testid="theme-type-defaults"
    >
      <legend className="text-help font-semibold">
        {translator.format("editor.theme.typeDefaultsLabel", {
          type: typeLabel,
        })}
      </legend>
      <p className="text-help text-muted">
        {translator.format("editor.theme.typeDefaultsHelp")}
      </p>
      {stylingDescriptorsFor(blockType).map((descriptor) => (
        <TypeDefaultSelect
          key={descriptor.key}
          document={document}
          blockType={blockType}
          descriptor={descriptor}
          value={stylingLevelValue(typeDefault, descriptor)}
          onEdit={onEdit}
        />
      ))}
    </fieldset>
  );
}

/** The confirmation a bulk reset asks for: scope-named title and effects. */
function ResetConfirmationDialog({
  titleKey,
  descriptionKey,
  confirmKey,
  onConfirm,
  onCancel,
}: {
  readonly titleKey: WebMessageKey;
  readonly descriptionKey: WebMessageKey;
  readonly confirmKey: WebMessageKey;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="mt-3 flex flex-col gap-2 rounded-md border border-line p-3">
      <p className="text-control font-semibold">
        {translator.format(titleKey)}
      </p>
      <p className="text-help text-muted">
        {translator.format(descriptionKey)}
      </p>
      <div className="flex gap-2">
        <Button variant="primary" onClick={onConfirm}>
          {translator.format(confirmKey)}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          {translator.format("common.cancel")}
        </Button>
      </div>
    </div>
  );
}

/**
 * A bulk reset (T08.05): the button names its scope, the confirmation
 * states what it clears, and the operation applies as one undoable edit.
 */
function ResetWithConfirm({
  document,
  readOnly,
  onEdit,
  triggerKey,
  titleKey,
  descriptionKey,
  confirmKey,
  announcedKey,
  reset,
}: {
  readonly document: PageDocumentV1Draft;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
  readonly triggerKey: WebMessageKey;
  readonly titleKey: WebMessageKey;
  readonly descriptionKey: WebMessageKey;
  readonly confirmKey: WebMessageKey;
  readonly announcedKey: WebMessageKey;
  readonly reset: (document: PageDocumentV1Draft) => PageDocumentV1Draft;
}): ReactElement {
  const translator = useWebTranslator();
  const [confirmOpen, setConfirmOpen] = useState(false);
  return (
    <div className="mt-6">
      <Button
        variant="secondary"
        disabled={readOnly}
        onClick={() => setConfirmOpen(true)}
      >
        {translator.format(triggerKey)}
      </Button>
      {confirmOpen ? (
        <ResetConfirmationDialog
          titleKey={titleKey}
          descriptionKey={descriptionKey}
          confirmKey={confirmKey}
          onConfirm={() => {
            setConfirmOpen(false);
            onEdit(reset(document), translator.format(announcedKey));
          }}
          onCancel={() => setConfirmOpen(false)}
        />
      ) : null}
    </div>
  );
}

/** The bulk resets (T08.05): each identifies its scope and asks for confirmation. */
const BULK_RESETS = [
  {
    triggerKey: "editor.theme.resetBlockOverrides",
    titleKey: "editor.theme.resetBlockOverridesConfirmTitle",
    descriptionKey: "editor.theme.resetBlockOverridesConfirmDescription",
    confirmKey: "editor.theme.resetBlockOverridesConfirm",
    announcedKey: "editor.theme.resetBlockOverridesAnnounced",
    reset: resetBlockOverridesAll,
  },
  {
    triggerKey: "editor.theme.resetAll",
    titleKey: "editor.theme.resetAllConfirmTitle",
    descriptionKey: "editor.theme.resetAllConfirmDescription",
    confirmKey: "editor.theme.resetAllConfirm",
    announcedKey: "editor.theme.resetAllAnnounced",
    reset: resetAllAppearance,
  },
] as const;

/** Bulk "Reset block overrides" and "Reset all appearance" (CUS-01, T08.05). */
function BulkResetSections({
  document,
  readOnly,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  return (
    <>
      {BULK_RESETS.map((options) => (
        <ResetWithConfirm
          key={options.triggerKey}
          document={document}
          readOnly={readOnly}
          onEdit={onEdit}
          triggerKey={options.triggerKey}
          titleKey={options.titleKey}
          descriptionKey={options.descriptionKey}
          confirmKey={options.confirmKey}
          announcedKey={options.announcedKey}
          reset={options.reset}
        />
      ))}
    </>
  );
}

/** What one save attempt produced, before any state is written. */
type SnapshotSaveOutcome =
  | { readonly kind: "saved" }
  | { readonly kind: "name_taken"; readonly themeId: string }
  | { readonly kind: "quota_exceeded" }
  | { readonly kind: "unavailable" }
  | { readonly kind: "invalid-name" };

function classifySnapshotSave(
  result:
    | { readonly ok: true }
    | {
        readonly ok: false;
        readonly reason:
          "name_taken" | "quota_exceeded" | "asset_unavailable" | "unavailable";
        readonly themeId: string;
      },
): SnapshotSaveOutcome {
  if (result.ok) {
    return { kind: "saved" };
  }
  if (result.reason === "name_taken") {
    return { kind: "name_taken", themeId: result.themeId };
  }
  if (result.reason === "quota_exceeded") {
    return { kind: "quota_exceeded" };
  }
  return { kind: "unavailable" };
}

/** Applies one save outcome to the hook state. */
async function applySnapshotSaveOutcome(options: {
  readonly outcome: SnapshotSaveOutcome;
  readonly name: string;
  readonly onSaved: () => Promise<void>;
  readonly setName: (name: string) => void;
  readonly setError: (error: string | null) => void;
  readonly setReplaceTarget: (
    target: { id: string; name: string } | null,
  ) => void;
  readonly setNotice: (notice: string | null) => void;
  readonly translator: ReturnType<typeof useWebTranslator>;
}): Promise<void> {
  const { outcome, translator } = options;
  if (outcome.kind === "saved") {
    options.setName("");
    options.setError(null);
    options.setReplaceTarget(null);
    options.setNotice(translator.format("editor.theme.snapshotSaved"));
    await options.onSaved();
    return;
  }
  if (outcome.kind === "name_taken") {
    options.setReplaceTarget({ id: outcome.themeId, name: options.name });
    options.setError(translator.format("editor.theme.snapshotNameTaken"));
    return;
  }
  options.setError(
    translator.format(
      outcome.kind === "quota_exceeded"
        ? "editor.theme.snapshotQuotaExceeded"
        : "editor.theme.snapshotUnavailable",
      outcome.kind === "quota_exceeded"
        ? { max: limits.themes.perCreator }
        : {},
    ),
  );
}

interface SnapshotSaveState {
  readonly name: string;
  readonly setName: (name: string) => void;
  readonly error: string | null;
  readonly setError: (error: string | null) => void;
  readonly replaceTarget: { id: string; name: string } | null;
  readonly notice: string | null;
  readonly setNotice: (notice: string | null) => void;
  readonly save: (operation: "create" | "replace", themeId?: string) => void;
}

/** The private-theme save flow: name input, Replace target and outcomes. */
function useSnapshotSave(options: {
  readonly port: ThemeSnapshotsPort;
  readonly document: PageDocumentV1Draft;
  readonly onSaved: () => Promise<void>;
}): SnapshotSaveState {
  const translator = useWebTranslator();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function run(
    operation: "create" | "replace",
    themeId?: string,
  ): Promise<void> {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > limits.themes.nameMaxChars) {
      setError(
        translator.format("editor.theme.snapshotNameBounds", {
          max: limits.themes.nameMaxChars,
        }),
      );
      return;
    }
    const result = await options.port.save({
      operation,
      ...(themeId === undefined ? {} : { themeId }),
      name: trimmed,
      theme: extractThemeSnapshot(options.document),
    });
    await applySnapshotSaveOutcome({
      outcome: classifySnapshotSave(result),
      name: trimmed,
      onSaved: options.onSaved,
      setName,
      setError,
      setReplaceTarget,
      setNotice,
      translator,
    });
  }

  return {
    name,
    setName,
    error,
    setError,
    replaceTarget,
    notice,
    setNotice,
    save: (operation, themeId) => void run(operation, themeId),
  };
}

function useSnapshotsList(port: ThemeSnapshotsPort): {
  readonly snapshots: readonly ThemeSnapshotView[] | null;
  readonly error: string | null;
  readonly setError: (error: string | null) => void;
  readonly notice: string | null;
  readonly setNotice: (notice: string | null) => void;
  readonly reload: () => Promise<void>;
} {
  const translator = useWebTranslator();
  const [snapshots, setSnapshots] = useState<
    readonly ThemeSnapshotView[] | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    try {
      const result = await port.list();
      if (result.ok) {
        setSnapshots(result.snapshots);
        setError(null);
      } else {
        setError(translator.format("editor.theme.snapshotLoadFailed"));
      }
    } catch {
      setError(translator.format("editor.theme.snapshotLoadFailed"));
    }
  }, [port, translator]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    snapshots,
    error,
    setError,
    notice,
    setNotice,
    reload,
  };
}

function SnapshotsSection({
  document,
  readOnly,
  snapshotsPort,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly readOnly: boolean;
  readonly snapshotsPort: ThemeSnapshotsPort;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  const list = useSnapshotsList(snapshotsPort);
  const save = useSnapshotSave({
    port: snapshotsPort,
    document,
    onSaved: list.reload,
  });

  return (
    <div className="mt-6" data-testid="theme-snapshots">
      <h3 className="text-control font-semibold">
        {translator.format("editor.theme.snapshotsTitle")}
      </h3>
      <SnapshotNotices
        loadError={list.error}
        saveError={save.error}
        saveNotice={save.notice}
        listNotice={list.notice}
      />
      <SnapshotSaveForm
        readOnly={readOnly}
        name={save.name}
        replaceTarget={save.replaceTarget}
        onNameChange={save.setName}
        onSave={save.save}
      />
      <SnapshotList
        document={document}
        readOnly={readOnly}
        snapshots={list.snapshots}
        port={snapshotsPort}
        onEdit={onEdit}
        onReload={list.reload}
        onError={list.setError}
        onNotice={list.setNotice}
      />
    </div>
  );
}

function SnapshotNotices({
  loadError,
  saveError,
  saveNotice,
  listNotice,
}: {
  readonly loadError: string | null;
  readonly saveError: string | null;
  readonly saveNotice: string | null;
  readonly listNotice: string | null;
}): ReactElement {
  return (
    <>
      {loadError !== null ? (
        <AlertBanner tone="danger">{loadError}</AlertBanner>
      ) : null}
      {saveError !== null ? (
        <AlertBanner tone="danger">{saveError}</AlertBanner>
      ) : null}
      {saveNotice !== null ? (
        <p role="status" className="text-help text-muted">
          {saveNotice}
        </p>
      ) : null}
      {listNotice !== null ? (
        <p role="status" className="text-help text-muted">
          {listNotice}
        </p>
      ) : null}
    </>
  );
}

function SnapshotSaveForm({
  readOnly,
  name,
  replaceTarget,
  onNameChange,
  onSave,
}: {
  readonly readOnly: boolean;
  readonly name: string;
  readonly replaceTarget: { id: string; name: string } | null;
  readonly onNameChange: (name: string) => void;
  readonly onSave: (operation: "create" | "replace", themeId?: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="mt-2 flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-control">
        {translator.format("editor.theme.snapshotNameLabel")}
        <Input
          type="text"
          value={name}
          maxLength={limits.themes.nameMaxChars}
          disabled={readOnly}
          onChange={(event) => onNameChange(event.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={readOnly}
          onClick={() => onSave("create")}
        >
          {translator.format("editor.theme.snapshotSave")}
        </Button>
        {replaceTarget !== null ? (
          <Button
            variant="secondary"
            disabled={readOnly}
            onClick={() => onSave("replace", replaceTarget.id)}
          >
            {translator.format("editor.theme.snapshotReplace", {
              name: replaceTarget.name,
            })}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function SnapshotList({
  document,
  readOnly,
  snapshots,
  port,
  onEdit,
  onReload,
  onError,
  onNotice,
}: {
  readonly document: PageDocumentV1Draft;
  readonly readOnly: boolean;
  readonly snapshots: readonly ThemeSnapshotView[] | null;
  readonly port: ThemeSnapshotsPort;
  readonly onEdit: DesignPanelEdit;
  readonly onReload: () => Promise<void>;
  readonly onError: (error: string | null) => void;
  readonly onNotice: (notice: string | null) => void;
}): ReactElement {
  const translator = useWebTranslator();
  if (snapshots === null || snapshots.length === 0) {
    return (
      <p className="text-help text-muted">
        {translator.format("editor.theme.snapshotEmpty")}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {snapshots.map((snapshot) => (
        <SnapshotRow
          key={snapshot.id}
          document={document}
          readOnly={readOnly}
          snapshot={snapshot}
          port={port}
          onEdit={onEdit}
          onReload={onReload}
          onError={onError}
          onNotice={onNotice}
        />
      ))}
    </ul>
  );
}

function SnapshotRow({
  document,
  readOnly,
  snapshot,
  port,
  onEdit,
  onReload,
  onError,
  onNotice,
}: {
  readonly document: PageDocumentV1Draft;
  readonly readOnly: boolean;
  readonly snapshot: ThemeSnapshotView;
  readonly port: ThemeSnapshotsPort;
  readonly onEdit: DesignPanelEdit;
  readonly onReload: () => Promise<void>;
  readonly onError: (error: string | null) => void;
  readonly onNotice: (notice: string | null) => void;
}): ReactElement {
  const translator = useWebTranslator();
  const unavailable = snapshot.assets.some((asset) => !asset.ready);
  return (
    <li className="flex items-center justify-between gap-2 rounded-md border border-line p-2">
      <span className="text-control">{snapshot.name}</span>
      <span className="flex gap-2">
        <Button
          variant="secondary"
          disabled={readOnly || unavailable}
          onClick={() =>
            onEdit(
              applyThemeSnapshot(document, snapshot.theme, snapshot.id),
              translator.format("editor.theme.snapshotApplied"),
            )
          }
        >
          {translator.format("editor.theme.snapshotApply")}
        </Button>
        <Button
          variant="secondary"
          disabled={readOnly}
          onClick={() => {
            void deleteThemeSnapshot(
              port,
              snapshot.id,
              translator,
              onReload,
              onError,
              onNotice,
            );
          }}
        >
          {translator.format("editor.theme.snapshotDelete")}
        </Button>
      </span>
    </li>
  );
}

async function deleteThemeSnapshot(
  port: ThemeSnapshotsPort,
  themeId: string,
  translator: ReturnType<typeof useWebTranslator>,
  onReload: () => Promise<void>,
  onError: (error: string | null) => void,
  onNotice: (notice: string | null) => void,
): Promise<void> {
  try {
    const ok = await port.delete(themeId);
    if (ok) {
      onNotice(translator.format("editor.theme.snapshotDeleted"));
      await onReload();
    }
  } catch {
    onError(translator.format("editor.theme.snapshotLoadFailed"));
  }
}
