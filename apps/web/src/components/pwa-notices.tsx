import { site } from "@saas/config/site";
import { Button } from "@saas/ui";
import { useId, type ReactElement } from "react";

import { useWebTranslator } from "../lib/i18n";
import { usePwa, type InstallGuidanceMode } from "../lib/pwa";
import type { UpdatePhase, UpdateViewState } from "../lib/pwa-update";

export interface UpdateNoticeViewProps {
  readonly state: UpdateViewState;
  readonly onUpdateNow: () => void;
  readonly onLater: () => void;
}

const NOTICE_PANEL_CLASSES =
  "pointer-events-auto flex w-full max-w-sm flex-col gap-2 rounded-lg border border-line bg-surface p-4 shadow-frame";

const UPDATE_TITLE_KEYS: Readonly<
  Record<
    UpdatePhase,
    | "pwa.updateTitle"
    | "pwa.updateWaitingTitle"
    | "pwa.updateApplying"
    | "pwa.updateFailedTitle"
  >
> = {
  idle: "pwa.updateTitle",
  available: "pwa.updateTitle",
  waiting: "pwa.updateWaitingTitle",
  applying: "pwa.updateApplying",
  failed: "pwa.updateFailedTitle",
};

const UPDATE_DESCRIPTION_KEYS: Readonly<
  Record<
    UpdatePhase,
    | "pwa.updateDescription"
    | "pwa.updateWaitingDescription"
    | "pwa.updateApplyingDescription"
    | "pwa.updateFailedDescription"
  >
> = {
  idle: "pwa.updateDescription",
  available: "pwa.updateDescription",
  waiting: "pwa.updateWaitingDescription",
  applying: "pwa.updateApplyingDescription",
  failed: "pwa.updateFailedDescription",
};

/**
 * Persistent update notice (`D214`, N5): the downloaded update never activates
 * until the user chooses Update now; Later dismisses the notice for this run.
 */
export function UpdateNoticeView({
  state,
  onUpdateNow,
  onLater,
}: UpdateNoticeViewProps): ReactElement | null {
  const translator = useWebTranslator();
  const titleId = useId();
  const descriptionId = useId();

  if (state.phase === "idle") {
    return null;
  }

  const showActions = state.phase !== "applying";
  const copy = {
    productName: site.name,
  };

  return (
    <section
      aria-live="polite"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className={NOTICE_PANEL_CLASSES}
    >
      <h2 id={titleId} className="text-card font-semibold text-ink">
        {translator.format(UPDATE_TITLE_KEYS[state.phase])}
      </h2>
      <p id={descriptionId} className="text-help text-muted">
        {translator.format(UPDATE_DESCRIPTION_KEYS[state.phase], copy)}
      </p>
      {showActions ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size="sm" onClick={onUpdateNow}>
            {translator.format("pwa.updateNow")}
          </Button>
          <Button variant="secondary" size="sm" onClick={onLater}>
            {translator.format("pwa.updateLater")}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

export interface InstallNoticeViewProps {
  readonly mode: InstallGuidanceMode;
  readonly onInstall: () => void;
  readonly onLater: () => void;
}

/**
 * Install guidance shown only while the browser offers installation or on iOS
 * Safari. Dismissing it leaves the website fully usable without installation.
 */
export function InstallNoticeView({
  mode,
  onInstall,
  onLater,
}: InstallNoticeViewProps): ReactElement | null {
  const translator = useWebTranslator();
  const titleId = useId();
  const descriptionId = useId();

  if (mode === "none") {
    return null;
  }

  const copy = {
    productName: site.name,
  };
  const isPrompt = mode === "prompt";

  return (
    <section
      aria-live="polite"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className={NOTICE_PANEL_CLASSES}
    >
      <h2 id={titleId} className="text-card font-semibold text-ink">
        {translator.format(
          isPrompt ? "pwa.installTitle" : "pwa.iosInstallTitle",
          copy,
        )}
      </h2>
      <p id={descriptionId} className="text-help text-muted">
        {translator.format(
          isPrompt ? "pwa.installDescription" : "pwa.iosInstallDescription",
          copy,
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {isPrompt ? (
          <Button variant="primary" size="sm" onClick={onInstall}>
            {translator.format("pwa.installAction")}
          </Button>
        ) : null}
        <Button variant="secondary" size="sm" onClick={onLater}>
          {translator.format("pwa.installLater")}
        </Button>
      </div>
    </section>
  );
}

/**
 * Renders app-level notices above every route. Each notice stays keyboard
 * reachable and never blocks the page behind it.
 */
export function PwaNotices(): ReactElement {
  const {
    updateState,
    requestUpdate,
    dismissUpdate,
    installMode,
    promptInstall,
    dismissInstall,
  } = usePwa();

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-4 z-toast flex flex-col items-end gap-3 sm:inset-x-auto sm:right-6 sm:bottom-6">
      <UpdateNoticeView
        state={updateState}
        onUpdateNow={requestUpdate}
        onLater={dismissUpdate}
      />
      <InstallNoticeView
        mode={installMode}
        onInstall={() => {
          void promptInstall();
        }}
        onLater={dismissInstall}
      />
    </div>
  );
}
