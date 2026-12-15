// @vitest-environment jsdom
/// <reference types="node" />
import { runInNewContext } from "node:vm";

import { describe, expect, it, vi } from "vitest";

import { site } from "@saas/config/site";

import {
  applyThemePreference,
  buildThemeCookieHeader,
  getThemePrepaintScript,
  parseThemePreference,
  readThemePreferenceFromDocument,
  resolveColorMode,
  setThemePreference,
  subscribeThemeSync,
} from "@saas/ui/theme";
import type { ThemeMode } from "@saas/ui/theme";

/**
 * Behaviors under test (from D206, ADR 0013, Spec 5 §5 T05.01):
 * 1. parseThemePreference accepts valid modes ("system", "light", "dark") from
 *    raw values or cookie headers and safely falls back to site.theme.defaultMode
 *    on missing, empty, invalid, or malformed values.
 * 2. resolveColorMode maps "light" -> "light", "dark" -> "dark", and
 *    "system" -> systemPrefersDark ? "dark" : "light".
 * 3. buildThemeCookieHeader uses site.theme config (cookieName, 365-day
 *    Max-Age=31536000, Path=/, SameSite=Lax, no HttpOnly), scopes Domain to
 *    site.theme.cookieDomain for apex/subdomains of splashh.me, keeps localhost
 *    and unrelated hosts host-only, and sets Secure appropriately.
 * 4. getThemePrepaintScript executes synchronously before first paint to set
 *    data-theme, data-theme-mode, and colorScheme without flash and without
 *    closing script tags.
 * 5. setThemePreference persists the cookie only on explicit changes, while
 *    applyThemePreference and subscribeThemeSync update DOM on matchMedia
 *    changes (when in System mode), visibilitychange, focus, and popstate
 *    without renewing the cookie.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Database/auth/network failure paths do not apply because theme preference
 *   is pure client/header cookie logic with no backend or network calls.
 */

interface MockMediaController {
  readonly matchMedia: (query: string) => MediaQueryList;
  setDark: (isDark: boolean) => void;
  listenerCount: () => number;
}

function createMockMatchMedia(initialDark: boolean): MockMediaController {
  let matches = initialDark;
  const listeners = new Set<EventListener>();

  // Minimal MediaQueryList test double because jsdom lacks window.matchMedia.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- overloaded MediaQueryList event listener methods require a double in jsdom
  const mql = {
    get matches(): boolean {
      return matches;
    },
    media: "(prefers-color-scheme: dark)",
    onchange: null,
    addEventListener: (
      _type: string,
      listener: EventListenerOrEventListenerObject,
    ): void => {
      if (typeof listener === "function") {
        listeners.add(listener);
      }
    },
    removeEventListener: (
      _type: string,
      listener: EventListenerOrEventListenerObject,
    ): void => {
      if (typeof listener === "function") {
        listeners.delete(listener);
      }
    },
    addListener: (): void => undefined,
    removeListener: (): void => undefined,
    dispatchEvent: (): boolean => true,
  } as unknown as MediaQueryList;

  return {
    matchMedia: () => mql,
    setDark: (nextDark: boolean): void => {
      matches = nextDark;
      const event = new Event("change");
      for (const listener of listeners) {
        listener(event);
      }
    },
    listenerCount: () => listeners.size,
  };
}

function resetDocumentTheme(): void {
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-theme-mode");
  document.documentElement.style.colorScheme = "";
  document.cookie = `${site.theme.cookieName}=; Path=/; Max-Age=0`;
}

describe("parseThemePreference", () => {
  it.each([
    { input: "system", expected: "system" },
    { input: "light", expected: "light" },
    { input: "dark", expected: "dark" },
    { input: "  dark  ", expected: "dark" },
    {
      input: `session=abc; ${site.theme.cookieName}=light; other=1`,
      expected: "light",
    },
    {
      input: `${site.theme.cookieName}=dark`,
      expected: "dark",
    },
    {
      input: `${site.theme.cookieName}=%64%61%72%6b`,
      expected: "dark",
    },
    {
      input: `malformed_segment; ${site.theme.cookieName}=dark`,
      expected: "dark",
    },
    {
      input: `prefix_${site.theme.cookieName}=dark; other=1`,
      expected: site.theme.defaultMode,
    },
  ])(
    "parses valid preference from '$input' -> $expected",
    ({ input, expected }) => {
      expect(parseThemePreference(input)).toBe(expected);
    },
  );

  it.each([
    undefined,
    null,
    "",
    "   ",
    "midnight",
    "DARK",
    "other_cookie=dark",
    `${site.theme.cookieName}=`,
    `${site.theme.cookieName}=invalid`,
    `${site.theme.cookieName}=%E0%A4%A`,
    `${site.theme.cookieName}=dark evil`,
  ])("falls back to configured defaultMode for invalid input %j", (input) => {
    expect(parseThemePreference(input)).toBe(site.theme.defaultMode);
  });
});

