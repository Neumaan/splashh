/**
 * Behaviours under test — inbound signature and scrubber (D141, D153):
 *
 * - A Svix v1 signature over the raw bytes is accepted; a tampered body,
 *   wrong secret, stale timestamp or missing header is refused.
 * - Several `v1,` values are all tried in constant time.
 * - The scrubber removes emails, bearer tokens and provider secret prefixes
 *   from strings and nested objects, and redacts secret-named fields.
 */
import { createHmac } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  scrubSensitive,
  signSvixPayload,
  verifyDodoSignature,
  verifyResendSignature,
} from "../index";

const SECRET_KEY = Buffer.from("resend-test-webhook-key");
const SECRET = `whsec_${SECRET_KEY.toString("base64")}`;
const NOW_MS = 1_700_000_000_000;
const TIMESTAMP = String(NOW_MS / 1000);
const ID = "evt_test_123";
const BODY = Buffer.from('{"type":"email.sent","data":{"id":"em_1"}}', "utf8");

function sign(body: Buffer = BODY, key: Buffer = SECRET_KEY): string {
  const digest = createHmac("sha256", key)
    .update(Buffer.concat([Buffer.from(`${ID}.${TIMESTAMP}.`, "utf8"), body]))
    .digest("base64");
  return `v1,${digest}`;
}

const signed = () => ({
  id: ID,
  timestamp: TIMESTAMP,
  signature: sign(),
  rawBody: BODY,
  secret: SECRET,
  nowMs: NOW_MS,
});

