import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertBanner,
  Button,
  FormField,
  type ButtonProps,
  type FormFieldContextValue,
} from "@saas/ui";
import { useCallback, type ReactElement, type ReactNode } from "react";
import {
  Controller,
  useForm,
  type Control,
  type ControllerFieldState,
  type ControllerRenderProps,
  type FieldPath,
  type FieldValues,
  type UseFormProps,
  type UseFormReturn,
} from "react-hook-form";
import type { z } from "zod";

import {
  applyServerErrorsToForm,
  isFormFieldPath,
  parseApiError,
} from "../lib/error-map";
import { useWebTranslator } from "../lib/i18n";

export interface FormRootErrorProps {
  readonly message?: string | null | undefined;
  readonly title?: ReactNode | undefined;
  readonly className?: string | undefined;
}

/**
 * Form-level `AlertBanner` (`tone="danger"`) for non-field errors and summaries.
 */
export function FormRootError({
  message,
  title,
  className,
}: FormRootErrorProps): ReactElement | null {
  if (message === undefined || message === null || message.length === 0) {
    return null;
  }

  return (
    <AlertBanner tone="danger" role="alert" title={title} className={className}>
      {message}
    </AlertBanner>
  );
}

export interface FormSubmitButtonProps extends Omit<ButtonProps, "type"> {
  readonly isSubmitting?: boolean | undefined;
}

/**
 * Submit button wired to form submission state (`disabled` and `loading` while submitting).
 */
export function FormSubmitButton({
  isSubmitting = false,
  loading = false,
  disabled = false,
  variant = "brand",
  ...props
}: FormSubmitButtonProps): ReactElement {
  const isBusy = isSubmitting || loading;
  return (
    <Button
      type="submit"
      variant={variant}
      loading={isBusy}
      disabled={disabled || isBusy}
      {...props}
    />
  );
}

export interface ControlledFormFieldProps<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
> {
  readonly control: Control<TFieldValues>;
  readonly name: TName;
  readonly label: ReactNode;
  readonly hint?: ReactNode | undefined;
  readonly required?: boolean | undefined;
  readonly id?: string | undefined;
  readonly className?: string | undefined;
  readonly render: (props: {
    readonly field: ControllerRenderProps<TFieldValues, TName>;
    readonly fieldState: ControllerFieldState;
    readonly fieldContext: FormFieldContextValue;
  }) => ReactElement;
}

/**
 * Bridges React Hook Form `Controller` with `@saas/ui` `FormField`,
 * connecting `aria-describedby`, `aria-invalid`, and field error announcements.
 */
export function ControlledFormField<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
>({
  control,
  name,
  label,
  hint,
  required = false,
  id,
  className,
  render,
}: ControlledFormFieldProps<TFieldValues, TName>): ReactElement {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FormField
          id={id}
          label={label}
          hint={hint}
          error={fieldState.error?.message}
          required={required}
          className={className}
        >
          {(fieldContext) => render({ field, fieldState, fieldContext })}
        </FormField>
      )}
    />
  );
}

export type AppFormSchema<TFieldValues extends FieldValues> = z.ZodType<
  TFieldValues,
  TFieldValues
>;

export interface UseAppFormOptions<
  TFieldValues extends FieldValues,
> extends Omit<UseFormProps<TFieldValues>, "resolver"> {
  readonly schema: AppFormSchema<TFieldValues>;
}

export interface UseAppFormReturn<
  TFieldValues extends FieldValues,
> extends UseFormReturn<TFieldValues> {
  readonly rootError: string | undefined;
  readonly applyServerError: (error: unknown) => string;
}

/**
 * React Hook Form + Zod helper that preserves user-typed inputs on validation
 * failure, focuses the first invalid field, and localizes API/oRPC errors.
 */
export function useAppForm<TFieldValues extends FieldValues>({
  schema,
  shouldFocusError = true,
  ...options
}: UseAppFormOptions<TFieldValues>): UseAppFormReturn<TFieldValues> {
  const translator = useWebTranslator();
  const form = useForm<TFieldValues>({
    ...options,
    shouldFocusError,
    resolver: zodResolver(schema),
  });

  const applyServerError = useCallback(
    (error: unknown): string => {
      const parsed = parseApiError(error, translator);
      const summary = applyServerErrorsToForm(
        parsed,
        form.setError,
        translator,
      );
      form.setError("root", { type: "server", message: summary });
      const firstField = parsed.fieldErrors[0];
      if (
        firstField !== undefined &&
        isFormFieldPath<TFieldValues>(firstField.path)
      ) {
        form.setFocus(firstField.path);
      }
      return summary;
    },
    [form, translator],
  );

  return {
    ...form,
    rootError: form.formState.errors.root?.message,
    applyServerError,
  };
}
