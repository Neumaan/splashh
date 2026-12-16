import { plans } from "@saas/config/plans";
import {
  AlertBanner,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  EmptyState,
  FormField,
  Input,
  Skeleton,
  type AlertBannerTone,
} from "@saas/ui";
import { useState, type ReactElement, type ReactNode } from "react";

import { parseApiError } from "../lib/error-map";
import { useWebTranslator, type WebTranslator } from "../lib/i18n";

const DEFAULT_SKELETON_ROWS = 3;

export interface StatusFlashProps {
  readonly message: string | null | undefined;
  readonly title?: ReactNode | undefined;
  readonly tone?: AlertBannerTone | undefined;
  readonly action?: ReactNode | undefined;
  readonly className?: string | undefined;
}

/**
 * Inline polite `role="status"` confirmation banner (`D212`).
 */
export function StatusFlash({
  message,
  title,
  tone = "good",
  action,
  className,
}: StatusFlashProps): ReactElement | null {
  if (message === undefined || message === null || message.length === 0) {
    return null;
  }

  return (
    <AlertBanner
      tone={tone}
      role="status"
      title={title}
      action={action}
      className={className}
    >
      {message}
    </AlertBanner>
  );
}

export type QueryViewStatus =
  | "loading"
  | "offline"
  | "forbidden"
  | "planLocked"
  | "error"
  | "empty"
  | "ready";

export interface QueryStateViewProps {
  readonly status?: QueryViewStatus | undefined;
  readonly isLoading?: boolean | undefined;
  readonly isEmpty?: boolean | undefined;
  readonly isOffline?: boolean | undefined;
  readonly error?: unknown;
  readonly onRetry?: (() => void) | undefined;
  readonly feature?: string | undefined;
  readonly billingHref?: string | undefined;
  readonly onUpgrade?: (() => void) | undefined;
  readonly loadingRows?: number | undefined;
  readonly loadingLabel?: string | undefined;
  readonly emptyTitle?: ReactNode | undefined;
  readonly emptyDescription?: ReactNode | undefined;
  readonly emptyAction?: ReactNode | undefined;
  readonly errorTitle?: ReactNode | undefined;
  readonly className?: string | undefined;
  readonly children?: ReactNode | undefined;
}

function resolveQueryViewStatus(props: QueryStateViewProps): QueryViewStatus {
  if (props.status !== undefined) {
    return props.status;
  }
  if (props.isOffline === true) {
    return "offline";
  }
  if (props.isLoading === true) {
    return "loading";
  }
  if (props.error !== undefined && props.error !== null) {
    const parsed = parseApiError(props.error);
    return parsed.code === "FORBIDDEN" ? "forbidden" : "error";
  }
  if (props.isEmpty === true) {
    return "empty";
  }
  return "ready";
}

function renderRetryAction(
  onRetry: (() => void) | undefined,
  translator: WebTranslator,
): ReactNode {
  if (onRetry === undefined) {
    return undefined;
  }
  return (
    <Button variant="secondary" size="sm" onClick={onRetry}>
      {translator.format("feedback.retry")}
    </Button>
  );
}

function renderPlanLockedState(
  props: QueryStateViewProps,
  translator: WebTranslator,
): ReactElement {
  const featureName = props.feature ?? "";
  const planName = plans.pro.name;
  const actionLabel = translator.format("feedback.planLockedAction");
  let action: ReactNode;

  if (props.billingHref !== undefined && props.billingHref.length > 0) {
    action = (
      <Button asChild variant="brand">
        <a href={props.billingHref}>{actionLabel}</a>
      </Button>
    );
  } else if (props.onUpgrade !== undefined) {
    action = (
      <Button variant="brand" onClick={props.onUpgrade}>
        {actionLabel}
      </Button>
    );
  }

  return (
    <EmptyState
      title={translator.format("feedback.planLockedTitle", {
        feature: featureName,
        planName,
      })}
      description={translator.format("feedback.planLockedDescription", {
        feature: featureName,
        planName,
      })}
      action={action}
      className={props.className}
    />
  );
}

function LoadingSkeletonRows({
  rows,
  label,
  className,
}: {
  readonly rows: number;
  readonly label: string;
  readonly className?: string | undefined;
}): ReactElement {
  return (
    <div
      role="status"
      aria-label={label}
      className={className ?? "flex flex-col gap-3"}
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-6 w-full" />
      ))}
    </div>
  );
}