describe("resolveColorMode", () => {
  it.each([
    { preference: "light" as const, systemDark: false, expected: "light" },
    { preference: "light" as const, systemDark: true, expected: "light" },
    { preference: "dark" as const, systemDark: false, expected: "dark" },
    { preference: "dark" as const, systemDark: true, expected: "dark" },
    { preference: "system" as const, systemDark: false, expected: "light" },
    { preference: "system" as const, systemDark: true, expected: "dark" },
  ])(
    "resolves ($preference, systemDark=$systemDark) -> $expected",
    ({ preference, systemDark, expected }) => {
      expect(resolveColorMode(preference, systemDark)).toBe(expected);
    },
  );
});

describe("buildThemeCookieHeader", () => {
  // 365 days * 86400 seconds/day = 31536000 seconds (from site.theme.cookieMaxAgeDays)
  const expectedMaxAge = site.theme.cookieMaxAgeDays * 86_400;

  it("scopes Domain to configured parent domain on apex and subdomains without HttpOnly", () => {
    const appHeader = buildThemeCookieHeader("dark", {
      hostname: "app.splashh.me",
    });
    expect(appHeader).toContain(`${site.theme.cookieName}=dark`);
    expect(appHeader).toContain("Path=/");
    expect(appHeader).toContain(`Max-Age=${String(expectedMaxAge)}`);
    expect(appHeader).toContain("SameSite=Lax");
    expect(appHeader).toContain(`Domain=${site.theme.cookieDomain}`);
    expect(appHeader).toContain("Secure");
    expect(appHeader).not.toMatch(/HttpOnly/iu);

    const apexHeader = buildThemeCookieHeader("light", {
      hostname: "SPLASHH.ME:443",
    });
    expect(apexHeader).toContain(`Domain=${site.theme.cookieDomain}`);
    expect(apexHeader).toContain(`${site.theme.cookieName}=light`);
  });

  it("keeps localhost, loopback, and non-matching hosts host-only", () => {
    const localHeader = buildThemeCookieHeader("dark", {
      hostname: "localhost:5173",
    });
    expect(localHeader).toContain(`${site.theme.cookieName}=dark`);
    expect(localHeader).not.toContain("Domain=");
    expect(localHeader).not.toContain("Secure");

    const ipv4Header = buildThemeCookieHeader("light", {
      hostname: "127.0.0.1",
      secure: false,
    });
    expect(ipv4Header).not.toContain("Domain=");
    expect(ipv4Header).not.toContain("Secure");

    const ipv6Header = buildThemeCookieHeader("system", {
      hostname: "[::1]:4321",
    });
    expect(ipv6Header).not.toContain("Domain=");
    expect(ipv6Header).not.toContain("Secure");

    const lookalikeHeader = buildThemeCookieHeader("dark", {
      hostname: "evilsplashh.me",
      secure: true,
    });
    expect(lookalikeHeader).not.toContain("Domain=");
    expect(lookalikeHeader).toContain("Secure");
  });

  it("falls back to defaultMode when given an invalid runtime mode", () => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- deliberate invalid runtime mode to verify defensive validation
    const invalidMode = "sepia" as unknown as ThemeMode;
    const header = buildThemeCookieHeader(invalidMode, {
      hostname: "localhost",
    });
    expect(header).toContain(
      `${site.theme.cookieName}=${site.theme.defaultMode}`,
    );
  });
});

describe("getThemePrepaintScript", () => {
  it("runs synchronously before first paint for missing, explicit, and invalid cookies", () => {
    resetDocumentTheme();
    const script = getThemePrepaintScript();
    expect(script).toContain(site.theme.cookieName);
    expect(script).not.toContain("</script>");

    const media = createMockMatchMedia(true);
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: media.matchMedia,
    });

    const runScript = (): void => {
      runInNewContext(script, { document, window });
    };

    // Absent cookie + system dark -> dark
    runScript();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme-mode")).toBe(
      "system",
    );
    expect(document.documentElement.style.colorScheme).toBe("dark");

    // Explicit light overrides system dark
    document.cookie = `${site.theme.cookieName}=light; Path=/`;
    runScript();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.getAttribute("data-theme-mode")).toBe(
      "light",
    );

    // Invalid cookie falls back safely to system (which is currently light)
    media.setDark(false);
    document.cookie = `${site.theme.cookieName}=invalid_mode; Path=/`;
    runScript();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.getAttribute("data-theme-mode")).toBe(
      "system",
    );
  });
});

