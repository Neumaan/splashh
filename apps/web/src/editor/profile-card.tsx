import {
  blockAssetIdSchema,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  Textarea,
} from "@saas/ui";
import { useEffect, useRef, type ReactElement, type RefObject } from "react";

import { useWebTranslator, type WebTranslator } from "../lib/i18n";
import type { SocialItemDraft } from "./content-blocks";
import { ContentInput, pendingValue } from "./content-fields-common";
import {
  SocialLinksFieldset,
  type SocialLinksLabels,
} from "./content-social-fields";
import type { MediaPickerRenderer } from "./media-picker";
import { pendingEntry } from "./validation";
import type { PendingInputEntry } from "./working-copy";
import { PROFILE_BLOCK_ID, type ProfileField } from "./workspace-commands";

/**
 * Public profile fields for the editor (D234, T06.03, T06.13): display name,
 * avatar, bio and an independent reorderable contact-link list. Text fields
 * keep exact raw input with per-field length errors; invalid or unfinished
 * input stays in the bounded pending store and is restored verbatim after
 * reload. The avatar uses an immutable asset reference with the media-picker
 * seam, and the profile is focusable from the preview selection back-channel.
 */

const PROFILE_BIO_ROWS = 2;

export interface ProfileCardProps {
  readonly profile: PageDocumentV1Draft["profile"];
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly focusToken?: number | undefined;
  readonly mediaPicker?: MediaPickerRenderer | undefined;
  readonly onChange: (field: ProfileField, raw: string) => void;
  readonly onReplaceLink: (
    index: number,
    nextItem: SocialItemDraft,
    target: string,
  ) => void;
  readonly onAddLink: (target: string) => void;
  readonly onMoveLink: (from: number, to: number, target: string) => void;
  readonly onRemoveLink: (index: number, target: string) => void;
  readonly onStagePending: (entry: PendingInputEntry) => void;
  readonly onClearPending: (blockId: string, field?: string) => void;
}

interface ProfileFieldProps {
  readonly label: string;
  readonly placeholder: string;
  readonly value: string;
  readonly error: string | null | undefined;
  readonly readOnly: boolean;
  readonly multiline: boolean;
  readonly onChange: (raw: string) => void;
}

function ProfileFieldInput(props: ProfileFieldProps): ReactElement {
  return (
    <FormField label={props.label} error={props.error}>
      {props.multiline ? (
        <Textarea
          value={props.value}
          disabled={props.readOnly}
          rows={PROFILE_BIO_ROWS}
          placeholder={props.placeholder}
          onChange={(event) => props.onChange(event.target.value)}
        />
      ) : (
        <Input
          value={props.value}
          disabled={props.readOnly}
          placeholder={props.placeholder}
          onChange={(event) => props.onChange(event.target.value)}
        />
      )}
    </FormField>
  );
}

function avatarErrorText(
  raw: string,
  translator: WebTranslator,
): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return blockAssetIdSchema.safeParse(trimmed).success
    ? null
    : translator.format("editor.profile.avatarInvalidAsset");
}

function ProfileAvatarPicker(props: {
  readonly mediaPicker: MediaPickerRenderer | undefined;
  readonly readOnly: boolean;
  readonly onSelect: (assetId: string) => void;
}): ReactElement | null {
  if (props.mediaPicker === undefined || props.readOnly) {
    return null;
  }
  return props.mediaPicker({
    blockId: PROFILE_BLOCK_ID,
    onSelect: (asset) => props.onSelect(asset.assetId),
  });
}

interface ProfileFieldState {
  readonly displayPending: PendingInputEntry | undefined;
  readonly bioPending: PendingInputEntry | undefined;
  readonly displayName: string;
  readonly bio: string;
  readonly avatarRaw: string;
  readonly links: readonly SocialItemDraft[];
}

function profileFieldState(
  profile: PageDocumentV1Draft["profile"],
  pending: readonly PendingInputEntry[],
): ProfileFieldState {
  const displayPending = pendingEntry(pending, PROFILE_BLOCK_ID, "displayName");
  const bioPending = pendingEntry(pending, PROFILE_BLOCK_ID, "bio");
  return {
    displayPending,
    bioPending,
    displayName: displayPending?.value ?? profile?.displayName ?? "",
    bio: bioPending?.value ?? profile?.bio ?? "",
    avatarRaw:
      pendingValue(pending, PROFILE_BLOCK_ID, "avatarAssetId") ??
      profile?.avatarAssetId ??
      "",
    links: profile?.links ?? [],
  };
}