function renderQueryErrorOrEmpty(
  resolved: "planLocked" | "error" | "empty",
  props: QueryStateViewProps,
  translator: ReturnType<typeof useWebTranslator>,
): ReactElement {
  if (resolved === "planLocked") {
    return renderPlanLockedState(props, translator);
  }
  if (resolved === "error") {
    return (
      <AlertBanner
        tone="danger"
        title={props.errorTitle}
        action={renderRetryAction(props.onRetry, translator)}
        className={props.className}
      >
        {parseApiError(props.error, translator).message}
      </AlertBanner>
    );
  }
  return (
    <EmptyState
      title={props.emptyTitle ?? translator.format("feedback.emptyTitle")}
      description={
        props.emptyDescription ?? translator.format("feedback.emptyDescription")
      }
      action={props.emptyAction}
      className={props.className}
    />
  );
}

function renderQueryNonReadyState(
  resolved: Exclude<ReturnType<typeof resolveQueryViewStatus>, "ready">,
  props: QueryStateViewProps,
  translator: ReturnType<typeof useWebTranslator>,
): ReactElement {
  if (resolved === "loading") {
    return (
      <LoadingSkeletonRows
        rows={props.loadingRows ?? DEFAULT_SKELETON_ROWS}
        label={props.loadingLabel ?? translator.format("feedback.loading")}
        className={props.className}
      />
    );
  }
  if (resolved === "offline") {
    return (
      <AlertBanner
        tone="warn"
        title={translator.format("feedback.offlineTitle")}
        action={renderRetryAction(props.onRetry, translator)}
        className={props.className}
      >
        {translator.format("feedback.offlineDescription")}
      </AlertBanner>
    );
  }
  if (resolved === "forbidden") {
    return (
      <AlertBanner
        tone="danger"
        title={translator.format("feedback.forbiddenTitle")}
        className={props.className}
      >
        {translator.format("feedback.forbiddenDescription")}
      </AlertBanner>
    );
  }
  return renderQueryErrorOrEmpty(resolved, props, translator);
}

/**
 * Shared query-state presentation for loading skeletons, offline warnings,
 * permission refusals, plan-locked upsells, errors with retry, and empty states.
 */
export function QueryStateView(props: QueryStateViewProps): ReactElement {
  const translator = useWebTranslator();
  const resolved = resolveQueryViewStatus(props);

  if (resolved === "ready") {
    return <>{props.children}</>;
  }
  return renderQueryNonReadyState(resolved, props, translator);
}

export interface DestructiveConfirmDialogProps {
  readonly open?: boolean | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  readonly trigger?: ReactNode | undefined;
  readonly title: ReactNode;
  readonly description: ReactNode;
  readonly confirmLabel?: string | undefined;
  readonly cancelLabel?: string | undefined;
  readonly pending?: boolean | undefined;
  readonly onConfirm: () => void | Promise<void>;
}

/**
 * Accessible Radix `AlertDialog` for destructive actions with explicit consequence copy.
 */
