import type { QrExport } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { qr, type QrFormat, type QrSizePx } from "@saas/config/qr";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";

import { createQrCache, type QrCache } from "./cache";
import {
  generateQr,
  type QrGeneratedImage,
  type QrGenerateInput,
} from "./generator";

/**
 * QR export service (T07.07): resolves config defaults, builds attributed
 * profile and stable short-link payloads, caches rendered images and returns
 * the base64 envelope the dashboard downloads.
 */

export interface QrRenderRequest {
  readonly payload: string;
  readonly filename: string;
  readonly format?: QrFormat | undefined;
  readonly sizePx?: QrSizePx | undefined;
}

export interface QrService {
  render(request: QrRenderRequest): Promise<QrExport>;
}

export interface QrServiceOptions {
  readonly nowMs: () => number;
  readonly generate?: (input: QrGenerateInput) => Promise<QrGeneratedImage>;
  readonly cache?: QrCache | undefined;
}

function appendQrSource(baseUrl: string): string {
  const url = new URL(baseUrl);
  url.searchParams.set(qr.sourceParam, qr.sourceValue);
  return url.toString();
}

/** Profile URL encoded in the page-header QR code, carrying `?src=qr`. */
export function profileQrPayload(slug: string): string {
  return appendQrSource(`${site.urls.marketing}${routes.public.creator(slug)}`);
}

/** Stable short-link URL encoded in a web link's QR code with `?src=qr`. */
export function shortLinkQrPayload(code: string): string {
  return appendQrSource(
    `${site.urls.marketing}${routes.public.shortLink(code)}`,
  );
}

export function qrFilename(base: string, format: QrFormat): string {
  return `${base}.${format}`;
}

function cacheKey(payload: string, format: QrFormat, sizePx: number): string {
  return `${format}\u0000${String(sizePx)}\u0000${payload}`;
}

export function createQrService(options: QrServiceOptions): QrService {
  const generate = options.generate ?? generateQr;
  const cache =
    options.cache ??
    createQrCache({
      maxEntries: limits.qr.cacheEntries,
      ttlSeconds: limits.qr.cacheTtlSeconds,
      nowMs: options.nowMs,
    });

  return {
    async render(request) {
      const format = request.format ?? qr.defaultFormat;
      const sizePx = request.sizePx ?? qr.defaultSizePx;
      const key = cacheKey(request.payload, format, sizePx);
      let image = cache.get(key);
      if (image === undefined) {
        image = await generate({
          payload: request.payload,
          format,
          sizePx,
        });
        cache.set(key, image);
      }
      return {
        url: request.payload,
        format: image.format,
        sizePx: image.sizePx,
        widthPx: image.widthPx,
        heightPx: image.heightPx,
        contentType: image.contentType,
        filename: request.filename,
        byteLength: image.bytes.byteLength,
        dataBase64: image.bytes.toString("base64"),
      };
    },
  };
}
