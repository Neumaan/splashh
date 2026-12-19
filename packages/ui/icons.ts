import type { Icon, IconProps } from "@phosphor-icons/react/lib";
import { Calendar } from "@phosphor-icons/react/Calendar";
import { ChartBar } from "@phosphor-icons/react/ChartBar";
import { CreditCard } from "@phosphor-icons/react/CreditCard";
import { Envelope } from "@phosphor-icons/react/Envelope";
import { FileText } from "@phosphor-icons/react/FileText";
import { Globe } from "@phosphor-icons/react/Globe";
import { House } from "@phosphor-icons/react/House";
import { Image } from "@phosphor-icons/react/Image";
import { Link } from "@phosphor-icons/react/Link";
import { Question } from "@phosphor-icons/react/Question";
import { ShareNetwork } from "@phosphor-icons/react/ShareNetwork";
import { Users } from "@phosphor-icons/react/Users";
import type { LinkIconKey } from "@saas/config/link-visuals";
import { createElement, type ReactElement } from "react";

const DEFAULT_ICON_SIZE = 20;

export { ArrowLeft } from "@phosphor-icons/react/ArrowLeft";
export { ArrowRight } from "@phosphor-icons/react/ArrowRight";
export { ArrowUpRight } from "@phosphor-icons/react/ArrowUpRight";
export { Calendar } from "@phosphor-icons/react/Calendar";
export { CaretDown } from "@phosphor-icons/react/CaretDown";
export { CaretLeft } from "@phosphor-icons/react/CaretLeft";
export { CaretRight } from "@phosphor-icons/react/CaretRight";
export { CaretUp } from "@phosphor-icons/react/CaretUp";
export { CaretUpDown } from "@phosphor-icons/react/CaretUpDown";
export { ChartBar } from "@phosphor-icons/react/ChartBar";
export { Check } from "@phosphor-icons/react/Check";
export { CheckCircle } from "@phosphor-icons/react/CheckCircle";
export { CircleNotch } from "@phosphor-icons/react/CircleNotch";
export { Clock } from "@phosphor-icons/react/Clock";
export { Copy } from "@phosphor-icons/react/Copy";
export { CreditCard } from "@phosphor-icons/react/CreditCard";
export { Crosshair } from "@phosphor-icons/react/Crosshair";
export { Desktop } from "@phosphor-icons/react/Desktop";
export { DotsThree } from "@phosphor-icons/react/DotsThree";
export { DotsThreeVertical } from "@phosphor-icons/react/DotsThreeVertical";
export { DownloadSimple } from "@phosphor-icons/react/DownloadSimple";
export { Envelope } from "@phosphor-icons/react/Envelope";
export { Eye } from "@phosphor-icons/react/Eye";
export { EyeSlash } from "@phosphor-icons/react/EyeSlash";
export { FacebookLogo } from "@phosphor-icons/react/FacebookLogo";
export { FileText } from "@phosphor-icons/react/FileText";
export { GithubLogo } from "@phosphor-icons/react/GithubLogo";
export { Globe } from "@phosphor-icons/react/Globe";
export { House } from "@phosphor-icons/react/House";
export { Image } from "@phosphor-icons/react/Image";
export { Info } from "@phosphor-icons/react/Info";
export { InstagramLogo } from "@phosphor-icons/react/InstagramLogo";
export { Key } from "@phosphor-icons/react/Key";
export { Layout } from "@phosphor-icons/react/Layout";
export { Link } from "@phosphor-icons/react/Link";
export { LinkedinLogo } from "@phosphor-icons/react/LinkedinLogo";
export { List } from "@phosphor-icons/react/List";
export { Lock } from "@phosphor-icons/react/Lock";
export { MagnifyingGlass } from "@phosphor-icons/react/MagnifyingGlass";
export { Minus } from "@phosphor-icons/react/Minus";
export { Moon } from "@phosphor-icons/react/Moon";
export { Palette } from "@phosphor-icons/react/Palette";
export { PencilSimple } from "@phosphor-icons/react/PencilSimple";
export { Phone } from "@phosphor-icons/react/Phone";
export { Plus } from "@phosphor-icons/react/Plus";
export { Question } from "@phosphor-icons/react/Question";
export { ShareNetwork } from "@phosphor-icons/react/ShareNetwork";
export { ShieldCheck } from "@phosphor-icons/react/ShieldCheck";
export { SidebarSimple } from "@phosphor-icons/react/SidebarSimple";
export { SignIn } from "@phosphor-icons/react/SignIn";
export { SignOut } from "@phosphor-icons/react/SignOut";
export { Sliders } from "@phosphor-icons/react/Sliders";
export { SpotifyLogo } from "@phosphor-icons/react/SpotifyLogo";
export { Stack } from "@phosphor-icons/react/Stack";
export { Sun } from "@phosphor-icons/react/Sun";
export { ThreadsLogo } from "@phosphor-icons/react/ThreadsLogo";
export { TiktokLogo } from "@phosphor-icons/react/TiktokLogo";
export { Trash } from "@phosphor-icons/react/Trash";
export { UploadSimple } from "@phosphor-icons/react/UploadSimple";
export { User } from "@phosphor-icons/react/User";
export { Users } from "@phosphor-icons/react/Users";
export { Warning } from "@phosphor-icons/react/Warning";
export { WarningCircle } from "@phosphor-icons/react/WarningCircle";
export { X } from "@phosphor-icons/react/X";
export { XLogo } from "@phosphor-icons/react/XLogo";
export { YoutubeLogo } from "@phosphor-icons/react/YoutubeLogo";
export type { Icon, IconProps, IconWeight } from "@phosphor-icons/react/lib";

/**
 * The curated Link visual palette (D235, T06.05): one Phosphor component per
 * product icon key. The exhaustive Record makes a config key addition a type
 * error until it is mapped here, and every consumer renders the same visual.
 */
export const curatedLinkIcons: Record<LinkIconKey, Icon> = {
  link: Link,
  globe: Globe,
  envelope: Envelope,
  "share-network": ShareNetwork,
  calendar: Calendar,
  "credit-card": CreditCard,
  "chart-bar": ChartBar,
  "file-text": FileText,
  image: Image,
  users: Users,
  house: House,
  question: Question,
};

export interface UiIconProps extends IconProps {
  readonly icon: Icon;
}

/**
 * Renders a Phosphor icon with the design-system defaults (`size={20}`,
 * `weight="regular"`, `aria-hidden="true"`).
 */
export function UiIcon({
  icon,
  size = DEFAULT_ICON_SIZE,
  weight = "regular",
  "aria-hidden": ariaHidden = true,
  ...props
}: UiIconProps): ReactElement {
  return createElement(icon, {
    size,
    weight,
    "aria-hidden": ariaHidden,
    ...props,
  });
}
