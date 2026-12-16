import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import * as SelectPrimitive from "@radix-ui/react-select";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import {
  createContext,
  useContext,
  useId,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";

import { CaretDown, Check, UiIcon } from "../icons";
import { cn } from "./cn";
import {
  Label,
  resolveFormFieldAria,
  useFormFieldContext,
} from "./form-controls";
import {
  CONTROL_FIELD_CLASSES,
  FOCUS_RING_CLASSES,
  INTERACTIVE_TARGET_CLASSES,
  POPOVER_SURFACE_CLASSES,
} from "./styles";

const CHECK_ICON_SIZE = 16;
const CARET_ICON_SIZE = 16;

export interface CheckboxProps extends Omit<
  ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>,
  "children"
> {
  readonly label?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
}

/**
 * Accessible Radix Checkbox inside a >= 44px hit-target row.
 */
export function Checkbox({
  id,
  label,
  description,
  className,
  "aria-describedby": ariaDescribedBy,
  ...props
}: CheckboxProps): ReactElement {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const descriptionId = `${fieldId}-description`;
  const hasDescription =
    description !== undefined && description !== null && description !== "";
  const describedBy =
    ariaDescribedBy ?? (hasDescription ? descriptionId : undefined);

  const box = (
    <CheckboxPrimitive.Root
      id={fieldId}
      aria-describedby={describedBy}
      className={cn(
        "inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-xs border-2 border-off bg-card text-on-forest transition-colors duration-fast data-[state=checked]:border-forest data-[state=checked]:bg-forest disabled:cursor-not-allowed disabled:opacity-50",
        FOCUS_RING_CLASSES,
        label === undefined && INTERACTIVE_TARGET_CLASSES,
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center">
        <UiIcon icon={Check} size={CHECK_ICON_SIZE} weight="bold" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );

  if (label === undefined) {
    return box;
  }

  return (
    <div className="flex min-h-target items-start gap-3 py-2">
      <div className="flex h-6 items-center">{box}</div>
      <div className="flex flex-col gap-0.5">
        <Label
          htmlFor={fieldId}
          className="cursor-pointer font-normal text-body"
        >
          {label}
        </Label>
        {hasDescription ? (
          <p id={descriptionId} className="text-help text-muted">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export interface SwitchProps extends Omit<
  ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>,
  "children"
> {
  readonly label?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
}

/**
 * Accessible 44x26px Radix Switch with a >= 44px row target when labelled.
 */
export function Switch({
  id,
  label,
  description,
  className,
  "aria-describedby": ariaDescribedBy,
  ...props
}: SwitchProps): ReactElement {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const descriptionId = `${fieldId}-description`;
  const hasDescription =
    description !== undefined && description !== null && description !== "";
  const describedBy =
    ariaDescribedBy ?? (hasDescription ? descriptionId : undefined);

  const control = (
    <SwitchPrimitive.Root
      id={fieldId}
      aria-describedby={describedBy}
      className={cn(
        "inline-flex h-[26px] w-target shrink-0 cursor-pointer items-center rounded-pill bg-off p-0.5 transition-colors duration-fast data-[state=checked]:bg-forest disabled:cursor-not-allowed disabled:opacity-50",
        FOCUS_RING_CLASSES,
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block h-5 w-5 rounded-pill bg-card shadow-sm transition-transform duration-fast data-[state=checked]:translate-x-[18px]" />
    </SwitchPrimitive.Root>
  );

  if (label === undefined) {
    return control;
  }

  return (
    <div className="flex min-h-target items-center justify-between gap-4 py-1.5">
      <div className="flex flex-col gap-0.5">
        <Label htmlFor={fieldId} className="cursor-pointer">
          {label}
        </Label>
        {hasDescription ? (
          <p id={descriptionId} className="text-help text-muted">
            {description}
          </p>
        ) : null}
      </div>
      {control}
    </div>
  );
}

interface RadioGroupContextValue {
  readonly selectedValue: string | undefined;
  readonly selectValue: (value: string) => void;
  readonly disabled: boolean;
  readonly moveFocus: (currentValue: string, step: number) => void;
  readonly registerItem: (value: string, el: HTMLButtonElement | null) => void;
}

const RadioGroupContext = createContext<RadioGroupContextValue | null>(null);

export interface RadioGroupProps {
  readonly value?: string | undefined;
  readonly defaultValue?: string | undefined;
  readonly onValueChange?: ((value: string) => void) | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
  readonly "aria-label"?: string | undefined;
  readonly "aria-labelledby"?: string | undefined;
  readonly children: ReactNode;
}

function useRadioGroupState(
  value: string | undefined,
  defaultValue: string | undefined,
  onValueChange: ((value: string) => void) | undefined,
) {
  const [internalValue, setInternalValue] = useState<string | undefined>(
    defaultValue,
  );
  const itemsRef = useRef<Array<{ value: string; el: HTMLButtonElement }>>([]);
  const selectedValue = value !== undefined ? value : internalValue;

  const selectValue = (nextValue: string): void => {
    if (value === undefined) {
      setInternalValue(nextValue);
    }
    onValueChange?.(nextValue);
  };

  const registerItem = (
    itemValue: string,
    el: HTMLButtonElement | null,
  ): void => {
    const filtered = itemsRef.current.filter(
      (entry) => entry.value !== itemValue,
    );
    if (el !== null) {
      filtered.push({ value: itemValue, el });
    }
    itemsRef.current = filtered;
  };

  const moveFocus = (currentValue: string, step: number): void => {
    const enabled = itemsRef.current.filter((entry) => !entry.el.disabled);
    const currentIndex = enabled.findIndex(
      (entry) => entry.value === currentValue,
    );
    if (currentIndex === -1 || enabled.length === 0) {
      return;
    }
    const nextIndex = (currentIndex + step + enabled.length) % enabled.length;
    const next = enabled[nextIndex];
    if (next !== undefined) {
      next.el.focus();
      selectValue(next.value);
    }
  };

  return { selectedValue, selectValue, registerItem, moveFocus };
}

/**
 * Accessible `role="radiogroup"` container supporting click and arrow-key selection.
 */
export function RadioGroup({
  value,
  defaultValue,
  onValueChange,
  disabled = false,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  children,
}: RadioGroupProps): ReactElement {
  const { selectedValue, selectValue, registerItem, moveFocus } =
    useRadioGroupState(value, defaultValue, onValueChange);

  return (
    <RadioGroupContext.Provider
      value={{
        selectedValue,
        selectValue,
        disabled,
        moveFocus,
        registerItem,
      }}
    >
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn("flex flex-col gap-2", className)}
      >
        {children}
      </div>
    </RadioGroupContext.Provider>
  );
}

export interface RadioGroupItemProps {
  readonly value: string;
  readonly label: ReactNode;
  readonly description?: ReactNode | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
}

function RadioIndicator({
  checked,
}: {
  readonly checked: boolean;
}): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-pill border-2",
        checked ? "border-forest bg-forest" : "border-off bg-card",
      )}
    >
      {checked ? <span className="h-2 w-2 rounded-pill bg-on-forest" /> : null}
    </span>
  );
}

/**
 * Single `role="radio"` option inside `RadioGroup` with a >= 44px target.
 */
export function RadioGroupItem({
  value,
  label,
  description,
  disabled = false,
  className,
}: RadioGroupItemProps): ReactElement {
  const ctx = useContext(RadioGroupContext);
  if (ctx === null) {
    throw new Error("RadioGroupItem must be used inside RadioGroup.");
  }
  const checked = ctx.selectedValue === value;
  const isDisabled = ctx.disabled || disabled;
  const descriptionId = useId();
  const hasDescription =
    description !== undefined && description !== null && description !== "";

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      ctx.moveFocus(value, 1);
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      ctx.moveFocus(value, -1);
    }
  };

  return (
    <button
      ref={(el) => ctx.registerItem(value, el)}
      type="button"
      role="radio"
      aria-checked={checked}
      aria-describedby={hasDescription ? descriptionId : undefined}
      disabled={isDisabled}
      onClick={() => ctx.selectValue(value)}
      onKeyDown={handleKeyDown}
      className={cn(
        "flex min-h-target w-full cursor-pointer items-start gap-3 rounded-md border px-3.5 py-2.5 text-left transition-colors duration-fast disabled:cursor-not-allowed disabled:opacity-50",
        checked
          ? "border-2 border-forest bg-lime-tint"
          : "border-line bg-card hover:bg-bg",
        FOCUS_RING_CLASSES,
        className,
      )}
    >
      <RadioIndicator checked={checked} />
      <span className="flex flex-col gap-0.5">
        <span className="text-body font-semibold text-ink">{label}</span>
        {hasDescription ? (
          <span id={descriptionId} className="text-help text-muted">
            {description}
          </span>
        ) : null}
      </span>
    </button>
  );
}

export interface ChoicePillOption<Value extends string = string> {
  readonly value: Value;
  readonly label: ReactNode;
  readonly icon?: ReactNode | undefined;
  readonly disabled?: boolean | undefined;
}

export interface ChoicePillsProps<Value extends string = string> {
  readonly label: string;
  readonly value: Value;
  readonly onValueChange: (value: Value) => void;
  readonly options: readonly ChoicePillOption<Value>[];
  readonly variant?: "pill" | "segment" | undefined;
  readonly className?: string | undefined;
}

/**
 * Labelled `role="group"` pill/segment chooser marking active selection with
 * `aria-pressed`.
 */
export function ChoicePills<Value extends string = string>({
  label,
  value,
  onValueChange,
  options,
  variant = "pill",
  className,
}: ChoicePillsProps<Value>): ReactElement {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex flex-wrap items-center gap-2",
        variant === "segment" && "rounded-md bg-bg p-1",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const activeClasses =
          variant === "segment"
            ? "bg-card text-ink shadow-sm"
            : "bg-ink text-on-ink";
        const idleClasses =
          variant === "segment"
            ? "bg-transparent text-ink-2 hover:text-ink"
            : "border border-control-border bg-card text-ink hover:bg-bg";
        return (
          <button
            key={option.value}
            type="button"
            disabled={option.disabled}
            aria-pressed={selected}
            onClick={() => onValueChange(option.value)}
            className={cn(
              "inline-flex min-h-target cursor-pointer items-center gap-2 rounded-pill px-4 text-control font-semibold transition-colors duration-fast disabled:cursor-not-allowed disabled:opacity-50",
              selected ? activeClasses : idleClasses,
              FOCUS_RING_CLASSES,
            )}
          >
            {option.icon}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export const Select = SelectPrimitive.Root;
export const SelectGroup = SelectPrimitive.Group;
export const SelectValue = SelectPrimitive.Value;

export type SelectTriggerProps = ComponentPropsWithoutRef<
  typeof SelectPrimitive.Trigger
>;

/**
 * Accessible Radix Select trigger inheriting `FormField` `id`, `aria-describedby`,
 * and `aria-invalid`.
 */
export function SelectTrigger({
  id,
  className,
  children,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  ...props
}: SelectTriggerProps): ReactElement {
  const field = useFormFieldContext();
  const fieldAria = resolveFormFieldAria(
    field,
    id,
    ariaDescribedBy,
    ariaInvalid,
  );

  return (
    <SelectPrimitive.Trigger
      {...fieldAria}
      className={cn(
        CONTROL_FIELD_CLASSES,
        FOCUS_RING_CLASSES,
        "flex min-h-target cursor-pointer items-center justify-between gap-2 text-left",
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <UiIcon
          icon={CaretDown}
          size={CARET_ICON_SIZE}
          className="shrink-0 text-muted"
        />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

export type SelectContentProps = ComponentPropsWithoutRef<
  typeof SelectPrimitive.Content
>;

/**
 * Portaled Radix Select dropdown content styled with `card` and `line` tokens.
 */
export function SelectContent({
  className,
  children,
  position = "popper",
  ...props
}: SelectContentProps): ReactElement {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        position={position}
        className={cn(
          POPOVER_SURFACE_CLASSES,
          "z-modal max-h-72 min-w-[8rem] overflow-hidden",
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Viewport className="p-1">
          {children}
        </SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

export type SelectItemProps = ComponentPropsWithoutRef<
  typeof SelectPrimitive.Item
>;

/**
 * Accessible Radix Select option with >= 44px hit target and check indicator.
 */
export function SelectItem({
  className,
  children,
  ...props
}: SelectItemProps): ReactElement {
  return (
    <SelectPrimitive.Item
      className={cn(
        "relative flex min-h-target w-full cursor-pointer select-none items-center rounded-sm py-2 pr-8 pl-3 text-body text-ink outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-nav-active",
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <span className="absolute right-2.5 inline-flex items-center">
        <SelectPrimitive.ItemIndicator>
          <UiIcon icon={Check} size={CHECK_ICON_SIZE} weight="bold" />
        </SelectPrimitive.ItemIndicator>
      </span>
    </SelectPrimitive.Item>
  );
}

export type SelectLabelProps = ComponentPropsWithoutRef<
  typeof SelectPrimitive.Label
>;

/**
 * Group label inside `SelectContent`.
 */
export function SelectLabel({
  className,
  ...props
}: SelectLabelProps): ReactElement {
  return (
    <SelectPrimitive.Label
      className={cn(
        "px-3 py-1.5 text-overline font-bold uppercase tracking-wider text-muted-2",
        className,
      )}
      {...props}
    />
  );
}

export type SelectSeparatorProps = ComponentPropsWithoutRef<
  typeof SelectPrimitive.Separator
>;

/**
 * Divider inside `SelectContent`.
 */
export function SelectSeparator({
  className,
  ...props
}: SelectSeparatorProps): ReactElement {
  return (
    <SelectPrimitive.Separator
      className={cn("my-1 h-px bg-divider", className)}
      {...props}
    />
  );
}
