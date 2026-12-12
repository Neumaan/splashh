import type { LoggerOptions } from "pino";

/**
 * The only always-on channel on Free. The redaction list is fixed here and in
 * the scrubber (D135); every request line carries an id, route, status and
 * duration, never an IP, query string, body or free-text email.
 */
export const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  'req.headers["x-forwarded-for"]',
  'req.headers["cf-connecting-ip"]',
  'res.headers["set-cookie"]',
  "req.body.password",
  "req.body.token",
  "req.body.email",
  "req.body.secret",
  "req.body.authorization",
  "req.body.cookie",
  "req.headers.email",
  "req.headers.password",
  "req.headers.token",
  "req.headers.secret",
  "*.authorization",
  "*.cookie",
  "*.email",
  "*.password",
  "*.token",
  "*.secret",
];

export function loggerOptions(level: string): LoggerOptions {
  return {
    level,
    redact: { paths: REDACT_PATHS, censor: "[REDACTED]" },
  };
}
