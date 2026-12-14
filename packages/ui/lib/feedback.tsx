import * as SeparatorPrimitive from "@radix-ui/react-separator";
import {
  useEffect,
  useState,
  type ComponentPropsWithoutRef,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";

import {
  CaretRight,
  Check,
  CheckCircle,
  Copy,
  Info,
  UiIcon,
  Warning,
  WarningCircle,
} from "../icons";
import { Button, type ButtonSize, type ButtonVariant } from "./button";
import { cn } from "./cn";
import { FOCUS_RING_CLASSES } from "./styles";

const ALERT_ICON_SIZE = 20;
const BREADCRUMB_SEPARATOR_SIZE = 14;
const COPY_ICON_SIZE = 16;

export interface EmptyStateProps {
  readonly title: ReactNode;
  readonly description?: ReactNode | undefined;
  readonly action?: ReactNode | undefined;
  readonly className?: string | undefined;
}

/**
 * Centered empty state (`design-system.md` §3.27): plain copy + one next action.
 */
export function EmptyState({
  title,
  description,
  action,
  className,
}: EmptyStateProps): ReactElement {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-line bg-card-quiet px-6 py-10 text-center",
        className,
      )}
    >
      <p className="font-heading text-card font-bold text-ink">{title}</p>
      {description !== undefined && description !== null ? (
        <p className="max-w-md text-body text-muted">{description}</p>
      ) : null}
      {action !== undefined ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

export type AlertBannerTone = "good" | "warn" | "info" | "danger";

export interface AlertBannerProps {
  readonly tone?: AlertBannerTone | undefined;
  readonly title?: ReactNode | undefined;
  readonly children: ReactNode;
  readonly action?: ReactNode | undefined;
  readonly role?: "status" | "alert" | undefined;
  readonly className?: string | undefined;
}

const ALERT_STYLES: Record<AlertBannerTone, string> = {
  good: "border-line bg-good-bg text-good-fg",
  warn: "border-warn-border bg-warn-bg text-warn-fg",
  info: "border-line bg-info-bg text-info-fg",
  danger: "border-warn-border bg-warn-bg text-warn-fg",
};

const ALERT_ICONS = {
  good: CheckCircle,
  warn: Warning,
  info: Info,
  danger: WarningCircle,
} as const;

/**
 * Inline status/warning/error banner (`role="alert"` for warn/danger by default,
 * `role="status"` for good/info).
 */
export function AlertBanner({
  tone = "info",
  title,
  children,
  action,
  role,
  className,
}: AlertBannerProps): ReactElement {
  const resolvedRole =
    role ?? (tone === "warn" || tone === "danger" ? "alert" : "status");
  const IconComponent = ALERT_ICONS[tone];

  return (
    <div
      role={resolvedRole}
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 rounded-md border px-4 py-3",
        ALERT_STYLES[tone],
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <UiIcon
          icon={IconComponent}
          size={ALERT_ICON_SIZE}
          className="mt-0.5 shrink-0"
        />
        <div className="flex flex-col gap-0.5">
          {title !== undefined && title !== null ? (
            <p className="text-control font-bold">{title}</p>
          ) : null}
          <div className="text-body">{children}</div>
        </div>
      </div>
      {action !== undefined ? (
        <div className="shrink-0">{action}</div>
      ) : null}
    </div>
  );
}

export interface BreadcrumbProps {
  readonly label: string;
  readonly children: ReactNode;
  readonly className?: string | undefined;
}

/**
 * Accessible breadcrumb navigation landmark.
 */
export function Breadcrumb({
  label,
  children,
  className,
}: BreadcrumbProps): ReactElement {
  return (
    <nav aria-label={label} className={className}>
      <ol className="flex flex-wrap items-center gap-1.5 text-control text-muted">
        {children}
      </ol>
    </nav>
  );
}

export interface BreadcrumbItemProps {
  readonly href?: string | undefined;
  readonly current?: boolean | undefined;
  readonly children: ReactNode;
}

/**
 * Single breadcrumb trail segment with separator before current/subsequent items.
 */
export function BreadcrumbItem({
  href,
  current = false,
  children,
}: BreadcrumbItemProps): ReactElement {
  return (
    <li className="inline-flex items-center gap-1.5">
      {current || href === undefined ? (
        <span
          aria-current={current ? "page" : undefined}
          className={cn(current && "font-semibold text-ink")}
        >
          {children}
        </span>
      ) : (
        <>
          <a
            href={href}
            className={cn(
              "inline-flex min-h-target items-center rounded-xs px-1 hover:text-ink",
              FOCUS_RING_CLASSES,
            )}
          >
            {children}
          </a>
          <UiIcon
            icon={CaretRight}
            size={BREADCRUMB_SEPARATOR_SIZE}
            className="text-muted-2"
          />
        </>
      )}
    </li>
  );
}

export type SeparatorProps = ComponentPropsWithoutRef<
  typeof SeparatorPrimitive.Root
>;

/**
 * Horizontal or vertical rule backed by Radix Separator.
 */
export function Separator({
  className,
  orientation = "horizontal",
  decorative = true,
  ...props
}: SeparatorProps): ReactElement {
  return (
    <SeparatorPrimitive.Root
      decorative={decorative}
      orientation={orientation}
      className={cn(
        "shrink-0 bg-divider",
        orientation === "horizontal" ? "h-px w-full" : "h-full w-px",
        className,
      )}
      {...props}
    />
  );
}

type CopyState = "idle" | "copied" | "error";

export interface CopyButtonProps {
  readonly value: string;
  readonly label: string;
  readonly copiedLabel: string;
  readonly errorLabel: string;
  readonly variant?: ButtonVariant | undefined;
  readonly size?: ButtonSize | undefined;
  readonly className?: string | undefined;
  readonly onCopied?: (() => void) | undefined;
}

/**
 * Clipboard copy button using `navigator.clipboard.writeText` with polite
 * `role="status"` announcement and caller-supplied labels.
 */
export function CopyButton({
  value,
  label,
  copiedLabel,
  errorLabel,
  variant = "secondary",
  size = "sm",
  className,
  onCopied,
}: CopyButtonProps): ReactElement {
  const [status, setStatus] = useState<CopyState>("idle");

  useEffect(() => {
    setStatus("idle");
  }, [value]);

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
      onCopied?.();
    } catch {
      setStatus("error");
    }
  };

  const announcement =
    status === "copied" ? copiedLabel : status === "error" ? errorLabel : "";
  const visibleLabel =
    status === "copied" ? copiedLabel : status === "error" ? errorLabel : label;

  return (
    <span className="inline-flex items-center">
      <Button
        variant={variant}
        size={size}
        onClick={() => void handleCopy()}
        onBlur={() => setStatus("idle")}
        className={className}
      >
        <UiIcon
          icon={status === "copied" ? Check : Copy}
          size={COPY_ICON_SIZE}
        />
        <span>{visibleLabel}</span>
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </span>
  );
}

export type ScrollAreaProps = HTMLAttributes<HTMLDivElement>;

/**
 * Accessible scrollable container preserving keyboard focusability when labelled.
 */
export function ScrollArea({
  className,
  tabIndex = 0,
  ...props
}: ScrollAreaProps): ReactElement {
  return (
    <div
      tabIndex={tabIndex}
      className={cn("overflow-auto", FOCUS_RING_CLASSES, className)}
      {...props}
    />
  );
}
