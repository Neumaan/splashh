import { site } from "@saas/config/site";

export type ThemeMode = (typeof site.theme.modes)[number];
export type ResolvedColorMode = "light" | "dark";

export interface ThemeCookieOptions {
  readonly hostname: string;
  readonly secure?: boolean | undefined;
}

export interface ThemeDomOptions {
  readonly document?: Document | undefined;
  readonly matchMedia?: ((query: string) => MediaQueryList) | undefined;
}

export interface ThemeSetOptions extends ThemeDomOptions {
  readonly location?: Pick<Location, "hostname" | "protocol"> | undefined;
}

export interface ThemeSyncState {
  readonly preference: ThemeMode;
  readonly resolved: ResolvedColorMode;
}

export interface ThemeSyncOptions {
  readonly window?: Window | undefined;
  readonly document?: Document | undefined;
  readonly onChange?: ((state: ThemeSyncState) => void) | undefined;
}

const SECONDS_PER_DAY = 86_400;
const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";
const DATA_THEME_ATTR = "data-theme";
const DATA_THEME_MODE_ATTR = "data-theme-mode";
const LOCALHOST_NAME = "localhost";
const IPV4_LOOPBACK = "127.0.0.1";
const IPV6_LOOPBACK = "::1";

const VALID_MODES: ReadonlySet<string> = new Set(site.theme.modes);

function isThemeMode(value: string): value is ThemeMode {
  return VALID_MODES.has(value);
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return "";
  }
}

function normalizeHostname(rawHost: string): string {
  const trimmed = rawHost.trim().toLowerCase();
  if (trimmed.startsWith("[")) {
    const closeIdx = trimmed.indexOf("]");
    return closeIdx === -1 ? trimmed : trimmed.slice(1, closeIdx);
  }
  const colonIdx = trimmed.indexOf(":");
  return colonIdx === -1 ? trimmed : trimmed.slice(0, colonIdx);
}

function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === LOCALHOST_NAME ||
    hostname.endsWith(`.${LOCALHOST_NAME}`) ||
    hostname === IPV4_LOOPBACK ||
    hostname === IPV6_LOOPBACK
  );
}

function cookieDomainAttribute(hostname: string): string | undefined {
  const configured = site.theme.cookieDomain.trim().toLowerCase();
  const rootDomain = configured.startsWith(".")
    ? configured.slice(1)
    : configured;
  if (
    rootDomain.length > 0 &&
    (hostname === rootDomain || hostname.endsWith(`.${rootDomain}`))
  ) {
    return `Domain=${site.theme.cookieDomain}`;
  }
  return undefined;
}

function readCookiePairValue(
  header: string,
  cookieName: string,
): string | undefined {
  for (const part of header.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }
    const name = part.slice(0, eqIndex).trim();
    if (name === cookieName) {
      return safeDecode(part.slice(eqIndex + 1).trim());
    }
  }
  return undefined;
}

/**
 * Validates a direct preference string or HTTP `Cookie` / `document.cookie`
 * header against `site.theme.modes`, falling back safely to
 * `site.theme.defaultMode` on missing, empty, or invalid inputs.
 */
export function parseThemePreference(
  cookieHeaderOrValue: string | null | undefined,
): ThemeMode {
  if (cookieHeaderOrValue === null || cookieHeaderOrValue === undefined) {
    return site.theme.defaultMode;
  }
  const trimmed = cookieHeaderOrValue.trim();
  if (trimmed.length === 0) {
    return site.theme.defaultMode;
  }
  if (isThemeMode(trimmed)) {
    return trimmed;
  }
  const extracted = readCookiePairValue(trimmed, site.theme.cookieName);
  if (extracted !== undefined && isThemeMode(extracted)) {
    return extracted;
  }
  return site.theme.defaultMode;
}

export function resolveColorMode(
  preference: ThemeMode,
  systemPrefersDark: boolean,
): ResolvedColorMode {
  if (preference === "light" || preference === "dark") {
    return preference;
  }
  return systemPrefersDark ? "dark" : "light";
}

/**
 * Builds the non-auth shared theme preference cookie string (D206, ADR 0013).
 * Never sets `HttpOnly` so platform frontend scripts can read and update it.
 */
