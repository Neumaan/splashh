import { defaults } from "@saas/config/defaults";
import { site } from "@saas/config/site";

export interface TokenSwatchItem {
  readonly id: string;
  readonly tokenName: string;
  readonly surfaceClass: string;
  readonly label: string;
}

export interface DevGalleryBadgeSample {
  readonly id: string;
  readonly tone: "good" | "warn" | "info" | "neutral" | "caution";
  readonly label: string;
}

export const DEV_GALLERY_COPY = {
  pageTitle: "Component & token gallery",
  pageSubtitle:
    "Development-only baseline covering notebook surfaces, light/warm-dark modes, primitives, overlays, and keyboard/focus states.",
  devOnlyNoticeTitle: "Development-only surface",
  devOnlyNoticeBody:
    "This route mounts only when import.meta.env.DEV is true and is excluded from production bundles.",
  backToHomeLabel: "Return to dashboard",
  skipToContentLabel: "Skip to main content",
  themeLabel: "Appearance",
  themeModes: {
    system: "System",
    light: "Light",
    dark: "Dark",
  },
  sections: {
    tokensTitle: "Semantic color tokens",
    tokensDescription:
      "Notebook neutrals, brand accents, and paired status surfaces resolved from CSS variables across light and warm-dark modes.",
    typographyTitle: "Typography & focus visibility",
    typographyDescription:
      "Self-hosted Bricolage Grotesque headings, DM Sans body copy, and global :focus-visible outline.",
    actionsTitle: "Buttons, badges & progress",
    actionsDescription:
      "Primary, brand, secondary, destructive, ghost, onDark, and dashed button variants plus status chips and step indicators.",
    formsTitle: "Form controls & validation states",
    formsDescription:
      "Controlled inputs, password visibility toggle, textarea, checkbox, switch, radio group, select, choice pills, and error wiring.",
    surfacesTitle: "Cards, lists, banners, tabs & accordion",
    surfacesDescription:
      "Flat notebook cards, quiet sub-panels, list rows, selectable rows, stat tiles, alert banners, toast banners, and disclosures.",
    overlaysTitle: "Dialogs, destructive confirmations & drawers",
    overlaysDescription:
      "Radix-backed modal dialogs, destructive AlertDialog confirmations, and slide-over drawers with focus restoration.",
  },
  tokenSwatches: [
    {
      id: "bg",
      tokenName: "--color-bg",
      surfaceClass: "bg-bg text-ink border-line",
      label: "Canvas background",
    },
    {
      id: "surface",
      tokenName: "--color-surface",
      surfaceClass: "bg-surface text-ink border-line",
      label: "Primary surface",
    },
    {
      id: "card",
      tokenName: "--color-card",
      surfaceClass: "bg-card text-ink border-line",
      label: "Elevated card",
    },
    {
      id: "card-quiet",
      tokenName: "--color-card-quiet",
      surfaceClass: "bg-card-quiet text-ink border-line",
      label: "Quiet card",
    },
    {
      id: "forest",
      tokenName: "--color-forest",
      surfaceClass: "bg-forest text-on-forest border-forest",
      label: "Brand forest",
    },
    {
      id: "lime",
      tokenName: "--color-lime",
      surfaceClass: "bg-lime text-lime-ink border-lime",
      label: "Accent lime",
    },
    {
      id: "good",
      tokenName: "--color-good-bg",
      surfaceClass: "bg-good-bg text-good-fg border-line",
      label: "Good status",
    },
    {
      id: "warn",
      tokenName: "--color-warn-bg",
      surfaceClass: "bg-warn-bg text-warn-fg border-warn-border",
      label: "Warning status",
    },
    {
      id: "info",
      tokenName: "--color-info-bg",
      surfaceClass: "bg-info-bg text-info-fg border-line",
      label: "Info status",
    },
    {
      id: "caution",
      tokenName: "--color-caution-bg",
      surfaceClass: "bg-caution-bg text-caution-fg border-line",
      label: "Caution status",
    },
  ] satisfies readonly TokenSwatchItem[],
  typography: {
    displaySample: `${site.name} Display Scale`,
    headingSample: "Heading 1 — Bricolage Grotesque",
    subheadingSample: "Heading 2 — Card & Section Title",
    bodySample:
      "Body text — DM Sans readable notebook copy for settings, forms, and creator workflows.",
    helpSample: "Help text — Supporting guidance and metadata.",
    overlineSample: "OVERLINE LABEL",
    focusActionLabel: "Keyboard focus target",
    focusActionStatus: "Focus target activated",
  },
  buttons: {
    primary: "Primary",
    brand: "Brand",
    secondary: "Secondary",
    destructive: "Destructive",
    ghost: "Ghost",
    dashed: "Dashed",
    onDark: "On dark",
    disabled: "Disabled",
    loading: "Saving",
    small: "Small",
    medium: "Medium",
    publicSize: "Public pill",
    iconButtonLabel: "Add item",
    copyValue: site.urls.marketing,
    copyLabel: "Copy address",
    copiedLabel: "Address copied",
    copyErrorLabel: "Copy failed",
  },
  badges: [
    { id: "good", tone: "good", label: "Active" },
    { id: "warn", tone: "warn", label: "Attention" },
    { id: "info", tone: "info", label: "In progress" },
    { id: "neutral", tone: "neutral", label: "Default" },
    { id: "caution", tone: "caution", label: "Pending" },
  ] satisfies readonly DevGalleryBadgeSample[],
  progress: {
    progressLabel: "Baseline completion",
    spinnerLabel: "Loading preview",
    stepperLabel: "Sample workflow steps",
    steps: [
      { id: "tokens", label: "Tokens", status: "done" },
      { id: "controls", label: "Controls", status: "current" },
      { id: "overlays", label: "Overlays", status: "upcoming" },
    ] as const,
  },
  forms: {
    toggleValidationLabel: "Simulate field error state",
    nameLabel: "Creator display name",
    nameHint: "Shown in this interactive preview only.",
    nameError: "Enter at least three characters.",
    nameInitial: "Asha Verma",
    passwordLabel: "Passphrase",
    passwordShow: "Show passphrase",
    passwordHide: "Hide passphrase",
    bioLabel: "Short bio",
    bioHint: "Multi-line vertical resize input.",
    bioInitial: "Writer and independent publisher.",
    consentCheckboxLabel: `Confirm minimum age (${String(defaults.legal.minimumAge)}+)`,
    consentCheckboxHint: "Demonstrates a 44px accessible checkbox row.",
    switchLabel: "Enable preview alerts",
    switchHint: "Accessible 44x26 switch track.",
    radioGroupLabel: "Preferred surface density",
    radioOptions: [
      {
        value: "comfortable",
        label: "Comfortable",
        description: "Standard notebook spacing.",
      },
      {
        value: "compact",
        label: "Compact",
        description: "Tighter list density for dense settings.",
      },
    ] as const,
    selectLabel: "Sample time zone",
    selectPlaceholder: "Select time zone",
    selectOptions: [
      { value: "UTC", label: "UTC" },
      { value: "America/New_York", label: "America/New_York" },
      { value: "Europe/London", label: "Europe/London" },
    ] as const,
    choicePillsLabel: "Sample filter pills",
    choicePills: [
      { value: "all", label: "All" },
      { value: "published", label: "Published" },
      { value: "drafts", label: "Drafts" },
    ] as const,
  },
  surfaces: {
    statLabel: "Contrast ratio",
    statValue: "16.8:1",
    statNote: "Ink on primary surface",
    statBadgeLabel: "Active",
    listTitle: "Semantic border token",
    listNote: "Meets >= 3.0:1 boundary contrast in both modes.",
    listBadgeLabel: "In progress",
    selectableTitle: "Selectable row",
    selectableDescription:
      "Click or press Space/Enter to toggle pressed state.",
    selectableBadge: "Selected",
    selectableUnselected: "Idle",
    quietPanelTitle: "Quiet panel container",
    quietPanelBody: "Sits inside a card using the recessed background token.",
    emptyTitle: "Empty state preview",
    emptyDescription:
      "Plain copy paired with a single primary follow-up action.",
    emptyAction: "Reset selection",
    bannerGoodTitle: "Status confirmed",
    bannerGoodBody: "Inline polite status banner announcement.",
    bannerWarnTitle: "Attention required",
    bannerWarnBody: "Inline warning banner with >= 4.5:1 text contrast.",
    showToastLabel: "Show toast banner",
    toastTitle: "Preferences updated",
    toastDescription: "Automatically pauses on hover or keyboard focus.",
    toastCloseLabel: "Dismiss toast preview",
    tabOneLabel: "Overview",
    tabTwoLabel: "States",
    tabHelp: "Underline tabs support ArrowLeft and ArrowRight navigation.",
    tabOneBody: "Primary tab panel content rendered with accessible focus.",
    tabTwoBody: "Secondary tab panel showcasing responsive layout reflow.",
    accordionHeading: "Disclosure FAQ preview",
    accordionItemOneTitle: "How is the gallery excluded from production?",
    accordionItemOneBody:
      "The route is mounted behind a static import.meta.env.DEV guard in apps/web/src/app.tsx.",
    accordionItemTwoTitle: "How do theme modes apply without flash?",
    accordionItemTwoBody:
      "The prepaint script reads the shared preference cookie before React mounts.",
  },
  overlays: {
    openDialogLabel: "Open modal dialog",
    dialogTitle: "Sample modal dialog",
    dialogDescription:
      "Focus stays trapped inside while open and returns to the trigger on Escape.",
    dialogCloseLabel: "Close modal dialog",
    dialogConfirmLabel: "Done",
    openAlertLabel: "Open destructive confirmation",
    alertTitle: "Confirm sample destructive action",
    alertDescription:
      "AlertDialog announces urgency and keeps Cancel as a clear safe exit.",
    alertCancelLabel: "Keep item",
    alertConfirmLabel: "Remove item",
    openDrawerLabel: "Open slide-over drawer",
    drawerTitle: "Sample slide-over drawer",
    drawerDescription:
      "Built on Radix Dialog with left/right sheet positioning and Escape dismissal.",
    drawerCloseLabel: "Close drawer",
    drawerBody: "Drawer body content remains keyboard reachable.",
  },
} as const;
