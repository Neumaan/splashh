import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, ReactElement, ReactNode } from "react";

import { cn } from "./cn";
import { Spinner } from "./spinner";
import { FOCUS_RING_CLASSES, INTERACTIVE_TARGET_CLASSES } from "./styles";

/**
 * Design system §3.1 button variants and sizes.
 */
export const buttonVariants = cva(
  cn(
    "inline-flex cursor-pointer items-center justify-center gap-2 font-semibold transition-colors duration-fast disabled:pointer-events-none disabled:opacity-50",
    FOCUS_RING_CLASSES,
  ),
  {
    variants: {
      variant: {
        primary: "bg-ink text-on-ink hover:opacity-90",
        brand: "bg-forest text-on-forest hover:opacity-90",
        secondary:
          "border border-control-border bg-card text-ink hover:bg-bg",
        destructive:
          "border border-warn-border bg-warn-bg text-warn-fg hover:opacity-90",
        ghost:
          "bg-transparent text-forest underline underline-offset-4 hover:bg-bg",
        onDark: "bg-lime text-lime-ink hover:opacity-90",
        dashed:
          "border border-dashed border-off bg-transparent text-ink hover:bg-bg",
      },
      size: {
        sm: "min-h-target rounded-sm px-3.5 text-control",
        md: "min-h-target rounded-sm px-4.5 text-body",
        public: "min-h-target-public rounded-pill px-6 text-body-lg",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "md",
    },
  },
);

export type ButtonVariant = NonNullable<
  VariantProps<typeof buttonVariants>["variant"]
>;
export type ButtonSize = NonNullable<
  VariantProps<typeof buttonVariants>["size"]
>;

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  readonly asChild?: boolean | undefined;
  readonly loading?: boolean | undefined;
}

/**
 * Accessible action button supporting `asChild` composition, `loading` state
 * with `aria-busy`, and >= 44px minimum target height.
 */
export function Button({
  variant,
  size,
  asChild = false,
  loading = false,
  disabled = false,
  type = "button",
  className,
  children,
  ...props
}: ButtonProps): ReactElement {
  const isDisabled = disabled || loading;
  const classes = cn(buttonVariants({ variant, size }), className);

  if (asChild) {
    return (
      <Slot
        aria-busy={loading ? true : undefined}
        aria-disabled={isDisabled ? true : undefined}
        className={classes}
        {...props}
      >
        {children}
      </Slot>
    );
  }

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading ? true : undefined}
      className={classes}
      {...props}
    >
      {loading ? <Spinner size="sm" /> : null}
      {children}
    </button>
  );
}

export interface IconButtonProps
  extends Omit<ButtonProps, "asChild" | "children"> {
  readonly label: string;
  readonly icon: ReactNode;
}

/**
 * Icon-only button requiring a caller-supplied `label` for `aria-label`
 * and enforcing a 44x44px minimum hit target.
 */
export function IconButton({
  label,
  icon,
  variant = "secondary",
  size = "sm",
  loading = false,
  className,
  ...props
}: IconButtonProps): ReactElement {
  return (
    <Button
      variant={variant}
      size={size}
      loading={loading}
      aria-label={label}
      className={cn(INTERACTIVE_TARGET_CLASSES, "px-0", className)}
      {...props}
    >
      {loading ? null : icon}
    </Button>
  );
}
