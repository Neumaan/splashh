import { defaults } from "@saas/config/defaults";
import { Toaster } from "@saas/ui";
import type { ReactElement } from "react";

import { useWebTranslator } from "../lib/i18n";

/**
 * Surface-configured Sonner `Toaster` enforcing `defaults.ui.toastDurationMs`
 * (8000ms) and localized close/region labels.
 */
export function AppToaster(): ReactElement {
  const translator = useWebTranslator();
  return (
    <Toaster
      duration={defaults.ui.toastDurationMs}
      closeLabel={translator.format("feedback.dismissToast")}
      ariaLabel={translator.format("feedback.notificationsLabel")}
    />
  );
}
