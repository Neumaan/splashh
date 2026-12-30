import type {
  PageDocumentV1Draft,
  PageTheme,
  ThemeOverride,
  ThemeSnapshotView,
} from "@saas/api-contract";
import {
  curatedFontFamilies,
  isCuratedFontFamilyDelivered,
  type CuratedFontFamily,
} from "@saas/config/fonts";
import { limits } from "@saas/config/limits";
import { themePresets } from "@saas/config/themes";
import { resolveThemeAppearance } from "@saas/page-renderer";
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

import { useWebTranslator, type WebMessageKey } from "../lib/i18n";
import {
  applyThemePreset,
  applyThemeSnapshot,
  documentTheme,
  extractThemeSnapshot,
  resetAllAppearance,
  resetBlockOverride,
  resetBlockOverrideProperty,
  setAppearanceControl,
  setBlockOverride,
  setPaletteRole,
  setThemeFont,
  setThemeMode,
} from "./theme-commands";
import type { FontAssetOption, FontAssetsPort } from "./font-assets-port";
import type { ThemeSnapshotsPort } from "./theme-snapshots-port";

/**
 * The T08.01 design panel: preset picker, the four editable palette roles per
 * variant, the finite appearance controls, decoration opt-ins, the resolution
 * inspector with scoped resets, and the private named-theme surface with
 * explicit Replace or Save as new. Every edit the panel applies is one
 * undoable page-state edit through `onEdit` (CUS-01).
 */

export interface DesignPanelProps {
  readonly document: PageDocumentV1Draft;
  readonly selectedBlockId: string | null;
  readonly readOnly: boolean;
  readonly snapshotsPort: ThemeSnapshotsPort;
  readonly fontAssetsPort: FontAssetsPort;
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
  const [confirmResetAll, setConfirmResetAll] = useState(false);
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
          activeVariant={activeVariant}
          variant={variant}
          onVariantChange={setVariant}
          confirmResetAll={confirmResetAll}
          onConfirmResetAllChange={setConfirmResetAll}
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
  activeVariant,
  variant,
  onVariantChange,
  confirmResetAll,
  onConfirmResetAllChange,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly selectedBlockId: string | null;
  readonly readOnly: boolean;
  readonly snapshotsPort: ThemeSnapshotsPort;
  readonly fontAssetsPort: FontAssetsPort;
  readonly activeVariant: "light" | "dark";
  readonly variant: "light" | "dark";
  readonly onVariantChange: (variant: "light" | "dark") => void;
  readonly confirmResetAll: boolean;
  readonly onConfirmResetAllChange: (open: boolean) => void;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  return (
    <>
      <AppearanceSections
        document={document}
        readOnly={readOnly}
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
        confirmResetAll={confirmResetAll}
        onConfirmResetAllChange={onConfirmResetAllChange}
        onEdit={onEdit}
      />
    </>
  );
}

function AppearanceSections({
  document,
  readOnly,
  activeVariant,
  variant,
  onVariantChange,
  onEdit,
  fontAssetsPort,
}: {
  readonly document: PageDocumentV1Draft;
  readonly readOnly: boolean;
  readonly activeVariant: "light" | "dark";
  readonly variant: "light" | "dark";
  readonly onVariantChange: (variant: "light" | "dark") => void;
  readonly onEdit: DesignPanelEdit;
  readonly fontAssetsPort: FontAssetsPort;
}): ReactElement {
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
  confirmResetAll,
  onConfirmResetAllChange,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly selectedBlockId: string | null;
  readonly readOnly: boolean;
  readonly snapshotsPort: ThemeSnapshotsPort;
  readonly confirmResetAll: boolean;
  readonly onConfirmResetAllChange: (open: boolean) => void;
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
      <ResetAllSection
        document={document}
        readOnly={readOnly}
        onEdit={onEdit}
        confirmOpen={confirmResetAll}
        onConfirmOpenChange={onConfirmResetAllChange}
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

type FiniteControlEntry<K extends string> = readonly [
  K,
  WebMessageKey,
  readonly string[],
  Partial<Record<string, WebMessageKey>>,
];

const BODY_SIZE_ENTRY: FiniteControlEntry<"bodySize"> = [
  "bodySize",
  "editor.theme.controlBodySize",
  ["14", "16", "18"],
  {},
];

const CONTROL_ENTRIES: readonly FiniteControlEntry<ControlKey>[] = [
  [
    "corners",
    "editor.theme.controlCorners",
    ["square", "rounded", "pill"],
    {
      square: "editor.theme.valueSquare",
      rounded: "editor.theme.valueRounded",
      pill: "editor.theme.valuePill",
    },
  ],
  ["buttonHeight", "editor.theme.controlButtonHeight", ["48", "52", "60"], {}],
  ["blockGap", "editor.theme.controlBlockGap", ["8", "12", "20"], {}],
  [
    "contentWidth",
    "editor.theme.controlContentWidth",
    ["400", "560", "680"],
    {},
  ],
  [
    "alignment",
    "editor.theme.controlAlignment",
    ["start", "center", "end"],
    {
      start: "editor.theme.valueStart",
      center: "editor.theme.valueCentre",
      end: "editor.theme.valueEnd",
    },
  ],
  [
    "linkStyle",
    "editor.theme.controlLinkStyle",
    ["filled", "outline"],
    {
      filled: "editor.theme.valueFilled",
      outline: "editor.theme.valueOutline",
    },
  ],
  [
    "shadow",
    "editor.theme.controlShadow",
    ["none", "soft", "lifted"],
    {
      none: "editor.theme.valueNone",
      soft: "editor.theme.valueSoft",
      lifted: "editor.theme.valueLifted",
    },
  ],
  [
    "entrance",
    "editor.theme.controlEntrance",
    ["none", "fade", "rise"],
    {
      none: "editor.theme.valueNone",
      fade: "editor.theme.valueFade",
      rise: "editor.theme.valueRise",
    },
  ],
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
            entry={BODY_SIZE_ENTRY}
            theme={theme}
            onEdit={onEdit}
          />
        </label>
        {CONTROL_ENTRIES.map((entry) => (
          <label key={entry[0]} className="flex flex-col gap-1 text-control">
            {translator.format(entry[1])}
            <ControlSelect
              document={document}
              entry={entry}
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
          setAppearanceControl(document, "controls", { [key]: next }),
          translator.format(labelKey),
        )
      }
    />
  );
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
    </fieldset>
  );
}

