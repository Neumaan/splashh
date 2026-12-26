import { limits } from "@saas/config/limits";
import { qr, type QrFormat } from "@saas/config/qr";
import { oc } from "@orpc/contract";
import { z } from "zod";

import { declaredErrors } from "./errors";

/**
 * QR export contract (T07.07, Spec 7 confirmed design): owner-authenticated
 * black-on-white SVG/PNG generation for a profile URL or a published link's
 * stable short URL, with config-owned formats, size presets and payload/output
 * bounds. Encoded URLs carry the configured `src=qr` attribution.
 */

const BASE64_BYTES_PER_GROUP = 3;
const BASE64_CHARS_PER_GROUP = 4;
const MAX_OUTPUT_BASE64_CHARS =
  Math.ceil(limits.qr.maxOutputBytes / BASE64_BYTES_PER_GROUP) *
  BASE64_CHARS_PER_GROUP;
const MAX_QR_SIZE_PX = Math.max(...qr.pngSizesPx);

export const qrFormatSchema = z.enum([...qr.formats] as [
  QrFormat,
  ...QrFormat[],
]);
export type QrFormatValue = z.infer<typeof qrFormatSchema>;

export const qrSizePxSchema = z.union([
  z.literal(qr.pngSizesPx[0]),
  z.literal(qr.pngSizesPx[1]),
  z.literal(qr.pngSizesPx[2]),
]);

export const qrProfileInputSchema = z.strictObject({
  pageId: z.uuid(),
  format: qrFormatSchema.optional(),
  sizePx: qrSizePxSchema.optional(),
});
export type QrProfileInput = z.infer<typeof qrProfileInputSchema>;

export const qrLinkInputSchema = z.strictObject({
  pageId: z.uuid(),
  blockId: z.uuid(),
  format: qrFormatSchema.optional(),
  sizePx: qrSizePxSchema.optional(),
});
export type QrLinkInput = z.infer<typeof qrLinkInputSchema>;

export const qrExportSchema = z.strictObject({
  url: z.string().min(1).max(limits.qr.maxPayloadBytes),
  format: qrFormatSchema,
  sizePx: qrSizePxSchema,
  widthPx: z.number().int().positive().max(MAX_QR_SIZE_PX),
  heightPx: z.number().int().positive().max(MAX_QR_SIZE_PX),
  contentType: z.enum(["image/svg+xml", "image/png"]),
  filename: z.string().min(1).max(limits.qr.filenameMaxChars),
  byteLength: z.number().int().positive().max(limits.qr.maxOutputBytes),
  dataBase64: z.string().min(1).max(MAX_OUTPUT_BASE64_CHARS),
});
export type QrExport = z.infer<typeof qrExportSchema>;

export const qrContract = {
  profile: oc
    .route({
      method: "POST",
      path: "/qr/profile",
      summary: "Generate the owner page profile QR export",
    })
    .input(qrProfileInputSchema)
    .output(qrExportSchema)
    .errors(declaredErrors),
  link: oc
    .route({
      method: "POST",
      path: "/qr/link",
      summary: "Generate the stable short-link QR export for an owned web link",
    })
    .input(qrLinkInputSchema)
    .output(qrExportSchema)
    .errors(declaredErrors),
};
