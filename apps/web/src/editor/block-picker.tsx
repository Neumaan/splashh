import type { BlockType } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@saas/ui";
import { Plus, UiIcon } from "@saas/ui/icons";
import type { ReactElement } from "react";

import { useWebTranslator } from "../lib/i18n";
import {
  getBlockRegistryEntry,
  listRegisteredBlockTypes,
} from "./block-registry";

export interface BlockPickerProps {
  readonly blockCount: number;
  readonly readOnly: boolean;
  readonly onAdd: (type: BlockType) => void;
}

/**
 * Block catalog displaying only the eight registered M1 core block types
 * (D229, T06.03). Unimplemented options, Contact form, and growth blocks are
 * absent because they are not in the registry.
 */
export function BlockPicker({
  blockCount,
  readOnly,
  onAdd,
}: BlockPickerProps): ReactElement {
  const translator = useWebTranslator();
  const limitReached = blockCount >= limits.blocksPerPage;
  const disabled = readOnly || limitReached;
  const types = listRegisteredBlockTypes();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{translator.format("editor.picker.title")}</CardTitle>
        <CardDescription>
          {limitReached
            ? translator.format("editor.picker.limitReached", {
                max: limits.blocksPerPage,
              })
            : translator.format("editor.picker.description")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div
          className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          role="group"
          aria-label={translator.format("editor.picker.title")}
        >
          {types.map((type) => {
            const entry = getBlockRegistryEntry(type);
            const label = translator.format(entry.labelKey);
            return (
              <Button
                key={type}
                type="button"
                variant="secondary"
                size="sm"
                className="h-auto justify-start gap-2 px-3 py-2 text-left"
                disabled={disabled}
                onClick={() => onAdd(type)}
              >
                <UiIcon icon={entry.icon} size={16} />
                <span className="flex-1 truncate">{label}</span>
                <UiIcon icon={Plus} size={14} />
              </Button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