function ProfileAvatarField(props: {
  readonly avatarRaw: string;
  readonly error: string | null | undefined;
  readonly readOnly: boolean;
  readonly mediaPicker: MediaPickerRenderer | undefined;
  readonly onChange: (next: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <>
      <ContentInput
        label={translator.format("editor.profile.avatarLabel")}
        value={props.avatarRaw}
        error={props.error}
        hint={translator.format("editor.profile.avatarHelp")}
        placeholder={translator.format("editor.profile.avatarPlaceholder")}
        readOnly={props.readOnly}
        onChange={props.onChange}
      />
      <ProfileAvatarPicker
        mediaPicker={props.mediaPicker}
        readOnly={props.readOnly}
        onSelect={props.onChange}
      />
    </>
  );
}

interface ProfileIdentityFieldsProps {
  readonly displayName: string;
  readonly bio: string;
  readonly avatarRaw: string;
  readonly displayError: string | null | undefined;
  readonly bioError: string | null | undefined;
  readonly readOnly: boolean;
  readonly mediaPicker: MediaPickerRenderer | undefined;
  readonly onChange: (field: ProfileField, raw: string) => void;
}

function ProfileIdentityFields(
  props: ProfileIdentityFieldsProps,
): ReactElement {
  const translator = useWebTranslator();
  return (
    <>
      <ProfileFieldInput
        label={translator.format("editor.profile.displayNameLabel")}
        placeholder={translator.format("editor.profile.displayNamePlaceholder")}
        value={props.displayName}
        error={props.displayError}
        readOnly={props.readOnly}
        multiline={false}
        onChange={(raw) => props.onChange("displayName", raw)}
      />
      <ProfileAvatarField
        avatarRaw={props.avatarRaw}
        error={avatarErrorText(props.avatarRaw, translator)}
        readOnly={props.readOnly}
        mediaPicker={props.mediaPicker}
        onChange={(next) => props.onChange("avatarAssetId", next)}
      />
      <ProfileFieldInput
        label={translator.format("editor.profile.bioLabel")}
        placeholder={translator.format("editor.profile.bioPlaceholder")}
        value={props.bio}
        error={props.bioError}
        readOnly={props.readOnly}
        multiline
        onChange={(raw) => props.onChange("bio", raw)}
      />
    </>
  );
}

function profileLinksLabels(translator: WebTranslator): SocialLinksLabels {
  return {
    entry: (position) =>
      translator.format("editor.profile.linkEntryLabel", { position }),
    add: translator.format("editor.profile.linksAdd"),
    empty: translator.format("editor.profile.linksEmpty"),
    maxReached: translator.format("editor.profile.linksMaxReached"),
    moveUpLabel: (position) =>
      translator.format("editor.profile.linkMoveUpLabel", { position }),
    moveDownLabel: (position) =>
      translator.format("editor.profile.linkMoveDownLabel", { position }),
    removeLabel: (position) =>
      translator.format("editor.profile.linkRemoveLabel", { position }),
  };
}

interface ProfileLinksSectionProps {
  readonly links: ProfileFieldState["links"];
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly onReplaceLink: ProfileCardProps["onReplaceLink"];
  readonly onAddLink: ProfileCardProps["onAddLink"];
  readonly onMoveLink: ProfileCardProps["onMoveLink"];
  readonly onRemoveLink: ProfileCardProps["onRemoveLink"];
  readonly onStagePending: ProfileCardProps["onStagePending"];
  readonly onClearPending: ProfileCardProps["onClearPending"];
}

function ProfileLinksSection(props: ProfileLinksSectionProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="space-y-3 pt-1">
      <h3 className="text-body font-semibold text-ink">
        {translator.format("editor.profile.linksTitle")}
      </h3>
      <SocialLinksFieldset
        pendingBlockId={PROFILE_BLOCK_ID}
        fieldPrefix="links"
        items={props.links}
        pending={props.pending}
        readOnly={props.readOnly}
        labels={profileLinksLabels(translator)}
        onReplace={props.onReplaceLink}
        onAdd={props.onAddLink}
        onMove={props.onMoveLink}
        onRemove={props.onRemoveLink}
        onStagePending={props.onStagePending}
        onClearPending={props.onClearPending}
      />
    </div>
  );
}

function useProfileRegionFocus(
  regionRef: RefObject<HTMLElement | null>,
  focusToken: number | undefined,
): void {
  useEffect(() => {
    if (focusToken !== undefined && focusToken !== 0) {
      regionRef.current?.focus();
    }
  }, [regionRef, focusToken]);
}

/**
 * Renders the profile region with display-name, avatar, bio and independent
 * contact-link validation. `focusToken` increments when the preview selection
 * back-channel asks for the profile region to receive keyboard focus.
 */
export function ProfileCard({
  profile,
  pending,
  readOnly,
  focusToken,
  mediaPicker,
  onChange,
  onReplaceLink,
  onAddLink,
  onMoveLink,
  onRemoveLink,
  onStagePending,
  onClearPending,
}: ProfileCardProps): ReactElement {
  const translator = useWebTranslator();
  const regionRef = useRef<HTMLElement | null>(null);
  const fields = profileFieldState(profile, pending);
  const title = translator.format("editor.profile.title");
  useProfileRegionFocus(regionRef, focusToken);
  return (
    <section
      ref={regionRef}
      aria-label={title}
      tabIndex={-1}
      className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
    >
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <ProfileIdentityFields
            displayName={fields.displayName}
            bio={fields.bio}
            avatarRaw={fields.avatarRaw}
            displayError={fields.displayPending?.error}
            bioError={fields.bioPending?.error}
            readOnly={readOnly}
            mediaPicker={mediaPicker}
            onChange={onChange}
          />
          <ProfileLinksSection
            links={fields.links}
            pending={pending}
            readOnly={readOnly}
            onReplaceLink={onReplaceLink}
            onAddLink={onAddLink}
            onMoveLink={onMoveLink}
            onRemoveLink={onRemoveLink}
            onStagePending={onStagePending}
            onClearPending={onClearPending}
          />
        </CardContent>
      </Card>
    </section>
  );
}