describe("verifyResendSignature", () => {
  it("accepts a valid signature over the raw bytes", () => {
    expect(verifyResendSignature(signed())).toBe(true);
  });

  it("refuses a tampered body", () => {
    expect(
      verifyResendSignature({ ...signed(), rawBody: Buffer.from("{}") }),
    ).toBe(false);
  });

  it("refuses a wrong secret", () => {
    expect(verifyResendSignature({ ...signed(), secret: "other" })).toBe(false);
  });

  it("refuses a timestamp outside the five-minute window", () => {
    expect(
      verifyResendSignature({
        ...signed(),
        timestamp: String(NOW_MS / 1000 - 301),
      }),
    ).toBe(false);
  });

  it("accepts a timestamp just inside the window", () => {
    const timestamp = String(NOW_MS / 1000 - 299);
    const digest = createHmac("sha256", SECRET_KEY)
      .update(Buffer.from(`${ID}.${timestamp}.`))
      .update(BODY)
      .digest("base64");
    expect(
      verifyResendSignature({
        ...signed(),
        timestamp,
        signature: `v1,${digest}`,
      }),
    ).toBe(true);
  });

  it("honours a caller-supplied window", () => {
    const timestamp = String(NOW_MS / 1000 - 10);
    const digest = createHmac("sha256", SECRET_KEY)
      .update(Buffer.from(`${ID}.${timestamp}.`))
      .update(BODY)
      .digest("base64");
    expect(
      verifyResendSignature({
        ...signed(),
        timestamp,
        signature: `v1,${digest}`,
        windowSeconds: 5,
      }),
    ).toBe(false);
  });

  it("tries every v1 value", () => {
    const stale = createHmac("sha256", "wrong")
      .update(Buffer.from(`${ID}.${TIMESTAMP}.x`))
      .digest("base64");
    expect(
      verifyResendSignature({
        ...signed(),
        signature: `v1,${stale} ${sign()}`,
      }),
    ).toBe(true);
  });

  it.each(["v2,abc", "v1,", "garbage", "v1,not*base64"])(
    "refuses a malformed signature header %s",
    (signature) => {
      expect(verifyResendSignature({ ...signed(), signature })).toBe(false);
    },
  );

  it.each(["0", "-1", "1.5", "Infinity", ""])(
    "refuses the non-positive or non-integer timestamp %s",
    (timestamp) => {
      expect(verifyResendSignature({ ...signed(), timestamp })).toBe(false);
    },
  );

  it.each(["0", "-1", "1700000000.5"])(
    "refuses a correctly signed but invalid timestamp %s",
    (timestamp) => {
      const digest = createHmac("sha256", SECRET_KEY)
        .update(
          Buffer.from(`${ID}.${timestamp}.${BODY.toString("utf8")}`, "utf8"),
        )
        .digest("base64");
      expect(
        verifyResendSignature({
          ...signed(),
          timestamp,
          signature: `v1,${digest}`,
        }),
      ).toBe(false);
    },
  );

  it("signs a non-ASCII id as UTF-8 bytes", () => {
    const id = "événement";
    const digest = createHmac("sha256", SECRET_KEY)
      .update(Buffer.from(`${id}.${TIMESTAMP}.`, "utf8"))
      .update(BODY)
      .digest("base64");
    expect(
      verifyResendSignature({ ...signed(), id, signature: `v1,${digest}` }),
    ).toBe(true);
  });

  it("refuses a valid digest carried in a v2 header", () => {
    expect(
      verifyResendSignature({
        ...signed(),
        signature: `v2,${sign().slice(3)}`,
      }),
    ).toBe(false);
  });

  it("accepts a future timestamp exactly inside the window", () => {
    const timestamp = String(NOW_MS / 1000 + 300);
    const digest = createHmac("sha256", SECRET_KEY)
      .update(`${ID}.${timestamp}.`)
      .update(BODY)
      .digest("base64");
    expect(
      verifyResendSignature({
        ...signed(),
        timestamp,
        signature: `v1,${digest}`,
      }),
    ).toBe(true);
  });

  it("refuses a timestamp 301 seconds in the future", () => {
    const timestamp = String(NOW_MS / 1000 + 301);
    const digest = createHmac("sha256", SECRET_KEY)
      .update(`${ID}.${timestamp}.`)
      .update(BODY)
      .digest("base64");
    expect(
      verifyResendSignature({
        ...signed(),
        timestamp,
        signature: `v1,${digest}`,
      }),
    ).toBe(false);
  });

  it("signs the svix id as part of the payload", () => {
    expect(verifyResendSignature({ ...signed(), id: "evt_other" })).toBe(false);
  });

  it("refuses a candidate with a wrong-length digest", () => {
    const short = Buffer.from([1, 2, 3]).toString("base64");
    expect(
      verifyResendSignature({ ...signed(), signature: `v1,${short}` }),
    ).toBe(false);
  });

  it("refuses an encoded candidate containing padding in the middle", () => {
    expect(
      verifyResendSignature({
        ...signed(),
        signature: `v1,${sign().slice(4, 8)}=abc`,
      }),
    ).toBe(false);
  });

  it("uses the base64-decoded secret, never the literal whsec_ string", () => {
    const literal = createHmac("sha256", SECRET)
      .update(Buffer.concat([Buffer.from(`${ID}.${TIMESTAMP}.`, "utf8"), BODY]))
      .digest("base64");
    expect(
      verifyResendSignature({ ...signed(), signature: `v1,${literal}` }),
    ).toBe(false);
  });
});

describe("signSvixPayload", () => {
  it("produces a header verifyResendSignature accepts", () => {
    const signature = signSvixPayload({
      id: ID,
      timestamp: TIMESTAMP,
      rawBody: BODY,
      secret: SECRET,
    });
    expect(verifyResendSignature({ ...signed(), signature })).toBe(true);
  });
});

