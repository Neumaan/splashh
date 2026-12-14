import { defaults } from "@saas/config/defaults";
import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  Toaster as SonnerToaster,
  toast as sonnerToast,
  type ToasterProps as SonnerToasterProps,
} from "sonner";

import {
  CheckCircle,
  CircleNotch,
  Info,
  UiIcon,
  Warning,
  WarningCircle,
  X,
} from "../icons";
import { cn } from "./cn";
import { FOCUS_RING_CLASSES, INTERACTIVE_TARGET_CLASSES } from "./styles";

const TOAST_ICON_SIZE = 18;
const TOAST_CLOSE_ICON_SIZE = 16;

export const toast = sonnerToast;

export interface ToasterProps
  extends Omit<SonnerToasterProps, "containerAriaLabel"> {
  readonly closeLabel: string;
  readonly ariaLabel?: string | undefined;
}

/**
 * Shared Sonner toaster configured with `defaults.ui.toastDurationMs` (8s),
 * Phosphor status/close icons, and caller-supplied accessible labels.
 */
export function Toaster({
  closeLabel,
  ariaLabel,
  duration = defaults.ui.toastDurationMs,
  closeButton = true,
  toastOptions,
  icons,
  ...props
}: ToasterProps): ReactElement {
  return (
    <SonnerToaster
      duration={duration}
      closeButton={closeButton}
      {...(ariaLabel !== undefined ? { containerAriaLabel: ariaLabel } : {})}
      toastOptions={{
        ...toastOptions,
        closeButtonAriaLabel: closeLabel,
        classNames: {
          toast:
            "rounded-md border border-line bg-card text-ink shadow-sm font-sans text-body",
          title: "font-semibold text-ink",
          description: "text-help text-muted",
          closeButton:
            "min-h-target min-w-target rounded-sm text-muted hover:text-ink",
          ...toastOptions?.classNames,
        },
      }}
      icons={{
        success: (
          <UiIcon
            icon={CheckCircle}
            size={TOAST_ICON_SIZE}
            className="text-forest"
          />
        ),
        info: (
          <UiIcon
            icon={Info}
            size={TOAST_ICON_SIZE}
            className="text-info-fg"
          />
        ),
        warning: (
          <UiIcon
            icon={Warning}
            size={TOAST_ICON_SIZE}
            className="text-caution-fg"
          />
        ),
        error: (
          <UiIcon
            icon={WarningCircle}
            size={TOAST_ICON_SIZE}
            className="text-danger"
          />
        ),
        loading: (
          <UiIcon
            icon={CircleNotch}
            size={TOAST_ICON_SIZE}
            className="animate-spin text-muted"
          />
        ),
        close: <UiIcon icon={X} size={TOAST_CLOSE_ICON_SIZE} />,
        ...icons,
      }}
      {...props}
    />
  );
}

export type ToastBannerTone = "good" | "warn" | "info" | "neutral" | "danger";

export interface ToastBannerProps {
  readonly open: boolean;
  readonly onDismiss: () => void;
  readonly closeLabel: string;
  readonly title: ReactNode;
  readonly description?: ReactNode | undefined;
  readonly tone?: ToastBannerTone | undefined;
  readonly durationMs?: number | undefined;
  readonly politeness?: "polite" | "assertive" | undefined;
  readonly className?: string | undefined;
}

const BANNER_TONES: Record<ToastBannerTone, string> = {
  good: "border-line bg-good-bg text-good-fg",
  warn: "border-warn-border bg-warn-bg text-warn-fg",
  info: "border-line bg-info-bg text-info-fg",
  neutral: "border-line bg-card text-ink",
  danger: "border-warn-border bg-warn-bg text-warn-fg",
};

/**
 * Accessible toast/status banner enforcing `defaults.ui.toastDurationMs` (8s)
 * dismissal that pauses on hover and keyboard focus, with an explicit dismiss control.
 */
export function ToastBanner({
  open,
  onDismiss,
  closeLabel,
  title,
  description,
  tone = "neutral",
  durationMs = defaults.ui.toastDurationMs,
  politeness = "polite",
  className,
}: ToastBannerProps): ReactElement | null {
  const [paused, setPaused] = useState(false);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!open || paused || durationMs <= 0) {
      return undefined;
    }
    const timer = globalThis.setTimeout(() => {
      onDismissRef.current();
    }, durationMs);
    return () => {
      globalThis.clearTimeout(timer);
    };
  }, [open, paused, durationMs]);

  if (!open) {
    return null;
  }

  const handleBlur = (event: FocusEvent<HTMLDivElement>): void => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setPaused(false);
    }
  };

  return (
    <div
      role="status"
      aria-live={politeness}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={handleBlur}
      className={cn(
        "flex items-start justify-between gap-3 rounded-md border px-4 py-3 shadow-sm",
        BANNER_TONES[tone],
        className,
      )}
    >
      <div className="flex flex-col gap-0.5 py-1">
        <p className="text-control font-semibold">{title}</p>
        {description !== undefined && description !== null ? (
          <p className="text-help opacity-90">{description}</p>
        ) : null}
      </div>
      <button
        type="button"
        aria-label={closeLabel}
        onClick={onDismiss}
        className={cn(
          "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-sm hover:opacity-80",
          INTERACTIVE_TARGET_CLASSES,
          FOCUS_RING_CLASSES,
        )}
      >
        <UiIcon icon={X} size={TOAST_CLOSE_ICON_SIZE} />
      </button>
    </div>
  );
}
