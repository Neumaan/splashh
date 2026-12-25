import type { BlockRenderer, BlockRendererRegistry } from "./props.ts";

export type { BlockRenderer, BlockRendererRegistry } from "./props.ts";

/**
 * Block renderer registry (Spec 7, T07.01): every block renders through one
 * lookup instead of a hardcoded switch. Specs 8, 10, 11 and 12 register their
 * own block types on a host-supplied registry (or extend the default before
 * rendering) without changing the page shell.
 */
export interface BlockRendererRegistration {
  readonly blockType: string;
  readonly renderer: BlockRenderer;
}

const BLOCK_TYPE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

export function isBlockTypeName(blockType: string): boolean {
  return BLOCK_TYPE_PATTERN.test(blockType);
}

export function createBlockRendererRegistry(
  initial: readonly BlockRendererRegistration[] = [],
): BlockRendererRegistry {
  const renderers = new Map<string, BlockRenderer>();
  const registry: BlockRendererRegistry = {
    register(blockType, renderer) {
      if (!isBlockTypeName(blockType)) {
        throw new TypeError(`Invalid block type: ${blockType}`);
      }
      if (renderers.has(blockType)) {
        throw new Error(`Block renderer already registered: ${blockType}`);
      }
      renderers.set(blockType, renderer);
      return () => {
        if (renderers.get(blockType) === renderer) {
          renderers.delete(blockType);
        }
      };
    },
    get(blockType) {
      return renderers.get(blockType);
    },
    blockTypes() {
      return [...renderers.keys()];
    },
  };
  for (const entry of initial) {
    registry.register(entry.blockType, entry.renderer);
  }
  return registry;
}
