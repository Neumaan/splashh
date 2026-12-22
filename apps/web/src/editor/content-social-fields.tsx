import {
  socialItemSchema,
  socialNetworkSchema,
  type SocialNetwork,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { AlertBanner, Button } from "@saas/ui";
import { CaretDown, CaretUp, Trash, UiIcon, type Icon } from "@saas/ui/icons";
import type { ReactElement } from "react";

import { useWebTranslator, type WebTranslator } from "../lib/i18n";
import {
  isPublicContactNetwork,
  normalizeSocialDestination,
  socialInputValue,
  type SocialIconsBlockDraft,
  type SocialItemDraft,
} from "./content-blocks";
import {
  AddActionButton,
  ACTION_ICON_SIZE,
  ContentInput,
  ContentSelect,
  firstError,
  pendingValue,
  type BlockFieldsProps,
} from "./content-fields-common";
import type { PendingInputEntry } from "./working-copy";

/**
 * Social link list editor shared by the Social icons block inspector and the
 * page profile (T06.06, T06.13, D235): independent ordered network placements
 * with accessible controls, shared destination validation, tolerant email/phone
 * normalization and an explicit public-contact disclosure whenever an Email or
 * Phone link is configured.
 */

export interface SocialLinksLabels {
  readonly entry: (position: number) => string;
  readonly add: string;
  readonly empty: string;
  readonly maxReached: string;
  readonly moveUpLabel: (position: number) => string;
  readonly moveDownLabel: (position: number) => string;
  readonly removeLabel: (position: number) => string;
}

export interface SocialLinksFieldsetProps {
  readonly pendingBlockId: string;
  readonly fieldPrefix: "items" | "links";
  readonly items: readonly SocialItemDraft[];
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly labels: SocialLinksLabels;
  readonly onReplace: (
    index: number,
    nextItem: SocialItemDraft,
    target: string,
  ) => void;
  readonly onAdd: (target: string) => void;
  readonly onMove: (from: number, to: number, target: string) => void;
  readonly onRemove: (index: number, target: string) => void;
  readonly onStagePending: (entry: PendingInputEntry) => void;
  readonly onClearPending: (blockId: string, field?: string) => void;
}

const NETWORK_LABEL_KEYS = {
  instagram: "editor.content.networks.instagram",
  youtube: "editor.content.networks.youtube",
  tiktok: "editor.content.networks.tiktok",
  linkedin: "editor.content.networks.linkedin",
  x: "editor.content.networks.x",
  facebook: "editor.content.networks.facebook",
  threads: "editor.content.networks.threads",
  github: "editor.content.networks.github",
  spotify: "editor.content.networks.spotify",
  website: "editor.content.networks.website",
  email: "editor.content.networks.email",
  phone: "editor.content.networks.phone",
} as const;

function networkLabelOf(
  network: SocialNetwork,
  translator: WebTranslator,
): string {
  return translator.format(NETWORK_LABEL_KEYS[network]);
}

function socialDestinationError(
  network: SocialNetwork,
  raw: string,
  translator: WebTranslator,
): string | null {
  return firstError(
    raw.trim().length === 0
      ? translator.format("editor.content.common.fieldRequired")
      : null,
    normalizeSocialDestination(network, raw) === undefined
      ? network === "email"
        ? translator.format("editor.content.social.invalidEmail")
        : network === "phone"
          ? translator.format("editor.content.social.invalidPhone")
          : translator.format("editor.content.social.invalidNetworkUrl", {
              network: networkLabelOf(network, translator),
            })
      : null,
  );
}

function socialDestinationLabel(
  network: SocialNetwork,
  translator: WebTranslator,
): string {
  if (network === "email") {
    return translator.format("editor.content.social.emailLabel");
  }
  if (network === "phone") {
    return translator.format("editor.content.social.phoneLabel");
  }
  if (network === "website") {
    return translator.format("editor.content.social.websiteLinkLabel");
  }
  return translator.format("editor.content.social.profileLinkLabel", {
    network: networkLabelOf(network, translator),
  });
}

function socialPlaceholder(
  network: SocialNetwork,
  translator: WebTranslator,
): string {
  if (network === "email") {
    return translator.format("editor.content.social.emailPlaceholder");
  }
  if (network === "phone") {
    return translator.format("editor.content.social.phonePlaceholder");
  }
  return translator.format("editor.content.social.destinationPlaceholder");
}

function networkOptions(
  translator: WebTranslator,
): ReadonlyArray<{ readonly value: SocialNetwork; readonly label: string }> {
  return socialNetworkSchema.options.map((network) => ({
    value: network,
    label: networkLabelOf(network, translator),
  }));
}

function normalizeNetwork(raw: string): SocialNetwork | undefined {
  const parsed = socialNetworkSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

function SocialActionButton({
  label,
  ariaLabel,
  icon,
  disabled,
  onClick,
}: {
  readonly label: string;
  readonly ariaLabel: string;
  readonly icon: Icon;
  readonly disabled: boolean;
  readonly onClick: () => void;
}): ReactElement {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
    >
      <UiIcon icon={icon} size={ACTION_ICON_SIZE} />
      <span>{label}</span>
    </Button>
  );
}

function SocialItemActions({
  fieldset,
  index,
  position,
}: {
  readonly fieldset: SocialLinksFieldsetProps;
  readonly index: number;
  readonly position: number;
}): ReactElement {
  const translator = useWebTranslator();
  const { fieldPrefix, items, readOnly, labels } = fieldset;
  const move = (to: number, target: string): void => {
    fieldset.onMove(index, to, target);
  };
  const remove = (): void => {
    fieldset.onRemove(index, `${fieldPrefix}.${index}.remove`);
  };
  return (
    <div className="flex flex-wrap items-center gap-1">
      <SocialActionButton
        label={translator.format("editor.content.social.moveUp")}
        ariaLabel={labels.moveUpLabel(position)}
        icon={CaretUp}
        disabled={readOnly || index === 0}
        onClick={() => {
          move(index - 1, `${fieldPrefix}.${index}.moveUp`);
        }}
      />
      <SocialActionButton
        label={translator.format("editor.content.social.moveDown")}
        ariaLabel={labels.moveDownLabel(position)}
        icon={CaretDown}
        disabled={readOnly || index === items.length - 1}
        onClick={() => {
          move(index + 1, `${fieldPrefix}.${index}.moveDown`);
        }}
      />
      <SocialActionButton
        label={translator.format("editor.content.social.remove")}
        ariaLabel={labels.removeLabel(position)}
        icon={Trash}
        disabled={readOnly}
        onClick={remove}
      />
    </div>
  );
}

function SocialNetworkSelect({
  fieldset,
  item,
  index,
  network,
  options,
}: {
  readonly fieldset: SocialLinksFieldsetProps;
  readonly item: SocialItemDraft;
  readonly index: number;
  readonly network: SocialNetwork;
  readonly options: ReadonlyArray<{
    readonly value: SocialNetwork;
    readonly label: string;
  }>;
}): ReactElement {
  const translator = useWebTranslator();
  const { pendingBlockId, fieldPrefix, onClearPending } = fieldset;
  const urlField = `${fieldPrefix}.${index}.url`;
  const handleChange = (raw: string): void => {
    const nextNetwork = normalizeNetwork(raw);
    if (nextNetwork === undefined) {
      return;
    }
    const keepUrl =
      item.url !== undefined &&
      socialItemSchema.safeParse({ network: nextNetwork, url: item.url })
        .success;
    const nextItem: SocialItemDraft = keepUrl
      ? { network: nextNetwork, url: item.url }
      : { network: nextNetwork };
    fieldset.onReplace(index, nextItem, `${fieldPrefix}.${index}.network`);
    onClearPending(pendingBlockId, urlField);
  };
  return (
    <ContentSelect
      label={translator.format("editor.content.social.networkLabel")}
      value={network}
      options={options}
      readOnly={fieldset.readOnly}
      onChange={handleChange}
    />
  );
}

function SocialDestinationInput({
  fieldset,
  item,
  index,
  network,
}: {
  readonly fieldset: SocialLinksFieldsetProps;
  readonly item: SocialItemDraft;
  readonly index: number;
  readonly network: SocialNetwork;
}): ReactElement {
  const translator = useWebTranslator();
  const { pendingBlockId, fieldPrefix, pending, readOnly } = fieldset;
  const urlField = `${fieldPrefix}.${index}.url`;
  const raw =
    pendingValue(pending, pendingBlockId, urlField) ??
    socialInputValue(network, item.url);
  const handleChange = (next: string): void => {
    const normalized = normalizeSocialDestination(network, next);
    if (normalized === undefined) {
      fieldset.onStagePending({
        blockId: pendingBlockId,
        field: urlField,
        value: next,
      });
      return;
    }
    fieldset.onReplace(
      index,
      { network, url: normalized },
      `${fieldPrefix}.${index}.url`,
    );
    fieldset.onClearPending(pendingBlockId, urlField);
  };
  return (
    <ContentInput
      label={socialDestinationLabel(network, translator)}
      value={raw}
      error={socialDestinationError(network, raw, translator)}
      placeholder={socialPlaceholder(network, translator)}
      required
      readOnly={readOnly}
      maxLength={limits.content.destinationChars}
      onChange={handleChange}
    />
  );
}

function SocialItemRow({
  fieldset,
  item,
  index,
  options,
}: {
  readonly fieldset: SocialLinksFieldsetProps;
  readonly item: SocialItemDraft;
  readonly index: number;
  readonly options: ReadonlyArray<{
    readonly value: SocialNetwork;
    readonly label: string;
  }>;
}): ReactElement {
  const { labels } = fieldset;
  const position = index + 1;
  const network: SocialNetwork = item.network ?? "website";
  return (
    <li
      role="group"
      aria-label={labels.entry(position)}
      className="space-y-3 rounded-md border border-line p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-control font-semibold text-ink">
          {labels.entry(position)}
        </p>
        <SocialItemActions
          fieldset={fieldset}
          index={index}
          position={position}
        />
      </div>
      <SocialNetworkSelect
        fieldset={fieldset}
        item={item}
        index={index}
        network={network}
        options={options}
      />
      <SocialDestinationInput
        fieldset={fieldset}
        item={item}
        index={index}
        network={network}
      />
    </li>
  );
}

export function SocialLinksFieldset(
  props: SocialLinksFieldsetProps,
): ReactElement {
  const translator = useWebTranslator();
  const { items, readOnly, labels, fieldPrefix } = props;
  const atMax = items.length >= limits.content.linksPerPlacement;
  const hasPublicContact = items.some(
    (item) =>
      item.network !== undefined && isPublicContactNetwork(item.network),
  );
  const options = networkOptions(translator);
  return (
    <div className="space-y-3">
      {hasPublicContact ? (
        <AlertBanner tone="info">
          {translator.format("editor.content.social.disclosure")}
        </AlertBanner>
      ) : null}
      {items.length === 0 ? (
        <p className="text-help text-muted">{labels.empty}</p>
      ) : (
        <ol className="space-y-3">
          {items.map((item, index) => (
            <SocialItemRow
              key={index}
              fieldset={props}
              item={item}
              index={index}
              options={options}
            />
          ))}
        </ol>
      )}
      {atMax ? (
        <p className="text-help text-muted">{labels.maxReached}</p>
      ) : null}
      <AddActionButton
        label={labels.add}
        disabled={readOnly || atMax}
        onClick={() => {
          props.onAdd(`${fieldPrefix}.add`);
        }}
      />
    </div>
  );
}

export interface SocialIconsFieldsProps extends BlockFieldsProps<SocialIconsBlockDraft> {}

function moveItem(
  items: readonly SocialItemDraft[],
  from: number,
  to: number,
): SocialItemDraft[] {
  const next = [...items];
  const source = next[from];
  const target = next[to];
  if (source === undefined || target === undefined) {
    return next;
  }
  next[from] = target;
  next[to] = source;
  return next;
}

function socialIconsLabels(translator: WebTranslator): SocialLinksLabels {
  return {
    entry: (position) =>
      translator.format("editor.content.social.entryLabel", { position }),
    add: translator.format("editor.content.social.add"),
    empty: translator.format("editor.content.social.empty"),
    maxReached: translator.format("editor.content.social.maxReached"),
    moveUpLabel: (position) =>
      translator.format("editor.content.social.moveUpLabel", { position }),
    moveDownLabel: (position) =>
      translator.format("editor.content.social.moveDownLabel", { position }),
    removeLabel: (position) =>
      translator.format("editor.content.social.removeLabel", { position }),
  };
}

function commitSocialItems(
  block: SocialIconsBlockDraft,
  onUpdateData: SocialIconsFieldsProps["onUpdateData"],
  nextItems: readonly SocialItemDraft[],
  target: string,
): void {
  const nextData: SocialIconsBlockDraft["data"] =
    nextItems.length === 0 ? {} : { ...block.data, items: [...nextItems] };
  onUpdateData(block.id, `${block.id}:${target}`, nextData);
}

export function SocialIconsFields({
  block,
  pending,
  readOnly,
  onUpdateData,
  onStagePending,
  onClearPending,
}: SocialIconsFieldsProps): ReactElement {
  const translator = useWebTranslator();
  const items = block.data.items ?? [];
  const commit = (
    nextItems: readonly SocialItemDraft[],
    target: string,
  ): void => {
    commitSocialItems(block, onUpdateData, nextItems, target);
  };
  return (
    <SocialLinksFieldset
      pendingBlockId={block.id}
      fieldPrefix="items"
      items={items}
      pending={pending}
      readOnly={readOnly}
      labels={socialIconsLabels(translator)}
      onReplace={(index, nextItem, target) => {
        commit(
          items.map((item, current) => (current === index ? nextItem : item)),
          target,
        );
      }}
      onAdd={(target) => {
        onClearPending(block.id);
        commit([...items, { network: "website" }], target);
      }}
      onMove={(from, to, target) => {
        onClearPending(block.id);
        commit(moveItem(items, from, to), target);
      }}
      onRemove={(index, target) => {
        onClearPending(block.id);
        commit(
          items.filter((_, current) => current !== index),
          target,
        );
      }}
      onStagePending={onStagePending}
      onClearPending={onClearPending}
    />
  );
}
