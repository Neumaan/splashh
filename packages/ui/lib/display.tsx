import * as AvatarPrimitive from "@radix-ui/react-avatar";
import type {
  ButtonHTMLAttributes,
  ComponentPropsWithoutRef,
  HTMLAttributes,
  ReactElement,
  ReactNode,
} from "react";

import { cn } from "./cn";
import { CARD_SURFACE_CLASSES, FOCUS_RING_CLASSES } from "./styles";

export type BadgeTone = "good" | "warn" | "info" | "neutral" | "caution";

const BADGE_TONE_CLASSES: Record<BadgeTone, string> = {
  good: "bg-good-bg text-good-fg",
  warn: "border border-warn-border bg-warn-bg text-warn-fg",
  info: "bg-info-bg text-info-fg",
  neutral: "bg-neutral-bg text-neutral-fg",
  caution: "bg-caution-bg text-caution-fg",
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  readonly tone?: BadgeTone | undefined;
}

/**
 * Compact status/category pill styled with paired semantic tokens.
 */
export function Badge({
  tone = "neutral",
  className,
  ...props
}: BadgeProps): ReactElement {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-overline font-bold",
        BADGE_TONE_CLASSES[tone],
        className,
      )}
      {...props}
    />
  );
}

export interface StatusChipProps {
  readonly label: string;
  readonly tone?: BadgeTone | undefined;
  readonly icon?: ReactNode | undefined;
  readonly className?: string | undefined;
}

/**
 * Non-interactive status chip requiring a visible text `label` (never color alone).
 */
export function StatusChip({
  label,
  tone = "neutral",
  icon,
  className,
}: StatusChipProps): ReactElement {
  return (
    <Badge tone={tone} className={className}>
      {icon !== undefined ? <span aria-hidden="true">{icon}</span> : null}
      <span>{label}</span>
    </Badge>
  );
}

export type AvatarSize = "sm" | "md" | "lg" | "public";

const AVATAR_SIZES: Record<AvatarSize, string> = {
  sm: "h-9 w-9 text-control",
  md: "h-target w-target text-body",
  lg: "h-14 w-14 text-card",
  public: "h-20 w-20 text-h2",
};

export interface AvatarProps
  extends ComponentPropsWithoutRef<typeof AvatarPrimitive.Root> {
  readonly size?: AvatarSize | undefined;
  readonly decorative?: boolean | undefined;
}

/**
 * Round Radix Avatar with initials fallback and optional `decorative` mode
 * (`aria-hidden="true"` when adjacent to visible name).
 */
export function Avatar({
  size = "md",
  decorative = false,
  className,
  ...props
}: AvatarProps): ReactElement {
  return (
    <AvatarPrimitive.Root
      aria-hidden={decorative ? true : undefined}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-pill bg-lime-soft font-bold text-forest-ink select-none",
        AVATAR_SIZES[size],
        className,
      )}
      {...props}
    />
  );
}

export type AvatarImageProps = ComponentPropsWithoutRef<
  typeof AvatarPrimitive.Image
>;

/**
 * Avatar photo element rendered inside `Avatar`.
 */
export function AvatarImage({
  className,
  ...props
}: AvatarImageProps): ReactElement {
  return (
    <AvatarPrimitive.Image
      className={cn("h-full w-full object-cover", className)}
      {...props}
    />
  );
}

export type AvatarFallbackProps = ComponentPropsWithoutRef<
  typeof AvatarPrimitive.Fallback
>;

/**
 * Monogram/initials fallback rendered when no image is available.
 */
export function AvatarFallback({
  className,
  ...props
}: AvatarFallbackProps): ReactElement {
  return (
    <AvatarPrimitive.Fallback
      className={cn(
        "flex h-full w-full items-center justify-center bg-lime-soft text-forest-ink",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Primary flat notebook card container (`1px line` border, `18px` radius).
 */
export function Card({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>): ReactElement {
  return (
    <div
      className={cn(CARD_SURFACE_CLASSES, "p-6", className)}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>): ReactElement {
  return <div className={cn("flex flex-col gap-1", className)} {...props} />;
}

export function CardTitle({
  className,
  ...props
}: HTMLAttributes<HTMLHeadingElement>): ReactElement {
  return (
    <h2
      className={cn("font-heading text-h2 font-bold text-ink", className)}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: HTMLAttributes<HTMLParagraphElement>): ReactElement {
  return (
    <p className={cn("text-help text-muted", className)} {...props} />
  );
}

export function CardContent({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>): ReactElement {
  return <div className={cn("mt-4 flex flex-col gap-4", className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>): ReactElement {
  return (
    <div
      className={cn("mt-5 flex flex-wrap items-center gap-2", className)}
      {...props}
    />
  );
}

/**
 * Quiet sub-group panel (`bg` fill, `12px` radius) inside a `Card`.
 */
export function QuietPanel({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>): ReactElement {
  return (
    <div
      className={cn("rounded-md bg-bg p-4 text-ink", className)}
      {...props}
    />
  );
}

export interface ListRowProps extends Omit<HTMLAttributes<HTMLLIElement>, "title"> {
  readonly title: ReactNode;
  readonly note?: ReactNode | undefined;
  readonly trailing?: ReactNode | undefined;
}

/**
 * Divided list item (`design-system.md` §3.14) for flat lists inside a card.
 */
export function ListRow({
  title,
  note,
  trailing,
  className,
  ...props
}: ListRowProps): ReactElement {
  return (
    <li
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-t border-divider py-3 first:border-t-0",
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-body font-semibold text-ink">{title}</span>
        {note !== undefined && note !== null ? (
          <span className="text-help text-muted">{note}</span>
        ) : null}
      </div>
      {trailing !== undefined ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {trailing}
        </div>
      ) : null}
    </li>
  );
}

export interface SelectableRowProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "title"> {
  readonly selected: boolean;
  readonly title: ReactNode;
  readonly description?: ReactNode | undefined;
  readonly trailing?: ReactNode | undefined;
}

/**
 * List-detail selectable button row (`>= 52px` tall, `aria-pressed`).
 */
export function SelectableRow({
  selected,
  title,
  description,
  trailing,
  type = "button",
  className,
  ...props
}: SelectableRowProps): ReactElement {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        "flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors duration-fast",
        selected
          ? "border-2 border-forest bg-lime-soft"
          : "border border-line bg-card hover:bg-bg",
        FOCUS_RING_CLASSES,
        className,
      )}
      {...props}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-body font-semibold text-ink">{title}</span>
        {description !== undefined && description !== null ? (
          <span className="text-help text-muted">{description}</span>
        ) : null}
      </span>
      {trailing !== undefined ? (
        <span className="shrink-0">{trailing}</span>
      ) : null}
    </button>
  );
}

export interface StatTileProps {
  readonly label: ReactNode;
  readonly value: ReactNode;
  readonly note?: ReactNode | undefined;
  readonly status?: ReactNode | undefined;
  readonly className?: string | undefined;
}

/**
 * Data-first statistic tile (`design-system.md` §3.16).
 */
export function StatTile({
  label,
  value,
  note,
  status,
  className,
}: StatTileProps): ReactElement {
  return (
    <div
      className={cn(
        "flex flex-col gap-1 rounded-md border border-line bg-card p-4 text-ink",
        className,
      )}
    >
      <span className="text-help text-muted">{label}</span>
      <span className="font-heading text-h1 font-bold tracking-tight text-ink">
        {value}
      </span>
      {note !== undefined || status !== undefined ? (
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-help text-muted">
          {note}
          {status}
        </div>
      ) : null}
    </div>
  );
}