describe("verifyDodoSignature", () => {
  // The SDK owns the replay clock; freeze Date so the signed timestamp and the
  // verifier agree without consulting the real clock.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW_MS);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const key = Buffer.from("dodo-test-webhook-key");
  const secret = `whsec_${key.toString("base64")}`;
  const body = Buffer.from('{"type":"payment.succeeded"}', "utf8");

  function dodoHeaders(
    options: {
      id?: string;
      timestamp?: string;
      signingKey?: Buffer;
    } = {},
  ): Record<string, string> {
    const id = options.id ?? "evt_dodo_test";
    const timestamp = options.timestamp ?? TIMESTAMP;
    const digest = createHmac("sha256", options.signingKey ?? key)
      .update(Buffer.from(`${id}.${timestamp}.`, "utf8"))
      .update(body)
      .digest("base64");
    return {
      "webhook-id": id,
      "webhook-timestamp": timestamp,
      "webhook-signature": `v1,${digest}`,
    };
  }

  it("accepts a Standard Webhooks signature over the raw bytes", () => {
    expect(
      verifyDodoSignature({ rawBody: body, headers: dodoHeaders(), secret }),
    ).toBe(true);
  });

  it("refuses a wrong key and a tampered body", () => {
    expect(
      verifyDodoSignature({
        rawBody: body,
        headers: dodoHeaders({ signingKey: Buffer.from("wrong") }),
        secret,
      }),
    ).toBe(false);
    expect(
      verifyDodoSignature({
        rawBody: Buffer.from('{"type":"payment.failed"}', "utf8"),
        headers: dodoHeaders(),
        secret,
      }),
    ).toBe(false);
  });

  it("refuses a stale timestamp", () => {
    expect(
      verifyDodoSignature({
        rawBody: body,
        headers: dodoHeaders({
          timestamp: String(NOW_MS / 1000 - 400),
        }),
        secret,
      }),
    ).toBe(false);
  });

  it("refuses a missing header without throwing", () => {
    expect(verifyDodoSignature({ rawBody: body, headers: {}, secret })).toBe(
      false,
    );
  });
});

describe("scrubSensitive", () => {
  it("removes an email address from free text", () => {
    expect(scrubSensitive("contact asha@example.com now")).toBe(
      "contact [EMAIL] now",
    );
  });

  it("removes a bearer token and provider prefixes", () => {
    expect(
      scrubSensitive("Bearer abc.def sp1.aaa sk_live_123 re_456"),
    ).not.toContain("abc.def");
    expect(scrubSensitive("sk_live_123")).toBe("sk_[TOKEN]");
  });

  it("redacts secret-named fields in a nested object", () => {
    expect(
      scrubSensitive({
        password: "hunter2",
        nested: [{ authorization: "Bearer x", id: "em_1" }],
      }),
    ).toStrictEqual({
      password: "[REDACTED]",
      nested: [{ authorization: "[REDACTED]", id: "em_1" }],
    });
  });

  it("replaces an email with subdomain and plus addressing", () => {
    expect(scrubSensitive("asha+news@sub.example.co.uk")).toBe("[EMAIL]");
  });

  it("replaces a bearer token regardless of case", () => {
    expect(scrubSensitive("bearer abc.def ghi")).toBe("Bearer [TOKEN] ghi");
    expect(scrubSensitive("Bearer ")).toBe("Bearer ");
  });

  it.each([
    ["sp1.abc_def-123", "sp1.[TOKEN]"],
    ["sk_live_123_abc", "sk_[TOKEN]"],
    ["re_123_abc", "re_[TOKEN]"],
  ])("replaces the provider prefix in %s", (input, expected) => {
    expect(scrubSensitive(input)).toBe(expected);
  });

  it("leaves an unrelated prefix-like word unchanged", () => {
    expect(scrubSensitive("the token is fine")).toBe("the token is fine");
    expect(scrubSensitive("sp1 without a dot")).toBe("sp1 without a dot");
  });

  it("redacts secret fields inside arrays and keeps sibling values", () => {
    expect(
      scrubSensitive([{ token: "abc", id: "em_1" }, { password: "secret" }]),
    ).toStrictEqual([
      { token: "[REDACTED]", id: "em_1" },
      { password: "[REDACTED]" },
    ]);
  });

  it("leaves unrelated scalar values unchanged", () => {
    expect(scrubSensitive(42)).toBe(42);
    expect(scrubSensitive(null)).toBe(null);
    expect(scrubSensitive(true)).toBe(true);
  });
});
