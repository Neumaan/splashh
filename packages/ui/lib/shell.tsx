import { site } from "@saas/config/site";
import { useState, type ReactElement, type ReactNode } from "react";

import { Desktop, List, Moon, Sun, UiIcon } from "../icons";
import { IconButton } from "./button";
import { cn } from "./cn";
import { Badge, type BadgeTone } from "./display";
import { Separator } from "./feedback";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "./overlays";
import { ChoicePills } from "./selection-controls";
import { FOCUS_RING_CLASSES } from "./styles";
import type { ThemeMode } from "./theme";

const MAX_HEADER_ACTIONS = 3;
const NAV_ICON_SIZE = 20;
const THEME_ICON_SIZE = 16;

export interface SidebarNavItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly icon?: ReactNode | undefined;
  readonly active?: boolean | undefined;
  readonly badge?: string | undefined;
  readonly badgeTone?: BadgeTone | undefined;
}

export interface SidebarNavGroup {
  readonly id: string;
  readonly label?: string | undefined;
  readonly items: readonly SidebarNavItem[];
}

export type SidebarLinkRenderer = (
  item: SidebarNavItem,
  className: string,
  onSelect: (() => void) | undefined,
  content: ReactNode,
) => ReactNode;

export interface SidebarNavProps {
  readonly ariaLabel: string;
  readonly groups: readonly SidebarNavGroup[];
  readonly footerItems?: readonly SidebarNavItem[] | undefined;
  readonly renderLink?: SidebarLinkRenderer | undefined;
  readonly onNavigate?: ((item: SidebarNavItem) => void) | undefined;
  readonly className?: string | undefined;
}

function renderNavItem(
  item: SidebarNavItem,
  renderLink: SidebarLinkRenderer | undefined,
  onNavigate: ((item: SidebarNavItem) => void) | undefined,
): ReactElement {
  const itemClasses = cn(
    "flex min-h-target w-full items-center justify-between gap-2 rounded-sm px-3 text-body transition-colors duration-fast",
    item.active === true
      ? "bg-nav-active font-semibold text-ink"
      : "font-medium text-ink-2 hover:bg-nav-active/60",
    FOCUS_RING_CLASSES,
  );
  const handleSelect = (): void => {
    onNavigate?.(item);
  };
  const content = (
    <>
      <span className="flex min-w-0 items-center gap-2.5">
        {item.icon !== undefined ? (
          <span aria-hidden="true" className="shrink-0">
            {item.icon}
          </span>
        ) : null}
        <span className="truncate">{item.label}</span>
      </span>
      {item.badge !== undefined ? (
        <Badge tone={item.badgeTone ?? "warn"}>{item.badge}</Badge>
      ) : null}
    </>
  );

  if (renderLink !== undefined) {
    return (
      <li key={item.id}>
        {renderLink(item, itemClasses, handleSelect, content)}
      </li>
    );
  }

  return (
    <li key={item.id}>
      <a
        href={item.href}
        aria-current={item.active === true ? "page" : undefined}
        onClick={handleSelect}
        className={itemClasses}
      >
        {content}
      </a>
    </li>
  );
}

/**
 * Prop-driven grouped sidebar navigation (`design-system.md` §3.10).
 * Empty groups are omitted automatically; footer/account items sit at the bottom.
 */
export function SidebarNav({
  ariaLabel,
  groups,
  footerItems,
  renderLink,
  onNavigate,
  className,
}: SidebarNavProps): ReactElement {
  const nonEmptyGroups = groups.filter((group) => group.items.length > 0);
  const hasFooter = footerItems !== undefined && footerItems.length > 0;

  return (
    <nav
      aria-label={ariaLabel}
      className={cn("flex flex-1 flex-col justify-between gap-6", className)}
    >
      <div className="flex flex-col gap-5">
        {nonEmptyGroups.map((group) => (
          <div key={group.id} className="flex flex-col gap-1">
            {group.label !== undefined && group.label.length > 0 ? (
              <p className="px-3 pb-1 text-overline font-semibold uppercase tracking-wider text-muted-2">
                {group.label}
              </p>
            ) : null}
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) =>
                renderNavItem(item, renderLink, onNavigate),
              )}
            </ul>
          </div>
        ))}
      </div>
      {hasFooter ? (
        <div className="flex flex-col gap-3">
          <Separator />
          <ul className="flex flex-col gap-0.5">
            {footerItems.map((item) =>
              renderNavItem(item, renderLink, onNavigate),
            )}
          </ul>
        </div>
      ) : null}
    </nav>
  );
}

export interface SidebarShellProps {
  readonly brand: ReactNode;
  readonly groups: readonly SidebarNavGroup[];
  readonly footerItems?: readonly SidebarNavItem[] | undefined;
  readonly sidebarFooter?: ReactNode | undefined;
  readonly navAriaLabel: string;
  readonly menuButtonLabel: string;
  readonly drawerTitle: string;
  readonly closeDrawerLabel: string;
  readonly skipToContentLabel?: string | undefined;
  readonly bannerSlot?: ReactNode | undefined;
  readonly renderLink?: SidebarLinkRenderer | undefined;
  readonly children: ReactNode;
}

