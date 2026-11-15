/**
 * The HTTP statuses this repo actually emits or retries. Named once, so the
 * error classes, the SQLSTATE map and the outbound client cannot drift.
 */
export const HTTP_STATUS = {
  badRequest: 400,
  notFound: 404,
  requestTimeout: 408,
  conflict: 409,
  tooManyRequests: 429,
  internalServerError: 500,
  badGateway: 502,
  serviceUnavailable: 503,
  gatewayTimeout: 504,
} as const;
