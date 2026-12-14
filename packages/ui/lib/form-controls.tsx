import * as LabelPrimitive from "@radix-ui/react-label";
import {
  createContext,
  useContext,
  useId,
  useState,
  type ComponentPropsWithoutRef,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";

import { Eye, EyeSlash, UiIcon } from "../icons";
import { cn } from "./cn";
import {
  CONTROL_FIELD_CLASSES,
  FOCUS_RING_CLASSES,
  INTERACTIVE_TARGET_CLASSES,
} from "./styles";

const TOGGLE_ICON_SIZE = 18;

export interface FormFieldContextValue {
  readonly id: string;
  readonly describedBy: string | undefined;
  readonly invalid: boolean;
}

const FormFieldContext = createContext<FormFieldContextValue | null>(null);

/**
 * Reads accessibility attributes provided by an ancestor `FormField`, if any.
 */
export function useFormFieldContext(): FormFieldContextValue | null {
  return useContext(FormFieldContext);
}

/**
 * Resolves `id`, `aria-describedby`, and `aria-invalid` by merging explicit
 * control props with an ancestor `FormField` context.
 */
export function resolveFormFieldAria(
  field: FormFieldContextValue | null,
  id: string | undefined,
  ariaDescribedBy: string | undefined,
  ariaInvalid: boolean | "true" | "false" | "grammar" | "spelling" | undefined,
): {
  readonly id: string | undefined;
  readonly "aria-describedby": string | undefined;
  readonly "aria-invalid":
    | boolean
    | "true"
    | "false"
    | "grammar"
    | "spelling"
    | undefined;
} {
  return {
    id: id ?? field?.id,
    "aria-describedby": ariaDescribedBy ?? field?.describedBy,
    "aria-invalid":
      ariaInvalid ?? (field?.invalid === true ? true : undefined),
  };
}

export type LabelProps = ComponentPropsWithoutRef<typeof LabelPrimitive.Root>;

/**
 * Accessible form label backed by Radix Label.
 */
export function Label({
  className,
  ...props
}: LabelProps): ReactElement {
  return (
    <LabelPrimitive.Root
      className={cn(
        "block text-control font-semibold text-ink peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly leadingIcon?: ReactNode | undefined;
}

/**
 * Single-line text input with >= 44px height, `control-border` contrast, and
 * automatic `FormField` ARIA wiring.
 */
export function Input({
  id,
  leadingIcon,
  className,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  ...props
}: InputProps): ReactElement {
  const field = useFormFieldContext();
  const fieldAria = resolveFormFieldAria(
    field,
    id,
    ariaDescribedBy,
    ariaInvalid,
  );

  const inputEl = (
    <input
      {...fieldAria}
      className={cn(
        CONTROL_FIELD_CLASSES,
        FOCUS_RING_CLASSES,
        "min-h-target py-2",
        leadingIcon !== undefined && "pl-10",
        className,
      )}
      {...props}
    />
  );

  if (leadingIcon === undefined) {
    return inputEl;
  }

  return (
    <div className="relative flex items-center">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3 inline-flex items-center text-muted"
      >
        {leadingIcon}
      </span>
      {inputEl}
    </div>
  );
}

export interface PasswordInputProps extends Omit<InputProps, "type"> {
  readonly showLabel?: string | undefined;
  readonly hideLabel?: string | undefined;
}

/**
 * Password field with optional show/hide toggle when caller provides both
 * `showLabel` and `hideLabel`.
 */
export function PasswordInput({
  showLabel,
  hideLabel,
  className,
  ...props
}: PasswordInputProps): ReactElement {
  const [visible, setVisible] = useState(false);
  const canToggle =
    showLabel !== undefined &&
    showLabel.length > 0 &&
    hideLabel !== undefined &&
    hideLabel.length > 0;

  const inputType = visible ? "text" : "password";

  if (!canToggle) {
    return <Input type={inputType} className={className} {...props} />;
  }

  return (
    <div className="relative flex items-center">
      <Input
        type={inputType}
        className={cn("pr-12", className)}
        {...props}
      />
      <button
        type="button"
        aria-label={visible ? hideLabel : showLabel}
        aria-pressed={visible}
        onClick={() => setVisible((prev) => !prev)}
        className={cn(
          "absolute right-0 inline-flex items-center justify-center rounded-sm text-muted hover:text-ink",
          INTERACTIVE_TARGET_CLASSES,
          FOCUS_RING_CLASSES,
        )}
      >
        <UiIcon icon={visible ? EyeSlash : Eye} size={TOGGLE_ICON_SIZE} />
      </button>
    </div>
  );
}

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

/**
 * Multi-line text input with vertical resize and automatic `FormField` wiring.
 */
export function Textarea({
  id,
  className,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  ...props
}: TextareaProps): ReactElement {
  const field = useFormFieldContext();
  const fieldAria = resolveFormFieldAria(
    field,
    id,
    ariaDescribedBy,
    ariaInvalid,
  );

  return (
    <textarea
      {...fieldAria}
      className={cn(
        CONTROL_FIELD_CLASSES,
        FOCUS_RING_CLASSES,
        "min-h-24 resize-y py-3",
        className,
      )}
      {...props}
    />
  );
}

export interface FormFieldProps {
  readonly id?: string | undefined;
  readonly label: ReactNode;
  readonly hint?: ReactNode | undefined;
  readonly error?: ReactNode | undefined;
  readonly required?: boolean | undefined;
  readonly className?: string | undefined;
  readonly children:
    | ReactNode
    | ((field: FormFieldContextValue) => ReactNode);
}

function buildDescribedBy(
  hasHint: boolean,
  hintId: string,
  hasError: boolean,
  errorId: string,
): string | undefined {
  const ids: string[] = [];
  if (hasHint) {
    ids.push(hintId);
  }
  if (hasError) {
    ids.push(errorId);
  }
  return ids.length > 0 ? ids.join(" ") : undefined;
}

/**
 * Field layout wrapper wiring `htmlFor`, `aria-describedby`, and `aria-invalid`
 * via React context and optional render prop.
 */
export function FormField({
  id,
  label,
  hint,
  error,
  required = false,
  className,
  children,
}: FormFieldProps): ReactElement {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const hasHint = hint !== undefined && hint !== null && hint !== "";
  const hasError = error !== undefined && error !== null && error !== "";
  const contextValue: FormFieldContextValue = {
    id: fieldId,
    describedBy: buildDescribedBy(hasHint, hintId, hasError, errorId),
    invalid: hasError,
  };

  return (
    <FormFieldContext.Provider value={contextValue}>
      <div className={cn("flex flex-col gap-1.5", className)}>
        <div className="flex items-center gap-1">
          <Label htmlFor={fieldId}>{label}</Label>
          {required ? (
            <span aria-hidden="true" className="text-danger">
              *
            </span>
          ) : null}
        </div>
        {typeof children === "function" ? children(contextValue) : children}
        {hasHint ? (
          <p id={hintId} className="text-help text-muted">
            {hint}
          </p>
        ) : null}
        {hasError ? (
          <p id={errorId} role="alert" className="text-control font-semibold text-warn-fg">
            {error}
          </p>
        ) : null}
      </div>
    </FormFieldContext.Provider>
  );
}
