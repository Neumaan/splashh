import {
  readThemePreferenceFromDocument,
  setThemePreference,
  subscribeThemeSync,
  type ThemeMode,
} from "@saas/ui/theme";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

interface ThemeContextValue {
  readonly mode: ThemeMode;
  readonly setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Reads the shared preference cookie, keeps `data-theme` synchronized with
 * system changes and sibling-host updates, and persists only explicit changes
 * (D206, ADR 0013). The inline prepaint script in `index.html` applies the
 * cookie before first paint; this provider owns the interactive selector.
 */
export function ThemeProvider({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  const [mode, setModeState] = useState<ThemeMode>(() =>
    readThemePreferenceFromDocument(),
  );

  useEffect(() => {
    return subscribeThemeSync({
      onChange: (state) => {
        setModeState(state.preference);
      },
    });
  }, []);

  const setMode = useCallback((next: ThemeMode): void => {
    setThemePreference(next);
    setModeState(next);
  }, []);

  return (
    <ThemeContext.Provider value={{ mode, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (value === null) {
    throw new Error("useTheme must be used within a ThemeProvider.");
  }
  return value;
}
