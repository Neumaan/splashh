import * as TabsPrimitive from "@radix-ui/react-tabs";
import {
  createContext,
  useContext,
  useId,
  useState,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
} from "react";

import { CaretDown, UiIcon } from "../icons";
import { cn } from "./cn";
import { FOCUS_RING_CLASSES } from "./styles";

const ACCORDION_ICON_SIZE = 18;

export const Tabs = TabsPrimitive.Root;

export interface TabsListProps extends ComponentPropsWithoutRef<
  typeof TabsPrimitive.List
> {
  readonly help?: ReactNode | undefined;
}

/**
 * Horizontal underline tab bar (`design-system.md` §3.9) with optional help line.
 */
export function TabsList({
  help,
  className,
  children,
  ...props
}: TabsListProps): ReactElement {
  return (
    <div className="flex flex-col gap-2">
      <TabsPrimitive.List
        className={cn(
          "flex flex-wrap items-center gap-1 border-b border-line",
          className,
        )}
        {...props}
      >
        {children}
      </TabsPrimitive.List>
      {help !== undefined && help !== null && help !== "" ? (
        <p className="text-help text-muted">{help}</p>
      ) : null}
    </div>
  );
}

export type TabsTriggerProps = ComponentPropsWithoutRef<
  typeof TabsPrimitive.Trigger
>;

/**
 * Underline tab trigger with 3px `forest` active indicator and >= 44px height.
 */
export function TabsTrigger({
  className,
  ...props
}: TabsTriggerProps): ReactElement {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "-mb-px inline-flex min-h-target cursor-pointer items-center border-b-[3px] border-transparent px-4.5 text-body font-medium text-muted transition-colors duration-fast hover:text-ink data-[state=active]:border-forest data-[state=active]:font-bold data-[state=active]:text-ink disabled:pointer-events-none disabled:opacity-50",
        FOCUS_RING_CLASSES,
        className,
      )}
      {...props}
    />
  );
}

export type TabsContentProps = ComponentPropsWithoutRef<
  typeof TabsPrimitive.Content
>;

/**
 * Tab panel container preserving focus visibility.
 */
export function TabsContent({
  className,
  ...props
}: TabsContentProps): ReactElement {
  return (
    <TabsPrimitive.Content
      className={cn("pt-4", FOCUS_RING_CLASSES, className)}
      {...props}
    />
  );
}

interface AccordionContextValue {
  readonly openValues: readonly string[];
  readonly toggleValue: (value: string) => void;
}

interface AccordionItemContextValue {
  readonly value: string;
  readonly isOpen: boolean;
  readonly triggerId: string;
  readonly panelId: string;
  readonly toggle: () => void;
}

const AccordionContext = createContext<AccordionContextValue | null>(null);
const AccordionItemContext = createContext<AccordionItemContextValue | null>(
  null,
);

export interface AccordionProps {
  readonly type?: "single" | "multiple" | undefined;
  readonly collapsible?: boolean | undefined;
  readonly value?: string | readonly string[] | undefined;
  readonly defaultValue?: string | readonly string[] | undefined;
  readonly onValueChange?:
    ((value: string | readonly string[]) => void) | undefined;
  readonly className?: string | undefined;
  readonly children: ReactNode;
}

function normalizeAccordionValues(
  input: string | readonly string[] | undefined,
): readonly string[] {
  if (input === undefined) {
    return [];
  }
  return typeof input === "string" ? [input] : input;
}

function computeNextAccordionValues(
  current: readonly string[],
  target: string,
  type: "single" | "multiple",
  collapsible: boolean,
): readonly string[] {
  const isOpen = current.includes(target);
  if (type === "multiple") {
    return isOpen
      ? current.filter((item) => item !== target)
      : [...current, target];
  }
  if (isOpen) {
    return collapsible ? [] : current;
  }
  return [target];
}

/**
 * Accessible disclosure accordion supporting single and multiple open panels.
 */
export function Accordion({
  type = "single",
  collapsible = true,
  value,
  defaultValue,
  onValueChange,
  className,
  children,
}: AccordionProps): ReactElement {
  const [internalValues, setInternalValues] = useState<readonly string[]>(() =>
    normalizeAccordionValues(defaultValue),
  );
  const openValues =
    value !== undefined ? normalizeAccordionValues(value) : internalValues;

  const toggleValue = (itemValue: string): void => {
    const next = computeNextAccordionValues(
      openValues,
      itemValue,
      type,
      collapsible,
    );
    if (value === undefined) {
      setInternalValues(next);
    }
    if (onValueChange !== undefined) {
      onValueChange(type === "single" ? (next[0] ?? "") : next);
    }
  };

  return (
    <AccordionContext.Provider value={{ openValues, toggleValue }}>
      <div
        className={cn(
          "divide-y divide-divider border-y border-divider",
          className,
        )}
      >
        {children}
      </div>
    </AccordionContext.Provider>
  );
}

export interface AccordionItemProps {
  readonly value: string;
  readonly className?: string | undefined;
  readonly children: ReactNode;
}

/**
 * Single disclosure item inside `Accordion`.
 */
export function AccordionItem({
  value,
  className,
  children,
}: AccordionItemProps): ReactElement {
  const ctx = useContext(AccordionContext);
  if (ctx === null) {
    throw new Error("AccordionItem must be used inside Accordion.");
  }
  const baseId = useId();
  const isOpen = ctx.openValues.includes(value);

  return (
    <AccordionItemContext.Provider
      value={{
        value,
        isOpen,
        triggerId: `${baseId}-trigger`,
        panelId: `${baseId}-panel`,
        toggle: () => ctx.toggleValue(value),
      }}
    >
      <div className={cn("py-1", className)}>{children}</div>
    </AccordionItemContext.Provider>
  );
}

export interface AccordionTriggerProps {
  readonly className?: string | undefined;
  readonly children: ReactNode;
}

/**
 * Disclosure trigger button wiring `aria-expanded` and `aria-controls`.
 */
export function AccordionTrigger({
  className,
  children,
}: AccordionTriggerProps): ReactElement {
  const item = useContext(AccordionItemContext);
  if (item === null) {
    throw new Error("AccordionTrigger must be used inside AccordionItem.");
  }

  return (
    <h3>
      <button
        id={item.triggerId}
        type="button"
        aria-expanded={item.isOpen}
        aria-controls={item.panelId}
        onClick={item.toggle}
        className={cn(
          "flex min-h-target w-full cursor-pointer items-center justify-between gap-3 py-2 text-left text-body font-semibold text-ink hover:text-forest",
          FOCUS_RING_CLASSES,
          className,
        )}
      >
        <span>{children}</span>
        <UiIcon
          icon={CaretDown}
          size={ACCORDION_ICON_SIZE}
          className={cn(
            "shrink-0 text-muted transition-transform duration-fast",
            item.isOpen && "rotate-180",
          )}
        />
      </button>
    </h3>
  );
}

export interface AccordionContentProps {
  readonly className?: string | undefined;
  readonly children: ReactNode;
}

/**
 * Disclosure region panel associated with `AccordionTrigger`.
 */
export function AccordionContent({
  className,
  children,
}: AccordionContentProps): ReactElement {
  const item = useContext(AccordionItemContext);
  if (item === null) {
    throw new Error("AccordionContent must be used inside AccordionItem.");
  }

  return (
    <div
      id={item.panelId}
      role="region"
      aria-labelledby={item.triggerId}
      hidden={!item.isOpen}
      className={cn("pb-3 text-body text-muted", className)}
    >
      {children}
    </div>
  );
}
