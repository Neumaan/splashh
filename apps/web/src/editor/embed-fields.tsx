import { musicShareUrlSchema, videoShareUrlSchema } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { FormField, Input } from "@saas/ui";
import { useState, type ReactElement } from "react";

import { useWebTranslator, type WebTranslator } from "../lib/i18n";
import type { PendingInputEntry } from "./working-copy";

/**
 * Standalone Video and Music block editor fields (D236, T06.07). Each block
 * carries one exact provider share URL validated by the shared D236 parser:
 * unsupported hosts and paths report a field error and stay in the local
 * pending buffer, while a valid link stores only its trimmed URL. It mirrors
 * T06.03's inspector callbacks so the block inspector can mount it without
 * duplicating provider policy.
 */
export type EmbedKind = "video" | "music";

export interface EmbedData {
  readonly url?: string | undefined;
}

export interface EmbedFieldsProps {
  readonly kind: EmbedKind;
  readonly block: {
    readonly id: string;
    readonly data: EmbedData;
  };
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly onUpdateData: (
    blockId: string,
    target: string,
    nextData: EmbedData,
  ) => void;
  readonly onStagePending: (entry: PendingInputEntry) => void;
  readonly onClearPending: (blockId: string, field?: string) => void;
}

type EmbedFieldProps = Omit<EmbedFieldsProps, "kind">;

const EMBED_COPY = {
  video: {
    label: "editor.inspector.videoUrlLabel",
    placeholder: "editor.inspector.videoUrlPlaceholder",
    hint: "editor.inspector.videoUrlHint",
    invalid: "editor.inspector.videoUrlInvalid",
    schema: videoShareUrlSchema,
  },
  music: {
    label: "editor.inspector.musicUrlLabel",
    placeholder: "editor.inspector.musicUrlPlaceholder",
    hint: "editor.inspector.musicUrlHint",
    invalid: "editor.inspector.musicUrlInvalid",
    schema: musicShareUrlSchema,
  },
} as const satisfies Record<
  EmbedKind,
  {
    readonly label:
      "editor.inspector.videoUrlLabel" | "editor.inspector.musicUrlLabel";
    readonly placeholder:
      | "editor.inspector.videoUrlPlaceholder"
      | "editor.inspector.musicUrlPlaceholder";
    readonly hint:
      "editor.inspector.videoUrlHint" | "editor.inspector.musicUrlHint";
    readonly invalid:
      "editor.inspector.videoUrlInvalid" | "editor.inspector.musicUrlInvalid";
    readonly schema: typeof videoShareUrlSchema;
  }
>;

function pendingValue(
  pending: readonly PendingInputEntry[],
  blockId: string,
  field: string,
): string | undefined {
  return pending.find(
    (entry) => entry.blockId === blockId && entry.field === field,
  )?.value;
}

function validateUrl(
  raw: string,
  kind: EmbedKind,
  translator: WebTranslator,
): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return translator.format("editor.inspector.fieldRequired");
  }
  if (!EMBED_COPY[kind].schema.safeParse(trimmed).success) {
    return translator.format(EMBED_COPY[kind].invalid);
  }
  return null;
}

function EmbedFields({
  kind,
  block,
  pending,
  readOnly,
  onUpdateData,
  onStagePending,
  onClearPending,
}: EmbedFieldsProps): ReactElement {
  const translator = useWebTranslator();
  const [error, setError] = useState<string | null>(null);
  const value = pendingValue(pending, block.id, "url") ?? block.data.url ?? "";
  const copy = EMBED_COPY[kind];
  return (
    <div className="space-y-4">
      <FormField
        label={translator.format(copy.label)}
        hint={translator.format(copy.hint)}
        error={error ?? undefined}
        required
      >
        <Input
          value={value}
          disabled={readOnly}
          maxLength={limits.content.destinationChars}
          placeholder={translator.format(copy.placeholder)}
          onChange={(event) => {
            const raw = event.target.value;
            const validationError = validateUrl(raw, kind, translator);
            if (validationError !== null) {
              setError(validationError);
              onStagePending({ blockId: block.id, field: "url", value: raw });
              return;
            }
            setError(null);
            onClearPending(block.id, "url");
            onUpdateData(block.id, `${block.id}:url`, {
              ...block.data,
              url: raw.trim(),
            });
          }}
        />
      </FormField>
    </div>
  );
}

export function VideoFields(props: EmbedFieldProps): ReactElement {
  return <EmbedFields {...props} kind="video" />;
}

export function MusicFields(props: EmbedFieldProps): ReactElement {
  return <EmbedFields {...props} kind="music" />;
}
