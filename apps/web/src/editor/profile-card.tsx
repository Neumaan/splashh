import type { PageDocumentV1Draft } from "@saas/api-contract";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  Textarea,
} from "@saas/ui";
import type { ReactElement } from "react";

import { useWebTranslator } from "../lib/i18n";
import { PROFILE_BLOCK_ID, type ProfileField } from "./workspace-commands";
import { pendingEntry } from "./validation";
import type { PendingInputEntry } from "./working-copy";

/**
 * Public profile fields for the editor (D234, T06.03): display name and bio
 * are entered as exact raw values with per-field length errors; invalid input
 * stays in the bounded pending store and is restored verbatim after reload.
 */

const PROFILE_BIO_ROWS = 2;

export interface ProfileCardProps {
  readonly profile: PageDocumentV1Draft["profile"];
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly onChange: (field: ProfileField, raw: string) => void;
}

interface ProfileFieldProps {
  readonly label: string;
  readonly placeholder: string;
  readonly value: string;
  readonly error: string | undefined;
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

/**
 * Renders the profile region with display-name and bio validation.
 */
export function ProfileCard({
  profile,
  pending,
  readOnly,
  onChange,
}: ProfileCardProps): ReactElement {
  const translator = useWebTranslator();
  const displayPending = pendingEntry(pending, PROFILE_BLOCK_ID, "displayName");
  const bioPending = pendingEntry(pending, PROFILE_BLOCK_ID, "bio");
  const displayName = displayPending?.value ?? profile?.displayName ?? "";
  const bio = bioPending?.value ?? profile?.bio ?? "";
  return (
    <Card>
      <CardHeader>
        <CardTitle>{translator.format("editor.profile.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <ProfileFieldInput
          label={translator.format("editor.profile.displayNameLabel")}
          placeholder={translator.format(
            "editor.profile.displayNamePlaceholder",
          )}
          value={displayName}
          error={displayPending?.error}
          readOnly={readOnly}
          multiline={false}
          onChange={(raw) => onChange("displayName", raw)}
        />
        <ProfileFieldInput
          label={translator.format("editor.profile.bioLabel")}
          placeholder={translator.format("editor.profile.bioPlaceholder")}
          value={bio}
          error={bioPending?.error}
          readOnly={readOnly}
          multiline
          onChange={(raw) => onChange("bio", raw)}
        />
      </CardContent>
    </Card>
  );
}
