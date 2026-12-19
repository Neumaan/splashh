import type { BlockDraft, BlockPlacement } from "@saas/api-contract";
import { Button, FormField, IconButton, Input } from "@saas/ui";
import { Plus, Trash, UiIcon } from "@saas/ui/icons";
import type { ReactElement, ReactNode } from "react";

import type { WebTranslator } from "../lib/i18n";
import type { ContentBlockDraft } from "./content-blocks";
import type { PendingInputEntry } from "./working-copy";

/**
 * Shared field plumbing for the T06.06 content-block forms (D232-D235, D238):
 * pending-input lookup, catalog-backed validation, commit ordering (persist the
 * valid replacement before clearing its pending entry) and two accessible
 * input wrappers used by every block type.
 */

export const COMPACT_ICON_SIZE = 14;
export const ACTION_ICON_SIZE = 16;
export const FOCAL_STEP = 0.05;

export interface ContentFieldHandlers {
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly onUpdateData: (
    blockId: string,
    target: string,
    nextData: BlockDraft["data"],
  ) => void;
  readonly onStagePending: (entry: PendingInputEntry) => void;
  readonly onClearPending: (blockId: string, field?: string) => void;
}

export interface BlockFieldsProps<
  Block extends ContentBlockDraft,
> extends ContentFieldHandlers {
  readonly block: Block;
}

export interface PlacementHandlers {
  readonly onUpdatePlacement?:
    ((blockId: string, patch: Partial<BlockPlacement>) => void) | undefined;
}

export function pendingValue(
  pending: readonly PendingInputEntry[],
  blockId: string,
  field: string,
): string | undefined {
  return pending.find(
    (entry) => entry.blockId === blockId && entry.field === field,
  )?.value;
}

export function hasPending(
  pending: readonly PendingInputEntry[],
  blockId: string,
  field: string,
): boolean {
  return pending.some(
    (entry) => entry.blockId === blockId && entry.field === field,
  );
}

export function validateRequired(
  raw: string,
  translator: WebTranslator,
): string | null {
  return raw.trim().length === 0
    ? translator.format("editor.content.common.fieldRequired")
    : null;
}

export function validateMaxLength(
  raw: string,
  max: number,
  translator: WebTranslator,
): string | null {
  return raw.length > max
    ? translator.format("editor.content.common.fieldTooLong", { max })
    : null;
}

export function firstError(
  ...errors: readonly (string | null)[]
): string | null {
  for (const error of errors) {
    if (error !== null) {
      return error;
    }
  }
  return null;
}

export function withoutKey<T extends object, K extends keyof T>(
  source: T,
  key: K,
): Omit<T, K> {
  const copy = { ...source };
  delete copy[key];
  return copy;
}

/**
 * D232: invalid input is staged as pending; valid input persists its
 * replacement in the document first and only then clears the pending entry.
 */
export function commitField(
  handlers: ContentFieldHandlers,
  blockId: string,
  field: string,
  raw: string,
  error: string | null,
  nextData: BlockDraft["data"],
  target: string = field,
): void {
  if (error !== null) {
    handlers.onStagePending({ blockId, field, value: raw });
    return;
  }
  handlers.onUpdateData(blockId, `${blockId}:${target}`, nextData);
  handlers.onClearPending(blockId, field);
}

export interface ContentInputProps {
  readonly label: string;
  readonly value: string;
  readonly error?: string | null | undefined;
  readonly hint?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly required?: boolean | undefined;
  readonly readOnly: boolean;
  readonly maxLength?: number | undefined;
  readonly type?: "text" | "number" | undefined;
  readonly inputMode?: "text" | "decimal" | undefined;
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly step?: number | undefined;
  readonly invalid?: boolean | undefined;
  readonly onChange: (raw: string) => void;
}

/** Labelled `@saas/ui` input that reports raw typed text and catalog errors. */
export function ContentInput({
  label,
  value,
  error,
  hint,
  placeholder,
  required,
  readOnly,
  maxLength,
  type,
  inputMode,
  min,
  max,
  step,
  invalid,
  onChange,
}: ContentInputProps): ReactElement {
  return (
    <FormField
      label={label}
      error={error ?? undefined}
      hint={hint}
      required={required}
    >
      <Input
        value={value}
        disabled={readOnly}
        maxLength={maxLength}
        type={type}
        inputMode={inputMode}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        aria-invalid={invalid === true ? true : undefined}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </FormField>
  );
}

export interface ContentSelectOption {
  readonly value: string;
  readonly label: string;
}

export interface ContentSelectProps {
  readonly label: string;
  readonly value: string;
  readonly options: readonly ContentSelectOption[];
  readonly onChange: (value: string) => void;
  readonly readOnly: boolean;
  readonly required?: boolean | undefined;
  readonly error?: string | null | undefined;
  readonly hint?: string | undefined;
  readonly placeholder?: string | undefined;
}

const SELECT_CLASSES =
  "min-h-target w-full rounded-md border border-line bg-card px-3 text-body";

/** Accessible native select wired to `FormField` ARIA. */
export function ContentSelect({
  label,
  value,
  options,
  onChange,
  readOnly,
  required,
  error,
  hint,
  placeholder,
}: ContentSelectProps): ReactElement {
  return (
    <FormField
      label={label}
      error={error ?? undefined}
      hint={hint}
      required={required}
    >
      {(field) => (
        <select
          id={field.id}
          value={value}
          disabled={readOnly}
          aria-describedby={field.describedBy}
          aria-invalid={field.invalid ? true : undefined}
          className={SELECT_CLASSES}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        >
          {placeholder === undefined ? null : (
            <option value="">{placeholder}</option>
          )}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FormField>
  );
}

/** The plus glyph used by add controls across the content forms. */
export function PlusIcon(): ReactElement {
  return <UiIcon icon={Plus} size={COMPACT_ICON_SIZE} />;
}

/** A small secondary add action with the shared plus glyph. */
export function AddActionButton({
  label,
  onClick,
  disabled = false,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly disabled?: boolean | undefined;
}): ReactElement {
  return (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      disabled={disabled}
      onClick={onClick}
    >
      <PlusIcon />
      <span>{label}</span>
    </Button>
  );
}

/** A labelled destructive icon action shared by list, run and social rows. */
export function RemoveIconButton({
  label,
  onClick,
  disabled = false,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly disabled?: boolean | undefined;
}): ReactElement {
  return (
    <IconButton
      label={label}
      icon={<UiIcon icon={Trash} size={ACTION_ICON_SIZE} />}
      variant="ghost"
      disabled={disabled}
      onClick={onClick}
    />
  );
}

/** A labelled native select row with an optional action suffix. */
export function SectionLabel({
  children,
  action,
}: {
  readonly children: ReactNode;
  readonly action?: ReactNode | undefined;
}): ReactElement {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-control font-semibold text-ink">{children}</p>
      {action}
    </div>
  );
}