function MobileSidebarHeader({
  brand,
  groups,
  footerItems,
  sidebarFooter,
  navAriaLabel,
  menuButtonLabel,
  drawerTitle,
  closeDrawerLabel,
  renderLink,
}: Omit<
  SidebarShellProps,
  "skipToContentLabel" | "bannerSlot" | "children"
>): ReactElement {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <header className="flex items-center justify-between gap-3 px-4 py-3 md:hidden">
      <div className="flex items-center gap-2">{brand}</div>
      <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DrawerTrigger asChild>
          <IconButton
            label={menuButtonLabel}
            icon={<UiIcon icon={List} size={NAV_ICON_SIZE} />}
          />
        </DrawerTrigger>
        <DrawerContent closeLabel={closeDrawerLabel}>
          <DrawerHeader>
            <DrawerTitle>{drawerTitle}</DrawerTitle>
          </DrawerHeader>
          <div className="mt-4 flex flex-1 flex-col gap-4 overflow-y-auto">
            <SidebarNav
              ariaLabel={navAriaLabel}
              groups={groups}
              footerItems={footerItems}
              renderLink={renderLink}
              onNavigate={() => setDrawerOpen(false)}
            />
            {sidebarFooter}
          </div>
        </DrawerContent>
      </Drawer>
    </header>
  );
}

function SkipToContentLink({
  label,
}: {
  readonly label: string | undefined;
}): ReactElement | null {
  if (label === undefined) {
    return null;
  }
  return (
    <a
      href="#main-content"
      className={cn(
        "sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-toast focus:rounded-sm focus:bg-card focus:px-4 focus:py-2 focus:text-control focus:font-semibold focus:text-ink",
        FOCUS_RING_CLASSES,
      )}
    >
      {label}
    </a>
  );
}

/**
 * Responsive dashboard shell (`design-system.md` §3.11) with desktop sidebar,
 * mobile slide-over drawer, optional banner slot, and `surface` rounded main panel.
 */
export function SidebarShell({
  brand,
  groups,
  footerItems,
  sidebarFooter,
  navAriaLabel,
  menuButtonLabel,
  drawerTitle,
  closeDrawerLabel,
  skipToContentLabel,
  bannerSlot,
  renderLink,
  children,
}: SidebarShellProps): ReactElement {
  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink md:flex-row">
      <SkipToContentLink label={skipToContentLabel} />

      <MobileSidebarHeader
        brand={brand}
        groups={groups}
        footerItems={footerItems}
        sidebarFooter={sidebarFooter}
        navAriaLabel={navAriaLabel}
        menuButtonLabel={menuButtonLabel}
        drawerTitle={drawerTitle}
        closeDrawerLabel={closeDrawerLabel}
        renderLink={renderLink}
      />

      <aside className="hidden md:flex md:w-sidebar md:shrink-0 md:flex-col md:gap-6 md:p-4">
        <div className="px-2 pt-2">{brand}</div>
        <SidebarNav
          ariaLabel={navAriaLabel}
          groups={groups}
          footerItems={footerItems}
          renderLink={renderLink}
        />
        {sidebarFooter}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col md:p-3 md:pl-0">
        {bannerSlot !== undefined ? (
          <div className="px-4 pb-3 md:px-0">{bannerSlot}</div>
        ) : null}
        <main
          id="main-content"
          className="flex-1 rounded-xl border border-line bg-surface px-5 py-6 md:px-10 md:py-10"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

export interface PageHeaderProps {
  readonly title: string;
  readonly subtitle?: ReactNode | undefined;
  readonly overline?: ReactNode | undefined;
  readonly actions?: readonly ReactNode[] | undefined;
  readonly banner?: ReactNode | undefined;
  readonly className?: string | undefined;
}

/**
 * Dashboard screen header (`design-system.md` §3.12): title, subtitle,
 * up to 3 wrapping action slots, and optional inline status banner.
 */
export function PageHeader({
  title,
  subtitle,
  overline,
  actions,
  banner,
  className,
}: PageHeaderProps): ReactElement {
  const visibleActions = actions?.slice(0, MAX_HEADER_ACTIONS);

  return (
    <header className={cn("mb-6 flex flex-col gap-4", className)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          {overline !== undefined && overline !== null ? (
            <p className="text-help text-muted">{overline}</p>
          ) : null}
          <h1 className="font-heading text-h1 font-bold tracking-tight text-ink">
            {title}
          </h1>
          {subtitle !== undefined && subtitle !== null ? (
            <p className="text-body text-muted">{subtitle}</p>
          ) : null}
        </div>
        {visibleActions !== undefined && visibleActions.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {visibleActions}
          </div>
        ) : null}
      </div>
      {banner}
    </header>
  );
}

export interface ThemeOptionLabels {
  readonly system: string;
  readonly light: string;
  readonly dark: string;
}

export interface ThemeSelectorProps {
  readonly label: string;
  readonly value: ThemeMode;
  readonly onValueChange: (mode: ThemeMode) => void;
  readonly labels: ThemeOptionLabels;
  readonly className?: string | undefined;
}

const THEME_ICONS: Record<ThemeMode, typeof Desktop> = {
  system: Desktop,
  light: Sun,
  dark: Moon,
};

/**
 * Prop-driven System / Light / Dark preference selector using `site.theme.modes`
 * and caller-supplied localized labels.
 */
export function ThemeSelector({
  label,
  value,
  onValueChange,
  labels,
  className,
}: ThemeSelectorProps): ReactElement {
  const options = site.theme.modes.map((mode) => ({
    value: mode,
    label: labels[mode],
    icon: <UiIcon icon={THEME_ICONS[mode]} size={THEME_ICON_SIZE} />,
  }));

  return (
    <ChoicePills
      label={label}
      value={value}
      onValueChange={onValueChange}
      options={options}
      className={className}
    />
  );
}
