import { isIP } from "node:net";

import {
  array,
  assert,
  asyncProperty,
  constantFrom,
  integer,
  property,
  string,
  tuple,
} from "fast-check";
import { describe, expect, it } from "vitest";

import {
  SsrfError,
  assertSafeUrl,
  fetchUserUrl,
  isPublicAddress,
} from "../index";

const RUNS = 200;
const octet = integer({ min: 0, max: 255 });
const privateIpv4 = tuple(octet, octet, octet).map(
  ([b, c, d]) => `10.${String(b)}.${String(c)}.${String(d)}`,
);
const publicIpv4 = tuple(octet, octet, octet).map(
  ([b, c, d]) => `11.${String(b)}.${String(c)}.${String(d)}`,
);
const linkLocalIpv6 = integer({ min: 0, max: 0xffff }).map(
  (value) => `fe80::${value.toString(16)}`,
);
const publicIpv6 = integer({ min: 0, max: 0xffff }).map(
  (value) => `2606:4700:4700::${value.toString(16)}`,
);
const domain = tuple(
  array(constantFrom("a", "b", "c", "d"), {
    minLength: 1,
    maxLength: 8,
  }).map((chars) => chars.join("")),
  constantFrom("com", "net", "org", "io", "dev"),
).map(([label, tld]) => `${label}.${tld}`);
const nonDefaultPort = integer({ min: 1, max: 65_535 }).filter(
  (port) => port !== 443,
);

function reasonFor(run: () => void): string {
  try {
    run();
  } catch (error) {
    if (error instanceof SsrfError) {
      return error.reason;
    }
    throw error;
  }
  throw new Error("Expected SsrfError");
}

describe("SSRF properties", () => {
  it("rejects every string that is not a valid IP literal", () => {
    assert(
      property(string(), (address) => {
        if (isIP(address) !== 0) {
          return true;
        }
        expect(isPublicAddress(address)).toBe(false);
        return true;
      }),
      { numRuns: RUNS },
    );
  });

  it("never treats a private IPv4 answer as public", () => {
    assert(
      property(privateIpv4, (address) => {
        expect(isPublicAddress(address)).toBe(false);
      }),
      { numRuns: RUNS },
    );
  });

  it("keeps a public IPv4 range public", () => {
    assert(
      property(publicIpv4, (address) => {
        expect(isPublicAddress(address)).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });

  it("never treats link-local IPv6 as public", () => {
    assert(
      property(linkLocalIpv6, (address) => {
        expect(isPublicAddress(address)).toBe(false);
      }),
      { numRuns: RUNS },
    );
  });

  it("keeps a public IPv6 range public", () => {
    assert(
      property(publicIpv6, (address) => {
        expect(isPublicAddress(address)).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });

  it("rejects every http URL before DNS", () => {
    assert(
      property(domain, (host) => {
        expect(reasonFor(() => assertSafeUrl(new URL(`http://${host}/`)))).toBe(
          "protocol-not-allowed",
        );
      }),
      { numRuns: RUNS },
    );
  });

  it("rejects every non-default https port", () => {
    assert(
      property(nonDefaultPort, (port) => {
        expect(
          reasonFor(() =>
            assertSafeUrl(new URL(`https://example.com:${String(port)}/`)),
          ),
        ).toBe("port-not-allowed");
      }),
      { numRuns: RUNS },
    );
  });

  it("accepts an https hostname and leaves DNS to the resolver", () => {
    assert(
      property(domain, (host) => {
        expect(() => assertSafeUrl(new URL(`https://${host}/`))).not.toThrow();
      }),
      { numRuns: RUNS },
    );
  });

  it("rejects every non-URL string before any network work", async () => {
    await assert(
      asyncProperty(string({ maxLength: 40 }), async (input) => {
        if (URL.canParse(input)) {
          return;
        }

        await expect(fetchUserUrl(input)).rejects.toMatchObject({
          reason: "invalid-url",
        });
      }),
      { numRuns: RUNS },
    );
  });
});
