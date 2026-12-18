import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

import { site } from "@saas/config/site";

import { useDirtyWork } from "./dirty-work";
import { PwaUpdateRuntime, type UpdateViewState } from "./pwa-update";

export type InstallGuidanceMode = "none" | "prompt" | "ios-guidance";

interface BeforeInstallPromptEvent extends Event {
  readonly prompt: () => Promise<void>;
  readonly userChoice: Promise<{
    readonly outcome: "accepted" | "dismissed";
    readonly platform: string;
  }>;
}

export interface PwaContextValue {
  readonly updateState: UpdateViewState;
  readonly requestUpdate: () => void;
  readonly dismissUpdate: () => void;
  readonly installMode: InstallGuidanceMode;
  readonly promptInstall: () => Promise<void>;
  readonly dismissInstall: () => void;
}

const IDLE_UPDATE_STATE: UpdateViewState = { phase: "idle", reason: null };
const PWA_UPDATE_PHASE_IDLE = "idle";
const INSTALL_OUTCOME_ACCEPTED = "accepted";
const IOS_USER_AGENT = /iPad|iPhone|iPod/u;

const PwaContext = createContext<PwaContextValue | null>(null);

interface NavigatorStandalone extends Navigator {
  readonly standalone?: boolean;
}

function isStandaloneDisplay(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const matchesDisplayMode =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const navigatorStandalone =
    (navigator as NavigatorStandalone).standalone === true;
  return matchesDisplayMode || navigatorStandalone;
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  return IOS_USER_AGENT.test(navigator.userAgent);
}

function initialInstallMode(): InstallGuidanceMode {
  if (isStandaloneDisplay()) {
    return "none";
  }
  return isIosDevice() ? "ios-guidance" : "none";
}

function useInstallGuidance(): Pick<
  PwaContextValue,
  "installMode" | "promptInstall" | "dismissInstall"
> {
  const [mode, setMode] = useState<InstallGuidanceMode>(initialInstallMode);
  const [dismissed, setDismissed] = useState(false);
  const promptEventRef = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onBeforeInstallPrompt = (event: Event): void => {
      event.preventDefault();
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- beforeinstallprompt is a non-standard browser event
      promptEventRef.current = event as BeforeInstallPromptEvent;
      if (!dismissed && !isStandaloneDisplay()) {
        setMode("prompt");
      }
    };
    const onInstalled = (): void => {
      promptEventRef.current = null;
      setMode("none");
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [dismissed]);

  const promptInstall = useCallback(async (): Promise<void> => {
    const event = promptEventRef.current;
    if (event === null) {
      return;
    }
    promptEventRef.current = null;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === INSTALL_OUTCOME_ACCEPTED) {
      setMode("none");
      return;
    }
    setMode("none");
  }, []);

  const dismissInstall = useCallback((): void => {
    promptEventRef.current = null;
    setDismissed(true);
    setMode("none");
  }, []);

  return { installMode: mode, promptInstall, dismissInstall };
}

function useUpdateCoordinator(): Pick<
  PwaContextValue,
  "updateState" | "requestUpdate" | "dismissUpdate"
> {
  const { snapshot, getSnapshot } = useDirtyWork();
  const runtimeRef = useRef<PwaUpdateRuntime | null>(null);
  const [updateState, setUpdateState] =
    useState<UpdateViewState>(IDLE_UPDATE_STATE);

  useEffect(() => {
    const runtime = new PwaUpdateRuntime({
      pwa: site.pwa,
      getUnresolvedWork: () => getSnapshot().hasUnresolvedWork,
      onStateChange: setUpdateState,
    });
    runtimeRef.current = runtime;
    runtime.start();
    return () => {
      runtimeRef.current = null;
      runtime.dispose();
      setUpdateState((current) =>
        current.phase === PWA_UPDATE_PHASE_IDLE ? current : IDLE_UPDATE_STATE,
      );
    };
  }, [getSnapshot]);

  useEffect(() => {
    runtimeRef.current?.setUnresolvedWork(snapshot.hasUnresolvedWork);
  }, [snapshot.hasUnresolvedWork]);

  const requestUpdate = useCallback((): void => {
    runtimeRef.current?.requestUpdate();
  }, []);

  const dismissUpdate = useCallback((): void => {
    runtimeRef.current?.dismissUpdate();
  }, []);

  return { updateState, requestUpdate, dismissUpdate };
}

/**
 * Owns the cross-tab service-worker update coordinator and install guidance.
 * The app keeps working when neither capability is available (`D214`, `D215`).
 */
export function PwaProvider({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  const update = useUpdateCoordinator();
  const install = useInstallGuidance();
  const value = useMemo<PwaContextValue>(
    () => ({ ...update, ...install }),
    [update, install],
  );
  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

export function usePwa(): PwaContextValue {
  const context = useContext(PwaContext);
  if (context === null) {
    throw new Error("usePwa must be used within a PwaProvider.");
  }
  return context;
}
