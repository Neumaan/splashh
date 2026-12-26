import { expectTypeOf } from "expect-type";
import { describe, it } from "vitest";

import {
  isPublicAddress,
  type GuardedResponse,
  type SsrfError,
  type SsrfReason,
  type UserUrlChainInspection,
  type assertSafeUrl,
  type fetchUserUrl,
  type inspectUserUrlChain,
} from "../index";

describe("security types", () => {
  it("keeps the SSRF reason union closed", () => {
    expectTypeOf<SsrfReason>().toEqualTypeOf<
      | "invalid-url"
      | "protocol-not-allowed"
      | "credentials-not-allowed"
      | "port-not-allowed"
      | "blocked-address"
      | "dns-failed"
      | "redirect-without-location"
      | "too-many-redirects"
      | "response-too-large"
      | "timeout"
      | "request-failed"
    >();
  });

  it("keeps the guarded response exact", () => {
    expectTypeOf<GuardedResponse>().toEqualTypeOf<{
      readonly url: URL;
      readonly status: number;
      readonly contentType: string | null;
      readonly body: Uint8Array;
    }>();
  });

  it("keeps the guard signatures honest", () => {
    expectTypeOf<ReturnType<typeof fetchUserUrl>>().toEqualTypeOf<
      Promise<GuardedResponse>
    >();
    expectTypeOf<ReturnType<typeof inspectUserUrlChain>>().toEqualTypeOf<
      Promise<UserUrlChainInspection>
    >();
    expectTypeOf<UserUrlChainInspection>().toEqualTypeOf<
      | {
          readonly complete: true;
          readonly submittedUrl: URL;
          readonly finalUrl: URL;
          readonly observedUrls: readonly URL[];
          readonly response: GuardedResponse;
        }
      | {
          readonly complete: false;
          readonly observedUrls: readonly URL[];
          readonly error: SsrfError;
        }
    >();
    expectTypeOf<ReturnType<typeof assertSafeUrl>>().toEqualTypeOf<void>();
    expectTypeOf(isPublicAddress("127.0.0.1")).toBeBoolean();
  });
});
