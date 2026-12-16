import type { HTMLAttributes, ReactElement } from "react";

import { Check, CircleNotch, UiIcon } from "../icons";
import { cn } from "./cn";

const ICON_SIZE_SM = 16;
const ICON_SIZE_MD = 20;
const ICON_SIZE_LG = 24;
const PROGRESS_MIN = 0;
const PROGRESS_MAX_DEFAULT = 100;
const PERCENT_SCALE = 100;

export type SpinnerSize = "sm" | "md" | "lg";

const SPINNER_ICON_SIZES: Record<SpinnerSize, number> = {
  sm: ICON_SIZE_SM,
  md: ICON_SIZE_MD,
  lg: ICON_SIZE_LG,
};

export interface SpinnerProps extends Omit<
  HTMLAttributes<HTMLSpanElement>,
  "children"
> {
  readonly size?: SpinnerSize | undefined;
  readonly label?: string | undefined;
}

/**
 * Accessible loading indicator built on Phosphor `CircleNotch`.
 * Decorative when `label` is omitted; announces `role="status"` when `label` is provided.
 */
export function Spinner({
  size = "md",
  label,
  className,
  ...props
}: SpinnerProps): ReactElement {
  const isAnnounced = label !== undefined && label.length > 0;
  return (
    <span
      {...(isAnnounced
        ? { role: "status", "aria-label": label }
        : { "aria-hidden": true })}
      className={cn("inline-flex items-center justify-center", className)}
      {...props}
    >
      <UiIcon
        icon={CircleNotch}
        size={SPINNER_ICON_SIZES[size]}
        className="animate-spin"
      />
    </span>
  );
}

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  readonly decorative?: boolean | undefined;
}

/**
 * Subtle warm-divider skeleton block respecting `prefers-reduced-motion`.
 */
export function Skeleton({
  decorative = true,
  className,
  ...props
}: SkeletonProps): ReactElement {
  return (
    <div
      aria-hidden={decorative ? true : undefined}
      className={cn("animate-pulse rounded-xs bg-divider", className)}
      {...props}
    />
  );
}

export interface ProgressProps extends HTMLAttributes<HTMLDivElement> {
  readonly value: number;
  readonly max?: number | undefined;
  readonly label: string;
}

/**
 * Accessible horizontal progress meter using `divider` track and `forest` fill.
 */
export function Progress({
  value,
  max = PROGRESS_MAX_DEFAULT,
  label,
  className,
  ...props
}: ProgressProps): ReactElement {
  const safeMax = max > PROGRESS_MIN ? max : PROGRESS_MAX_DEFAULT;
  const clamped = Math.min(Math.max(value, PROGRESS_MIN), safeMax);
  const percent = (clamped / safeMax) * PERCENT_SCALE;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={PROGRESS_MIN}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
      className={cn(
        "h-2 w-full overflow-hidden rounded-xs bg-divider",
        className,
      )}
      {...props}
    >
      <div
        className="h-full rounded-xs bg-forest transition-[width] duration-normal"
        style={{ width: `${String(percent)}%` }}
      />
    </div>
  );
}

export type StepperStatus = "done" | "current" | "upcoming";

export interface StepperStep {
  readonly id: string;
  readonly label: string;
  readonly status: StepperStatus;
}

export interface StepperProps {
  readonly label: string;
  readonly steps: readonly StepperStep[];
  readonly className?: string | undefined;
}

const STEP_CLASSES: Record<StepperStatus, string> = {
  done: "bg-lime-soft text-forest-ink",
  current: "bg-ink text-on-ink",
  upcoming: "bg-divider text-ink-2",
};

/**
 * Multi-step onboarding/wizard pill indicator (`done` | `current` | `upcoming`).
 */
export function Stepper({
  label,
  steps,
  className,
}: StepperProps): ReactElement {
  return (
    <ol
      aria-label={label}
      className={cn("flex flex-wrap items-center gap-2", className)}
    >
      {steps.map((step, index) => (
        <li
          key={step.id}
          aria-current={step.status === "current" ? "step" : undefined}
          className={cn(
            "inline-flex min-h-target items-center gap-1.5 rounded-pill px-3.5 text-control font-semibold",
            STEP_CLASSES[step.status],
          )}
        >
          {step.status === "done" ? (
            <UiIcon icon={Check} size={ICON_SIZE_SM} weight="bold" />
          ) : (
            <span>{index + 1}</span>
          )}
          <span>{step.label}</span>
        </li>
      ))}
    </ol>
  );
}
