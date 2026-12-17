import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  pageDocumentSchema,
  pageDocumentV1DraftSchema,
  type PageDocument,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { newUuidv7 } from "@saas/security";

/**
 * Page-document copy support for duplication (D234, T06.02): the api layer
 * reads the source's working draft (or the published snapshot, once Spec 7
 * owns one) and rewrites the copy's block identities while reusing the owned
 * immutable media references. No analytics, history or short-link identities
 * exist in the document, so none can leak into the copy.
 */

/** The documented duplicate fallback: an empty strict v1 draft document. */
export function emptyPageDocument(): PageDocumentV1Draft {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
  };
}

/** Validates the source bytes as a page document and returns the duplicate's
 * copy: a v1 document with fresh block ids (new uuidv7s) and untouched media
 * references; a future-version document is preserved verbatim because its
 * block layout is unknown (D233). Unreadable input returns `undefined` so the
 * caller can fall back to the empty document.
 */
export function copyPageDocumentForDuplicate(
  source: unknown,
): PageDocument | undefined {
  const v1 = pageDocumentV1DraftSchema.safeParse(source);
  if (v1.success) {
    const blocks = v1.data.blocks?.map((block) => ({
      ...block,
      id: newUuidv7(),
    }));
    return {
      ...v1.data,
      ...(blocks === undefined ? {} : { blocks }),
    };
  }
  const parsed = pageDocumentSchema.safeParse(source);
  if (parsed.success) {
    return parsed.data;
  }
  return undefined;
}

/** Serializes a copied document into the bytes stored as the draft backup. */
export function serializePageDocument(document: PageDocument): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(document));
}
