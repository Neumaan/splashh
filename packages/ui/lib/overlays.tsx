import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import type {
  ComponentPropsWithoutRef,
  HTMLAttributes,
  ReactElement,
} from "react";

import { Check, UiIcon, X } from "../icons";
import { buttonVariants } from "./button";
import { cn } from "./cn";
import {
  FOCUS_RING_CLASSES,
  INTERACTIVE_TARGET_CLASSES,
  OVERLAY_BACKDROP_CLASSES,
  POPOVER_SURFACE_CLASSES,
} from "./styles";

const CLOSE_ICON_SIZE = 18;
const MENU_CHECK_ICON_SIZE = 16;

function OverlayHeader({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>): ReactElement {
  return (
    <div
      className={cn("flex flex-col gap-1.5 text-left", className)}
      {...props}
    />
  );
}

function OverlayFooter({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>): ReactElement {
  return (
    <div
      className={cn(
        "mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export const DialogHeader = OverlayHeader;
export const DialogFooter = OverlayFooter;

export type DialogCloseOptions =
  | {
      readonly hideCloseButton: true;
      readonly closeLabel?: never | undefined;
    }
  | {
      readonly hideCloseButton?: false | undefined;
      readonly closeLabel: string;
    };

export type DialogContentProps = Omit<
  ComponentPropsWithoutRef<typeof DialogPrimitive.Content>,
  "children"
> &
  DialogCloseOptions & {
    readonly children: ComponentPropsWithoutRef<
      typeof DialogPrimitive.Content
    >["children"];
  };

function DialogCloseButton({
  closeLabel,
}: {
  readonly closeLabel: string;
}): ReactElement {
  return (
    <DialogPrimitive.Close
      aria-label={closeLabel}
      className={cn(
        "absolute top-3 right-3 inline-flex cursor-pointer items-center justify-center rounded-sm text-muted hover:bg-bg hover:text-ink",
        INTERACTIVE_TARGET_CLASSES,
        FOCUS_RING_CLASSES,
      )}
    >
      <UiIcon icon={X} size={CLOSE_ICON_SIZE} />
    </DialogPrimitive.Close>
  );
}

function DialogPortalPanel({
  panelClassName,
  children,
  ...props
}: DialogContentProps & {
  readonly panelClassName: string;
}): ReactElement {
  const { hideCloseButton, closeLabel, ...contentProps } = props;
  const closeControl =
    hideCloseButton !== true && closeLabel !== undefined ? (
      <DialogCloseButton closeLabel={closeLabel} />
    ) : null;

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={OVERLAY_BACKDROP_CLASSES} />
      <DialogPrimitive.Content
        className={cn(panelClassName, FOCUS_RING_CLASSES)}
        {...contentProps}
      >
        {children}
        {closeControl}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

/**
 * Accessible Radix Dialog modal content with backdrop, focus trap, Escape
 * handling, and optional `hideCloseButton` for blocking consent gates.
 */
export function DialogContent({
  className,
  ...props
}: DialogContentProps): ReactElement {
  return (
    <DialogPortalPanel
      panelClassName={cn(
        "fixed top-1/2 left-1/2 z-modal w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-card p-6 text-ink shadow-frame",
        className,
      )}
      {...props}
    />
  );
}

export type DialogTitleProps = ComponentPropsWithoutRef<
  typeof DialogPrimitive.Title
>;

/**
 * Accessible dialog heading.
 */
export function DialogTitle({
  className,
  ...props
}: DialogTitleProps): ReactElement {
  return (
    <DialogPrimitive.Title
      className={cn("font-heading text-h2 font-bold text-ink", className)}
      {...props}
    />
  );
}

export type DialogDescriptionProps = ComponentPropsWithoutRef<
  typeof DialogPrimitive.Description
>;

/**
 * Accessible dialog body description.
 */
export function DialogDescription({
  className,
  ...props
}: DialogDescriptionProps): ReactElement {
  return (
    <DialogPrimitive.Description
      className={cn("text-body text-muted", className)}
      {...props}
    />
  );
}

export const AlertDialog = AlertDialogPrimitive.Root;
export const AlertDialogTrigger = AlertDialogPrimitive.Trigger;
export const AlertDialogHeader = OverlayHeader;
export const AlertDialogFooter = OverlayFooter;

export type AlertDialogContentProps = ComponentPropsWithoutRef<
  typeof AlertDialogPrimitive.Content
>;

/**
 * Accessible Radix AlertDialog content for destructive/blocking confirmations.
 */
export function AlertDialogContent({
  className,
  ...props
}: AlertDialogContentProps): ReactElement {
  return (
    <AlertDialogPrimitive.Portal>
      <AlertDialogPrimitive.Overlay className={OVERLAY_BACKDROP_CLASSES} />
      <AlertDialogPrimitive.Content
        className={cn(
          "fixed top-1/2 left-1/2 z-modal w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-card p-6 text-ink shadow-frame",
          FOCUS_RING_CLASSES,
          className,
        )}
        {...props}
      />
    </AlertDialogPrimitive.Portal>
  );
}

export type AlertDialogTitleProps = ComponentPropsWithoutRef<
  typeof AlertDialogPrimitive.Title
>;

/**
 * Accessible AlertDialog heading.
 */
export function AlertDialogTitle({
  className,
  ...props
}: AlertDialogTitleProps): ReactElement {
  return (
    <AlertDialogPrimitive.Title
      className={cn("font-heading text-h2 font-bold text-ink", className)}
      {...props}
    />
  );
}

export type AlertDialogDescriptionProps = ComponentPropsWithoutRef<
  typeof AlertDialogPrimitive.Description
>;

/**
 * Accessible AlertDialog description.
 */
export function AlertDialogDescription({
  className,
  ...props
}: AlertDialogDescriptionProps): ReactElement {
  return (
    <AlertDialogPrimitive.Description
      className={cn("text-body text-muted", className)}
      {...props}
    />
  );
}

export type AlertDialogActionProps = ComponentPropsWithoutRef<
  typeof AlertDialogPrimitive.Action
>;

/**
 * Primary/destructive confirmation button inside `AlertDialogFooter`.
 */
export function AlertDialogAction({
  className,
  ...props
}: AlertDialogActionProps): ReactElement {
  return (
    <AlertDialogPrimitive.Action
      className={cn(buttonVariants({ variant: "destructive" }), className)}
      {...props}
    />
  );
}

export type AlertDialogCancelProps = ComponentPropsWithoutRef<
  typeof AlertDialogPrimitive.Cancel
>;

/**
 * Cancel button inside `AlertDialogFooter`.
 */
export function AlertDialogCancel({
  className,
  ...props
}: AlertDialogCancelProps): ReactElement {
  return (
    <AlertDialogPrimitive.Cancel
      className={cn(buttonVariants({ variant: "secondary" }), className)}
      {...props}
    />
  );
}

export type SheetSide = "left" | "right";

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;
export const SheetHeader = OverlayHeader;
export const SheetFooter = OverlayFooter;
export const SheetTitle = DialogTitle;
export const SheetDescription = DialogDescription;

export const Drawer = Sheet;
export const DrawerTrigger = SheetTrigger;
export const DrawerClose = SheetClose;
export const DrawerHeader = SheetHeader;
export const DrawerFooter = SheetFooter;
export const DrawerTitle = SheetTitle;
export const DrawerDescription = SheetDescription;

export type SheetContentProps = DialogContentProps & {
  readonly side?: SheetSide | undefined;
};

/**
 * Slide-over navigation drawer built on Radix Dialog (`SheetContent` / `DrawerContent`).
 */
export function SheetContent({
  side = "left",
  className,
  ...props
}: SheetContentProps): ReactElement {
  const sideClasses =
    side === "right"
      ? "inset-y-0 right-0 border-l"
      : "inset-y-0 left-0 border-r";

  return (
    <DialogPortalPanel
      panelClassName={cn(
        "fixed z-drawer flex h-full w-panel max-w-[85vw] flex-col border-line bg-bg p-4 text-ink shadow-frame transition-transform duration-drawer",
        sideClasses,
        className,
      )}
      {...props}
    />
  );
}

export const DrawerContent = SheetContent;

export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

export type DropdownMenuContentProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitive.Content
>;

/**
 * Portaled Radix DropdownMenu surface.
 */
export function DropdownMenuContent({
  className,
  sideOffset = 6,
  ...props
}: DropdownMenuContentProps): ReactElement {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        sideOffset={sideOffset}
        className={cn(
          POPOVER_SURFACE_CLASSES,
          "z-modal min-w-[12rem] p-1",
          className,
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

export type DropdownMenuItemProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitive.Item
>;

/**
 * Accessible menu item with >= 44px hit height.
 */
export function DropdownMenuItem({
  className,
  ...props
}: DropdownMenuItemProps): ReactElement {
  return (
    <DropdownMenuPrimitive.Item
      className={cn(
        "flex min-h-target cursor-pointer select-none items-center gap-2 rounded-sm px-3 py-2 text-body text-ink outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-nav-active",
        className,
      )}
      {...props}
    />
  );
}

export type DropdownMenuCheckboxItemProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitive.CheckboxItem
>;

/**
 * Checkable menu item inside `DropdownMenuContent`.
 */
export function DropdownMenuCheckboxItem({
  className,
  children,
  ...props
}: DropdownMenuCheckboxItemProps): ReactElement {
  return (
    <DropdownMenuPrimitive.CheckboxItem
      className={cn(
        "relative flex min-h-target cursor-pointer select-none items-center rounded-sm py-2 pr-3 pl-9 text-body text-ink outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-nav-active",
        className,
      )}
      {...props}
    >
      <span className="absolute left-3 inline-flex items-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <UiIcon icon={Check} size={MENU_CHECK_ICON_SIZE} weight="bold" />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.CheckboxItem>
  );
}

export type DropdownMenuLabelProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitive.Label
>;

/**
 * Section label inside `DropdownMenuContent`.
 */
export function DropdownMenuLabel({
  className,
  ...props
}: DropdownMenuLabelProps): ReactElement {
  return (
    <DropdownMenuPrimitive.Label
      className={cn(
        "px-3 py-1.5 text-overline font-bold uppercase tracking-wider text-muted-2",
        className,
      )}
      {...props}
    />
  );
}

export type DropdownMenuSeparatorProps = ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitive.Separator
>;

/**
 * Divider inside `DropdownMenuContent`.
 */
export function DropdownMenuSeparator({
  className,
  ...props
}: DropdownMenuSeparatorProps): ReactElement {
  return (
    <DropdownMenuPrimitive.Separator
      className={cn("my-1 h-px bg-divider", className)}
      {...props}
    />
  );
}

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export type TooltipContentProps = ComponentPropsWithoutRef<
  typeof TooltipPrimitive.Content
>;

/**
 * Accessible Radix Tooltip popover content.
 */
export function TooltipContent({
  className,
  sideOffset = 6,
  ...props
}: TooltipContentProps): ReactElement {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={sideOffset}
        className={cn(
          "z-modal rounded-sm bg-ink-surface px-3 py-1.5 text-help text-ink-text shadow-sm",
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
}
