import ky from "ky";

import { HTTP_STATUS } from "./status";

const SAFE_FETCH_TIMEOUT_MS = 8000;
const SAFE_FETCH_RETRIES = 2;
const RETRYABLE_STATUS_CODES = [
  HTTP_STATUS.requestTimeout,
  HTTP_STATUS.tooManyRequests,
  HTTP_STATUS.internalServerError,
  HTTP_STATUS.badGateway,
  HTTP_STATUS.serviceUnavailable,
  HTTP_STATUS.gatewayTimeout,
];

/**
 * Outbound HTTP for trusted services (Resend, Dodo, R2). One configured
 * instance, so no call site can quietly opt out of the timeout or retry policy.
 *
 * User-supplied URLs never use this: they go through `fetchUserUrl` in
 * `@saas/security`, which owns redirects and DNS pinning.
 */
export const safeFetch = ky.create({
  timeout: SAFE_FETCH_TIMEOUT_MS,
  // ky retries GET/HEAD by default. Restrict it to GET: a retried POST is a
  // double charge, and every write must carry an idempotency key instead.
  retry: {
    limit: SAFE_FETCH_RETRIES,
    methods: ["get"],
    statusCodes: RETRYABLE_STATUS_CODES,
  },
});