describe("browser theme state and synchronization", () => {
  it("persists cookie only on explicit setThemePreference and reads it back", () => {
    resetDocumentTheme();
    const media = createMockMatchMedia(false);

    const appliedOnly = applyThemePreference("dark", {
      document,
      matchMedia: media.matchMedia,
    });
    expect(appliedOnly).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.cookie).toBe("");

    const persisted = setThemePreference("light", {
      document,
      location: { hostname: "localhost", protocol: "http:" },
      matchMedia: media.matchMedia,
    });
    expect(persisted).toBe("light");
    expect(readThemePreferenceFromDocument(document)).toBe("light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("follows system matchMedia changes in system mode and ignores them when explicit", () => {
    resetDocumentTheme();
    const media = createMockMatchMedia(false);
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: media.matchMedia,
    });

    const onChange = vi.fn();
    const unsubscribe = subscribeThemeSync({ window, document, onChange });

    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(media.listenerCount()).toBe(1);

    // System flips to dark while preference is system
    media.setDark(true);
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(onChange).toHaveBeenLastCalledWith({
      preference: "system",
      resolved: "dark",
    });

    // User pins light explicitly -> system dark changes must not override
    setThemePreference("light", {
      document,
      location: { hostname: "localhost", protocol: "http:" },
      matchMedia: media.matchMedia,
    });
    media.setDark(false);
    media.setDark(true);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    unsubscribe();
    expect(media.listenerCount()).toBe(0);
  });

  it("resyncs on visibilitychange, focus, and popstate without rewriting the cookie", () => {
    resetDocumentTheme();
    const media = createMockMatchMedia(false);
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: media.matchMedia,
    });

    const onChange = vi.fn();
    const unsubscribe = subscribeThemeSync({ window, document, onChange });

    // Hidden visibilitychange should not resync or emit onChange
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.cookie = `${site.theme.cookieName}=dark; Path=/`;
    const callsBeforeHidden = onChange.mock.calls.length;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(onChange.mock.calls.length).toBe(callsBeforeHidden);

    // Simulate sibling host updating the shared cookie when tab becomes visible
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(onChange).toHaveBeenLastCalledWith({
      preference: "dark",
      resolved: "dark",
    });

    // Simulate sibling host switching back to light and returning focus
    document.cookie = `${site.theme.cookieName}=light; Path=/`;
    window.dispatchEvent(new Event("focus"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    // Simulate back/forward navigation picking up updated cookie
    document.cookie = `${site.theme.cookieName}=dark; Path=/`;
    window.dispatchEvent(new Event("popstate"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    // Simulate bfcache restoration picking up updated cookie
    document.cookie = `${site.theme.cookieName}=light; Path=/`;
    window.dispatchEvent(new Event("pageshow"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    unsubscribe();
  });

  it("resyncs when CookieStore reports a change to the theme cookie", () => {
    resetDocumentTheme();
    const media = createMockMatchMedia(false);
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: media.matchMedia,
    });

    const cookieStore = new EventTarget();
    Object.defineProperty(window, "cookieStore", {
      configurable: true,
      value: cookieStore,
    });

    const onChange = vi.fn();
    const unsubscribe = subscribeThemeSync({ window, document, onChange });
    const initialCalls = onChange.mock.calls.length;

    // Unrelated cookie changes must not trigger extra theme resyncs.
    document.cookie = `${site.theme.cookieName}=dark; Path=/`;
    const unrelated = new Event("change");
    Object.defineProperty(unrelated, "changed", {
      value: [{ name: "other_cookie" }],
    });
    Object.defineProperty(unrelated, "deleted", { value: [] });
    cookieStore.dispatchEvent(unrelated);
    expect(onChange).toHaveBeenCalledTimes(initialCalls);

    const themeChange = new Event("change");
    Object.defineProperty(themeChange, "changed", {
      value: [{ name: site.theme.cookieName }],
    });
    Object.defineProperty(themeChange, "deleted", { value: [] });
    cookieStore.dispatchEvent(themeChange);
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(onChange).toHaveBeenLastCalledWith({
      preference: "dark",
      resolved: "dark",
    });

    unsubscribe();
    Reflect.deleteProperty(window, "cookieStore");
  });
});