export function buildThemeCookieHeader(
  mode: ThemeMode,
  options: ThemeCookieOptions,
): string {
  const safeMode: ThemeMode = isThemeMode(mode) ? mode : site.theme.defaultMode;
  const maxAgeSeconds = site.theme.cookieMaxAgeDays * SECONDS_PER_DAY;
  const host = normalizeHostname(options.hostname);
  const secure = options.secure ?? !isLoopbackHost(host);
  const parts = [
    `${site.theme.cookieName}=${safeMode}`,
    "Path=/",
    `Max-Age=${String(maxAgeSeconds)}`,
    "SameSite=Lax",
  ];
  const domainAttr = cookieDomainAttribute(host);
  if (domainAttr !== undefined) {
    parts.push(domainAttr);
  }
  if (secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

/**
 * Generates a minimal synchronous inline `<script>` body that applies
 * `data-theme` on `<html>` before first paint using `site.theme` config.
 */
export function getThemePrepaintScript(): string {
  const cookieName = JSON.stringify(site.theme.cookieName);
  const defaultMode = JSON.stringify(site.theme.defaultMode);
  const validModes = JSON.stringify(site.theme.modes);
  const mediaQuery = JSON.stringify(DARK_MEDIA_QUERY);
  return `(function(){try{var c=document.cookie?document.cookie.split(";"):[];var n=${cookieName};var v=${defaultMode};var m=${validModes};for(var i=0;i<c.length;i++){var p=c[i];var e=p.indexOf("=");if(e===-1)continue;if(p.slice(0,e).trim()===n){var d=decodeURIComponent(p.slice(e+1).trim());if(m.indexOf(d)!==-1){v=d;}break;}}var s=window.matchMedia&&window.matchMedia(${mediaQuery}).matches;var r=v==="light"||v==="dark"?v:(s?"dark":"light");var el=document.documentElement;el.setAttribute("${DATA_THEME_ATTR}",r);el.setAttribute("${DATA_THEME_MODE_ATTR}",v);el.style.colorScheme=r;}catch(_){}})();`;
}

interface MaybeWindow extends Window {
  readonly matchMedia: (query: string) => MediaQueryList;
}

interface BrowserGlobals {
  readonly document?: Document | undefined;
  readonly window?:
    | (Partial<Pick<MaybeWindow, "matchMedia">> & Omit<Window, "matchMedia">)
    | undefined;
}

const BROWSER_GLOBALS: BrowserGlobals = globalThis;

function resolveMatchMedia(
  override?: (query: string) => MediaQueryList,
): ((query: string) => MediaQueryList) | undefined {
  return override ?? bindWindowMatchMedia(BROWSER_GLOBALS.window);
}

function getSystemPrefersDark(
  matchMediaFn?: (query: string) => MediaQueryList,
): boolean {
  const fn = resolveMatchMedia(matchMediaFn);
  return fn !== undefined ? fn(DARK_MEDIA_QUERY).matches : false;
}

export function readThemePreferenceFromDocument(
  doc: Document | undefined = BROWSER_GLOBALS.document,
): ThemeMode {
  return doc === undefined
    ? site.theme.defaultMode
    : parseThemePreference(doc.cookie);
}

/**
 * Applies the validated preference to `document.documentElement` without
 * mutating the cookie (ADR 0013: renew cookie only on explicit user changes).
 */
export function applyThemePreference(
  preference: ThemeMode,
  options: ThemeDomOptions = {},
): ResolvedColorMode {
  const safeMode: ThemeMode = isThemeMode(preference)
    ? preference
    : site.theme.defaultMode;
  const resolved = resolveColorMode(
    safeMode,
    getSystemPrefersDark(options.matchMedia),
  );
  const targetDoc = options.document ?? BROWSER_GLOBALS.document;
  if (targetDoc !== undefined) {
    const root = targetDoc.documentElement;
    root.setAttribute(DATA_THEME_ATTR, resolved);
    root.setAttribute(DATA_THEME_MODE_ATTR, safeMode);
    root.style.colorScheme = resolved;
  }
  return resolved;
}

/**
 * Persists an explicit user theme selection in the shared parent-domain
 * cookie and applies it immediately to the DOM.
 */
export function setThemePreference(
  preference: ThemeMode,
  options: ThemeSetOptions = {},
): ResolvedColorMode {
  const safeMode: ThemeMode = isThemeMode(preference)
    ? preference
    : site.theme.defaultMode;
  const targetDoc = options.document ?? BROWSER_GLOBALS.document;
  const loc = options.location ?? BROWSER_GLOBALS.window?.location;
  if (targetDoc !== undefined && loc !== undefined) {
    targetDoc.cookie = buildThemeCookieHeader(safeMode, {
      hostname: loc.hostname,
      secure: loc.protocol === "https:",
    });
  }
  return applyThemePreference(safeMode, {
    document: targetDoc,
    matchMedia: options.matchMedia,
  });
}

function bindWindowMatchMedia(
  targetWin: BrowserGlobals["window"],
): ((query: string) => MediaQueryList) | undefined {
  if (targetWin !== undefined && typeof targetWin.matchMedia === "function") {
    const fn = targetWin.matchMedia;
    return (query: string) => fn.call(targetWin, query);
  }
  return undefined;
}

interface CookieChangeEntryLike {
  readonly name?: string | undefined;
}

interface CookieChangeEventLike {
  readonly changed?: readonly CookieChangeEntryLike[] | undefined;
  readonly deleted?: readonly CookieChangeEntryLike[] | undefined;
}

interface CookieStoreLike {
  addEventListener(
    type: "change",
    listener: (event: CookieChangeEventLike) => void,
  ): void;
  removeEventListener(
    type: "change",
    listener: (event: CookieChangeEventLike) => void,
  ): void;
}

function isCookieStoreLike(value: unknown): value is CookieStoreLike {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const add = Reflect.get(value, "addEventListener");
  const remove = Reflect.get(value, "removeEventListener");
  return typeof add === "function" && typeof remove === "function";
}

function cookieChangeTouchesTheme(event: CookieChangeEventLike): boolean {
  const { changed, deleted } = event;
  if (changed === undefined && deleted === undefined) {
    return true;
  }
  return (
    changed?.some((entry) => entry.name === site.theme.cookieName) === true ||
    deleted?.some((entry) => entry.name === site.theme.cookieName) === true
  );
}

/**
 * Keeps `data-theme` synchronized with system `prefers-color-scheme` changes
 * and sibling-host cookie updates across focus, visibility, cookie changes, and
 * navigation.
 */
export function subscribeThemeSync(options: ThemeSyncOptions = {}): () => void {
  const targetWin: BrowserGlobals["window"] =
    options.window ?? BROWSER_GLOBALS.window;
  const targetDoc = options.document ?? BROWSER_GLOBALS.document;
  if (targetWin === undefined || targetDoc === undefined) {
    return () => undefined;
  }

  const matchMediaFn = bindWindowMatchMedia(targetWin);
  const sync = (): void => {
    const preference = readThemePreferenceFromDocument(targetDoc);
    const resolved = applyThemePreference(preference, {
      document: targetDoc,
      matchMedia: matchMediaFn,
    });
    options.onChange?.({ preference, resolved });
  };

  const onVisibility = (): void => {
    if (targetDoc.visibilityState === "visible") {
      sync();
    }
  };
  const onCookieChange = (event: CookieChangeEventLike): void => {
    if (cookieChangeTouchesTheme(event)) {
      sync();
    }
  };

  const mediaQuery = matchMediaFn?.(DARK_MEDIA_QUERY);
  const rawCookieStore: unknown = Reflect.get(targetWin, "cookieStore");
  const cookieStore = isCookieStoreLike(rawCookieStore)
    ? rawCookieStore
    : undefined;

  sync();
  mediaQuery?.addEventListener("change", sync);
  targetDoc.addEventListener("visibilitychange", onVisibility);
  targetWin.addEventListener("focus", sync);
  targetWin.addEventListener("popstate", sync);
  targetWin.addEventListener("pageshow", sync);
  cookieStore?.addEventListener("change", onCookieChange);

  return () => {
    mediaQuery?.removeEventListener("change", sync);
    targetDoc.removeEventListener("visibilitychange", onVisibility);
    targetWin.removeEventListener("focus", sync);
    targetWin.removeEventListener("popstate", sync);
    targetWin.removeEventListener("pageshow", sync);
    cookieStore?.removeEventListener("change", onCookieChange);
  };
}
