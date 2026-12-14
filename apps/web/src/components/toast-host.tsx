import { lazy, Suspense, useEffect, useState, type ReactElement } from "react";

const LazyAppToaster = lazy(async () => {
  const { AppToaster } = await import("./app-toaster");
  return { default: AppToaster };
});

/**
 * Loads the global toast host on first user interaction, not with the initial
 * route. Sonner queues toasts raised before mount, and `pointerdown`/`keydown`
 * run before any click handler that could raise one, so nothing is lost. This
 * keeps the cold dashboard route inside D223's 250 KiB JS ceiling.
 */
export function ToastHost(): ReactElement | null {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (active) {
      return undefined;
    }
    const activate = (): void => {
      setActive(true);
    };
    window.addEventListener("pointerdown", activate, {
      once: true,
      capture: true,
    });
    window.addEventListener("keydown", activate, {
      once: true,
      capture: true,
    });
    return () => {
      window.removeEventListener("pointerdown", activate, true);
      window.removeEventListener("keydown", activate, true);
    };
  }, [active]);

  if (!active) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <LazyAppToaster />
    </Suspense>
  );
}