const INSPECTOR_PROPERTIES = [
  ["controls.corners", "editor.theme.controlCorners"],
  ["controls.linkStyle", "editor.theme.controlLinkStyle"],
  ["controls.shadow", "editor.theme.controlShadow"],
] as const;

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
    (document.blocks ?? []).find((block) => block.id === selectedBlockId) ??
    null;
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
      <dl className="mt-2 flex flex-col gap-1">
        {INSPECTOR_PROPERTIES.map(([path, labelKey]) => (
          <div key={path} className="flex justify-between gap-2 text-control">
            <dt>
              <ControlLabel labelKey={labelKey} />
            </dt>
            <dd>
              <SourceLabel source={resolved.provenance[path] ?? "theme"} />
            </dd>
          </div>
        ))}
      </dl>
      <OverrideControls
        document={document}
        blockId={selected.id}
        override={theme.overrides?.blocks?.[selected.id]}
        readOnly={readOnly}
        onEdit={onEdit}
      />
    </div>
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

const OVERRIDE_CONTROLS = [
  ["corners", "editor.theme.controlCorners", ["square", "rounded", "pill"]],
  ["linkStyle", "editor.theme.controlLinkStyle", ["filled", "outline"]],
  ["shadow", "editor.theme.controlShadow", ["none", "soft", "lifted"]],
] as const;

function OverrideSelect({
  document,
  blockId,
  controlKey,
  labelKey,
  values,
  value,
  onEdit,
}: {
  readonly document: PageDocumentV1Draft;
  readonly blockId: string;
  readonly controlKey: "corners" | "linkStyle" | "shadow";
  readonly labelKey: WebMessageKey;
  readonly values: readonly string[];
  readonly value: string | undefined;
  readonly onEdit: DesignPanelEdit;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <label className="flex flex-col gap-1 text-control">
      {translator.format(labelKey)}
      <select
        aria-label={translator.format(labelKey)}
        value={value ?? ""}
        onChange={(event) => {
          const next = event.target.value;
          onEdit(
            next === ""
              ? resetBlockOverrideProperty(
                  document,
                  blockId,
                  "controls",
                  controlKey,
                )
              : setBlockOverride(document, blockId, {
                  controls: { [controlKey]: next },
                }),
            translator.format(labelKey),
          );
        }}
      >
        <option value="">{translator.format("editor.theme.inherited")}</option>
        {values.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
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
  return (
    <fieldset className="mt-3 flex flex-col gap-2" disabled={readOnly}>
      <legend className="text-help font-semibold">
        {translator.format("editor.theme.blockOverrideLabel")}
      </legend>
      {OVERRIDE_CONTROLS.map(([key, labelKey, values]) => (
        <OverrideSelect
          key={key}
          document={document}
          blockId={blockId}
          controlKey={key}
          labelKey={labelKey}
          values={values}
          value={override?.controls?.[key]}
          onEdit={onEdit}
        />
      ))}
      <Button
        variant="secondary"
        disabled={readOnly || override === undefined}
        onClick={() =>
          onEdit(
            resetBlockOverride(document, blockId),
            translator.format("editor.theme.resetBlockOverrides"),
          )
        }
      >
        {translator.format("editor.theme.resetBlockOverrides")}
      </Button>
    </fieldset>
  );
}

function ResetAllSection({
  document,
  readOnly,
  onEdit,
  confirmOpen,
  onConfirmOpenChange,
}: {
  readonly document: PageDocumentV1Draft;
  readonly readOnly: boolean;
  readonly onEdit: DesignPanelEdit;
  readonly confirmOpen: boolean;
  readonly onConfirmOpenChange: (open: boolean) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="mt-6">
      <Button
        variant="secondary"
        disabled={readOnly}
        onClick={() => onConfirmOpenChange(true)}
      >
        {translator.format("editor.theme.resetAll")}
      </Button>
      {confirmOpen ? (
        <div className="mt-3 flex flex-col gap-2 rounded-md border border-line p-3">
          <p className="text-control font-semibold">
            {translator.format("editor.theme.resetAllConfirmTitle")}
          </p>
          <p className="text-help text-muted">
            {translator.format("editor.theme.resetAllConfirmDescription")}
          </p>
          <div className="flex gap-2">
            <Button
              variant="primary"
              onClick={() => {
                onConfirmOpenChange(false);
                onEdit(
                  resetAllAppearance(document),
                  translator.format("editor.theme.resetAllAnnounced"),
                );
              }}
            >
              {translator.format("editor.theme.resetAllConfirm")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => onConfirmOpenChange(false)}
            >
              {translator.format("common.cancel")}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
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
