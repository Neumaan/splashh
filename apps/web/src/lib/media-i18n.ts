import { createTranslator, type MessageKey, type Translator } from "@saas/i18n";

import enCatalog from "../messages/en.json";
import mediaCatalog from "../messages/media.json";

/**
 * The Media library is a lazy route, so its catalog ships in the media chunk
 * rather than the cold dashboard bundle (D223). The translator merges the
 * shared shell catalog with the media namespace for typed access to both.
 */
export type MediaCatalog = typeof enCatalog & typeof mediaCatalog;
export type MediaMessageKey = MessageKey<MediaCatalog>;
export type MediaTranslator = Translator<MediaCatalog>;

const MEDIA_ENGLISH_CATALOG: MediaCatalog = { ...enCatalog, ...mediaCatalog };
const DEFAULT_MEDIA_TRANSLATOR: MediaTranslator = createTranslator({
  englishCatalog: MEDIA_ENGLISH_CATALOG,
});

/**
 * Returns the stateless translator for the lazy Media library catalog.
 */
export function useMediaTranslator(): MediaTranslator {
  return DEFAULT_MEDIA_TRANSLATOR;
}
