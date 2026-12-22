import type {
  PageProfile,
  PageProfileDraft,
  SocialItem,
  SocialNetwork,
} from "@saas/api-contract";
import { site } from "@saas/config/site";
import { UiIcon } from "@saas/ui/icons";
import type { ReactElement } from "react";

import { SOCIAL_ICONS } from "./blocks.tsx";
import type { LinkMode, MediaPresentation, RendererLabels } from "./props.ts";

/**
 * Fixed public profile region rendering (D234, D235, D238, T06.13): the
 * display name is the page `h1`, the avatar is a decorative image when the
 * host media seam resolves it and otherwise initials derived grapheme-safely
 * from the name, the bio is escaped plain text and the profile's independent
 * ordered link list shares the social-network labels and icons.
 */

type RenderableProfile = PageProfile | PageProfileDraft;

/**
 * Resolves an immutable avatar asset through the host media seam. With no
 * asset or no resolved source the fallback initials stand in; the avatar never
 * repeats the adjacent display name as alternative text (D238).
 */
function ProfileAvatar({
  profile,
  media,
}: {
  readonly profile: RenderableProfile;
  readonly media: MediaPresentation | undefined;
}): ReactElement | null {
  const assetId = profile.avatarAssetId;
  const source =
    assetId === undefined ? undefined : media?.imageSource(assetId);
  if (source !== undefined) {
    return (
      <span
        className="spr-profile-avatar spr-profile-avatar-image"
        aria-hidden="true"
      >
        <img
          className="spr-profile-avatar-img"
          src={source.src}
          srcSet={source.srcSet}
          sizes={source.sizes}
          width={source.width}
          height={source.height}
          alt=""
          aria-hidden="true"
        />
      </span>
    );
  }
  const initials = profileInitials(profile.displayName);
  if (initials.length === 0) {
    return null;
  }
  return (
    <span
      className="spr-profile-avatar spr-profile-initials"
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

const GRAPHEME_SEGMENTER: Intl.Segmenter | null =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(site.languages.formattingLocale, {
        granularity: "grapheme",
      })
    : null;

function firstGrapheme(value: string): string {
  if (GRAPHEME_SEGMENTER !== null) {
    for (const part of GRAPHEME_SEGMENTER.segment(value)) {
      return part.segment;
    }
    return "";
  }
  return Array.from(value)[0] ?? "";
}

/**
 * One grapheme per name edge, uppercased: "Asha Brown" -> "AB", "Asha" -> "A".
 * Uses grapheme segmentation so emoji and combining marks are never split.
 */
export function profileInitials(displayName: string | undefined): string {
  const trimmed = displayName?.trim() ?? "";
  if (trimmed.length === 0) {
    return "";
  }
  const words = trimmed.split(/\s+/u).filter((word) => word.length > 0);
  const first = words[0];
  if (first === undefined) {
    return "";
  }
  const last = words[words.length - 1] ?? first;
  const initials =
    words.length > 1
      ? `${firstGrapheme(first)}${firstGrapheme(last)}`
      : firstGrapheme(first);
  return initials.toUpperCase();
}

function completeProfileLinks(
  links: RenderableProfile["links"],
): readonly SocialItem[] {
  if (links === undefined) {
    return [];
  }
  const complete: SocialItem[] = [];
  for (const item of links) {
    if (item.network !== undefined && item.url !== undefined) {
      complete.push({ network: item.network, url: item.url });
    }
  }
  return complete;
}

function ProfileLinks({
  links,
  labels,
  linkMode,
}: {
  readonly links: RenderableProfile["links"];
  readonly labels: RendererLabels;
  readonly linkMode: LinkMode;
}): ReactElement | null {
  const complete = completeProfileLinks(links);
  if (complete.length === 0) {
    return null;
  }
  return (
    <ul className="spr-profile-links">
      {complete.map((item, index) => {
        const network: SocialNetwork = item.network;
        const label = labels.socialNetworks[network];
        return (
          <li key={`${network}:${index}`} className="spr-profile-link-item">
            <a
              className="spr-profile-link"
              href={linkMode === "inert" ? undefined : item.url}
              aria-label={label}
            >
              <UiIcon
                icon={SOCIAL_ICONS[network]}
                size={18}
                aria-hidden="true"
              />
              <span className="spr-profile-link-label">{label}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export interface ProfileContentProps {
  readonly profile: RenderableProfile | undefined;
  readonly links: LinkMode;
  readonly media: MediaPresentation | undefined;
  readonly labels: RendererLabels;
  readonly selection:
    | {
        readonly label: string;
        readonly onSelect: () => void;
      }
    | undefined;
}

/**
 * The fixed page-profile header. Drafts may omit the display name; then no
 * `h1` or initials render (validated content only). The optional selection
 * control exists only for the editor's sandboxed preview; the public host
 * never passes it, so public markup stays scriptless and non-interactive.
 */
export function ProfileContent({
  profile,
  links,
  media,
  labels,
  selection,
}: ProfileContentProps): ReactElement {
  const displayName =
    profile !== undefined && "displayName" in profile
      ? profile.displayName
      : undefined;
  const bio = profile?.bio;
  return (
    <header
      className={
        selection === undefined
          ? "spr-profile"
          : "spr-profile spr-profile-selectable"
      }
    >
      {profile === undefined ? null : (
        <ProfileAvatar profile={profile} media={media} />
      )}
      {displayName === undefined ? null : (
        <h1 className="spr-profile-name">{displayName}</h1>
      )}
      {bio === undefined || bio.length === 0 ? null : (
        <p className="spr-profile-bio">{bio}</p>
      )}
      {profile === undefined ? null : (
        <ProfileLinks links={profile.links} labels={labels} linkMode={links} />
      )}
      {selection === undefined ? null : (
        <button
          type="button"
          className="spr-profile-select"
          aria-label={selection.label}
          onClick={selection.onSelect}
        />
      )}
    </header>
  );
}
