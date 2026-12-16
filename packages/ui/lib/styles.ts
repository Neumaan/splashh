/**
 * Shared Tailwind v4 token class presets for `@saas/ui` primitives.
 * All visual values reference `@theme` variables from `tokens.css`.
 */

export const FOCUS_RING_CLASSES =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

export const INTERACTIVE_TARGET_CLASSES = "min-h-target min-w-target";

export const CONTROL_FIELD_CLASSES =
  "w-full rounded-sm border border-control-border bg-card px-3.5 text-body text-ink transition-colors duration-fast placeholder:text-muted-2 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger";

export const OVERLAY_BACKDROP_CLASSES =
  "fixed inset-0 z-modal bg-backdrop transition-opacity duration-drawer";

export const CARD_SURFACE_CLASSES =
  "rounded-lg border border-line bg-card text-ink";

export const POPOVER_SURFACE_CLASSES =
  "rounded-md border border-line bg-card text-ink shadow-sm";
