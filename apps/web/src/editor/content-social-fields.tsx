import {
  socialItemSchema,
  socialNetworkSchema,
  type SocialNetwork,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { AlertBanner, Button } from "@saas/ui";
import { CaretDown, CaretUp, Trash, UiIcon, type Icon } from "@saas/ui/icons";
import type { ReactElement } from "react";

import {
  useWebTranslator,
  type WebMessageKey,
  type WebTranslator,
} from "../lib/i18n";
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

/**
 * Social icons inspector fields (T06.06, D235): independent ordered network
 * placements with accessible controls, shared destination validation, tolerant
 * email/phone normalization and an explicit public-contact disclosure whenever
 * an Email or Phone link is configured.
 */

export interface SocialIconsFieldsProps extends BlockFieldsProps<SocialIconsBlockDraft> {}

interface SocialHandlers extends BlockFieldsProps<SocialIconsBlockDraft> {}

const NETWORK_LABEL_KEYS: Readonly<Record<SocialNetwork, WebMessageKey>> = {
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
};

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

function commitSocialItems(
  handlers: SocialHandlers,
  nextItems: SocialItemDraft[],
  target: string,
): void {
  const { block } = handlers;
  const nextData: SocialIconsBlockDraft["data"] =
    nextItems.length === 0 ? {} : { ...block.data, items: nextItems };
  handlers.onUpdateData(block.id, `${block.id}:${target}`, nextData);
}

function structuralCommit(
  handlers: SocialHandlers,
  nextItems: SocialItemDraft[],
  target: string,
): void {
  handlers.onClearPending(handlers.block.id);
  commitSocialItems(handlers, nextItems, target);
}

function replaceSocialItem(
  handlers: SocialHandlers,
  index: number,
  nextItem: SocialItemDraft,
  target: string,
): void {
  const items = handlers.block.data.items ?? [];
  commitSocialItems(
    handlers,
    items.map((item, current) => (current === index ? nextItem : item)),
    target,
  );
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
  handlers,
  index,
  position,
}: {
  readonly handlers: SocialHandlers;
  readonly index: number;
  readonly position: number;
}): ReactElement {
  const translator = useWebTranslator();
  const { block, readOnly } = handlers;
  const items = block.data.items ?? [];
  const move = (to: number, target: string): void => {
    structuralCommit(handlers, moveItem(items, index, to), target);
  };
  const remove = (): void => {
    structuralCommit(
      handlers,
      items.filter((_, current) => current !== index),
      `items.${index}.remove`,
    );
  };
  return (
    <div className="flex flex-wrap items-center gap-1">
      <SocialActionButton
        label={translator.format("editor.content.social.moveUp")}
        ariaLabel={translator.format("editor.content.social.moveUpLabel", {
          position,
        })}
        icon={CaretUp}
        disabled={readOnly || index === 0}
        onClick={() => {
          move(index - 1, `items.${index}.moveUp`);
        }}
      />
      <SocialActionButton
        label={translator.format("editor.content.social.moveDown")}
        ariaLabel={translator.format("editor.content.social.moveDownLabel", {
          position,
        })}
        icon={CaretDown}
        disabled={readOnly || index === items.length - 1}
        onClick={() => {
          move(index + 1, `items.${index}.moveDown`);
        }}
      />
      <SocialActionButton
        label={translator.format("editor.content.social.remove")}
        ariaLabel={translator.format("editor.content.social.removeLabel", {
          position,
        })}
        icon={Trash}
        disabled={readOnly}
        onClick={remove}
      />
    </div>
  );
}

function SocialNetworkSelect({
  handlers,
  item,
  index,
  network,
  options,
}: {
  readonly handlers: SocialHandlers;
  readonly item: SocialItemDraft;
  readonly index: number;
  readonly network: SocialNetwork;
  readonly options: ReadonlyArray<{
    readonly value: SocialNetwork;
    readonly label: string;
  }>;
}): ReactElement {
  const translator = useWebTranslator();
  const { block, onClearPending } = handlers;
  const urlField = `items.${index}.url`;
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
    replaceSocialItem(handlers, index, nextItem, `items.${index}.network`);
    onClearPending(block.id, urlField);
  };
  return (
    <ContentSelect
      label={translator.format("editor.content.social.networkLabel")}
      value={network}
      options={options}
      readOnly={handlers.readOnly}
      onChange={handleChange}
    />
  );
}

function SocialDestinationInput({
  handlers,
  item,
  index,
  network,
}: {
  readonly handlers: SocialHandlers;
  readonly item: SocialItemDraft;
  readonly index: number;
  readonly network: SocialNetwork;
}): ReactElement {
  const translator = useWebTranslator();
  const { block, pending, readOnly, onStagePending, onClearPending } = handlers;
  const urlField = `items.${index}.url`;
  const raw =
    pendingValue(pending, block.id, urlField) ??
    socialInputValue(network, item.url);
  const handleChange = (next: string): void => {
    const normalized = normalizeSocialDestination(network, next);
    if (normalized === undefined) {
      onStagePending({ blockId: block.id, field: urlField, value: next });
      return;
    }
    replaceSocialItem(
      handlers,
      index,
      { network, url: normalized },
      `items.${index}.url`,
    );
    onClearPending(block.id, urlField);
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
  handlers,
  item,
  index,
  options,
}: {
  readonly handlers: SocialHandlers;
  readonly item: SocialItemDraft;
  readonly index: number;
  readonly options: ReadonlyArray<{
    readonly value: SocialNetwork;
    readonly label: string;
  }>;
}): ReactElement {
  const translator = useWebTranslator();
  const position = index + 1;
  const network: SocialNetwork = item.network ?? "website";
  return (
    <li
      role="group"
      aria-label={translator.format("editor.content.social.entryLabel", {
        position,
      })}
      className="space-y-3 rounded-md border border-line p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-control font-semibold text-ink">
          {translator.format("editor.content.social.entryLabel", { position })}
        </p>
        <SocialItemActions
          handlers={handlers}
          index={index}
          position={position}
        />
      </div>
      <SocialNetworkSelect
        handlers={handlers}
        item={item}
        index={index}
        network={network}
        options={options}
      />
      <SocialDestinationInput
        handlers={handlers}
        item={item}
        index={index}
        network={network}
      />
    </li>
  );
}

function SocialItemList({
  handlers,
  items,
  options,
}: {
  readonly handlers: SocialHandlers;
  readonly items: readonly SocialItemDraft[];
  readonly options: ReadonlyArray<{
    readonly value: SocialNetwork;
    readonly label: string;
  }>;
}): ReactElement {
  return (
    <ol className="space-y-3">
      {items.map((item, index) => (
        <SocialItemRow
          key={index}
          handlers={handlers}
          item={item}
          index={index}
          options={options}
        />
      ))}
    </ol>
  );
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
  const handlers: SocialHandlers = {
    block,
    pending,
    readOnly,
    onUpdateData,
    onStagePending,
    onClearPending,
  };
  const items = block.data.items ?? [];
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
        <p className="text-help text-muted">
          {translator.format("editor.content.social.empty")}
        </p>
      ) : (
        <SocialItemList handlers={handlers} items={items} options={options} />
      )}
      {atMax ? (
        <p className="text-help text-muted">
          {translator.format("editor.content.social.maxReached")}
        </p>
      ) : null}
      <AddActionButton
        label={translator.format("editor.content.social.add")}
        disabled={readOnly || atMax}
        onClick={() => {
          structuralCommit(
            handlers,
            [...items, { network: "website" }],
            "items.add",
          );
        }}
      />
    </div>
  );
}