export function DestructiveConfirmDialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  confirmLabel,
  cancelLabel,
  pending = false,
  onConfirm,
}: DestructiveConfirmDialogProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <AlertDialog
      {...(open !== undefined ? { open } : {})}
      {...(onOpenChange !== undefined ? { onOpenChange } : {})}
    >
      {trigger !== undefined ? (
        <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      ) : null}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>
            {cancelLabel ?? translator.format("feedback.cancelAction")}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={() => void onConfirm()}
          >
            {confirmLabel ?? translator.format("feedback.confirmAction")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export interface TypedConfirmDialogProps {
  readonly open?: boolean | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  readonly trigger?: ReactNode | undefined;
  readonly title: ReactNode;
  readonly description: ReactNode;
  readonly requiredPhrase?: string | undefined;
  readonly inputLabel?: string | undefined;
  readonly inputHint?: string | undefined;
  readonly confirmLabel?: string | undefined;
  readonly cancelLabel?: string | undefined;
  readonly pending?: boolean | undefined;
  readonly onConfirm: () => void | Promise<void>;
}

function TypedConfirmPhraseInput({
  phrase,
  value,
  onChange,
  inputLabel,
  inputHint,
  translator,
}: {
  readonly phrase: string;
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly inputLabel: string | undefined;
  readonly inputHint: string | undefined;
  readonly translator: WebTranslator;
}): ReactElement {
  return (
    <div className="mt-4">
      <FormField
        label={
          inputLabel ??
          translator.format("feedback.typedConfirmLabel", { phrase })
        }
        hint={
          inputHint ??
          translator.format("feedback.typedConfirmHint", { phrase })
        }
      >
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
      </FormField>
    </div>
  );
}

function TypedConfirmFooter({
  cancelLabel,
  confirmLabel,
  pending,
  isMatch,
  onConfirm,
  translator,
}: {
  readonly cancelLabel: string | undefined;
  readonly confirmLabel: string | undefined;
  readonly pending: boolean;
  readonly isMatch: boolean;
  readonly onConfirm: () => void;
  readonly translator: ReturnType<typeof useWebTranslator>;
}): ReactElement {
  return (
    <AlertDialogFooter>
      <AlertDialogCancel disabled={pending}>
        {cancelLabel ?? translator.format("feedback.cancelAction")}
      </AlertDialogCancel>
      <AlertDialogAction disabled={!isMatch || pending} onClick={onConfirm}>
        {confirmLabel ?? translator.format("feedback.confirmAction")}
      </AlertDialogAction>
    </AlertDialogFooter>
  );
}

function useTypedConfirmState(
  requiredPhrase: string | undefined,
  onOpenChange: ((open: boolean) => void) | undefined,
  onConfirm: () => void | Promise<void>,
) {
  const translator = useWebTranslator();
  const [typedValue, setTypedValue] = useState("");
  const phrase =
    requiredPhrase ?? translator.format("feedback.typedConfirmPhrase");
  const isMatch = typedValue === phrase;

  function handleOpenChange(nextOpen: boolean): void {
    if (!nextOpen) {
      setTypedValue("");
    }
    onOpenChange?.(nextOpen);
  }

  function handleConfirm(): void {
    if (!isMatch) {
      return;
    }
    setTypedValue("");
    void onConfirm();
  }

  return {
    translator,
    typedValue,
    setTypedValue,
    phrase,
    isMatch,
    handleOpenChange,
    handleConfirm,
  };
}

/**
 * High-risk destructive confirmation requiring the user to type the exact
 * required phrase before enabling the destructive confirm button (`D212`).
 */
export function TypedConfirmDialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  requiredPhrase,
  inputLabel,
  inputHint,
  confirmLabel,
  cancelLabel,
  pending = false,
  onConfirm,
}: TypedConfirmDialogProps): ReactElement {
  const state = useTypedConfirmState(requiredPhrase, onOpenChange, onConfirm);

  return (
    <AlertDialog
      {...(open !== undefined ? { open } : {})}
      onOpenChange={state.handleOpenChange}
    >
      {trigger !== undefined ? (
        <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      ) : null}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <TypedConfirmPhraseInput
          phrase={state.phrase}
          value={state.typedValue}
          onChange={state.setTypedValue}
          inputLabel={inputLabel}
          inputHint={inputHint}
          translator={state.translator}
        />
        <TypedConfirmFooter
          cancelLabel={cancelLabel}
          confirmLabel={confirmLabel}
          pending={pending}
          isMatch={state.isMatch}
          translator={state.translator}
          onConfirm={state.handleConfirm}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}

export interface DirtyLeaveDialogProps {
  readonly open: boolean;
  readonly onKeepEditing: () => void;
  readonly onDiscardAndLeave: () => void;
  readonly title?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
  readonly keepEditingLabel?: string | undefined;
  readonly discardLabel?: string | undefined;
}

/**
 * Confirmation dialog rendered when `DirtyWorkProvider` intercepts navigation
 * while unsaved edits, pending saves, or failed saves exist (`D214`).
 */
export function DirtyLeaveDialog({
  open,
  onKeepEditing,
  onDiscardAndLeave,
  title,
  description,
  keepEditingLabel,
  discardLabel,
}: DirtyLeaveDialogProps): ReactElement {
  const translator = useWebTranslator();

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onKeepEditing();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {title ?? translator.format("feedback.dirtyTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {description ?? translator.format("feedback.dirtyDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onKeepEditing}>
            {keepEditingLabel ?? translator.format("feedback.keepEditing")}
          </AlertDialogCancel>
          <AlertDialogAction onClick={onDiscardAndLeave}>
            {discardLabel ?? translator.format("feedback.discardAndLeave")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
