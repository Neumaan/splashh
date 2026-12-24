import {
  embedBlockHandoff,
  embedBlockHandoffSchema,
  type EmbedBlockHandoff,
} from "@saas/api-contract";
import {
  createBlockRendererRegistry,
  defaultBlockRendererRegistry,
  type BlockContentProps,
  type BlockRendererRegistry,
} from "@saas/page-renderer";
import type { ReactNode } from "react";

import { EmbedActivationView } from "../components/EmbedActivationView";
import {
  EMBED_ACTIVATION_KEYS,
  EMBED_PROVIDER_NAME_KEYS,
  EMBED_TITLE_KEYS,
} from "./embed";
import { marketingTranslator } from "./i18n";

/**
 * Public-profile block registry (Spec 7, T07.01): reuses the shared renderer's
 * eight M1 entries, replacing only Video/Music with the fail-closed
 * `EmbedActivation` markup. Consent stays denied until O-S6-02 approves it, so
 * no provider request can occur before the visitor gate exists.
 */

function embedHandoffOf(props: BlockContentProps): EmbedBlockHandoff | null {
  if (props.block.type !== "video" && props.block.type !== "music") {
    return null;
  }
  try {
    const parsed = embedBlockHandoffSchema.safeParse(
      embedBlockHandoff(props.block),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function renderEmbed(
  props: BlockContentProps,
  kind: "video" | "music",
): ReactNode {
  if (props.block.type !== kind) {
    return null;
  }
  const handoff = embedHandoffOf(props);
  if (handoff === null) {
    return null;
  }
  const translator = marketingTranslator;
  const title = translator.format(EMBED_TITLE_KEYS[handoff.provider]);
  const providerName = translator.format(
    EMBED_PROVIDER_NAME_KEYS[handoff.provider],
  );
  const activationLabel = translator.format(
    EMBED_ACTIVATION_KEYS[handoff.kind],
  );
  const providerLinkLabel = translator.format("embed.openProvider", {
    provider: providerName,
  });
  return (
    <EmbedActivationView
      handoff={handoff}
      consentGranted={false}
      title={title}
      activationLabel={activationLabel}
      providerLinkLabel={providerLinkLabel}
    />
  );
}

export function createProfileBlockRegistry(): BlockRendererRegistry {
  const registry = createBlockRendererRegistry();
  for (const blockType of defaultBlockRendererRegistry.blockTypes()) {
    if (blockType === "video" || blockType === "music") {
      continue;
    }
    const renderer = defaultBlockRendererRegistry.get(blockType);
    if (renderer !== undefined) {
      registry.register(blockType, renderer);
    }
  }
  registry.register("video", (props) => renderEmbed(props, "video"));
  registry.register("music", (props) => renderEmbed(props, "music"));
  return registry;
}
