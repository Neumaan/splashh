import { describe, expect, it } from "vitest";

import { isUtilityState } from "../src/lib/utility";

describe("utility state input", () => {
  it.each(["success", "expired", "used", "error", "rateLimited"])(
    "accepts the supported %s result",
    (state) => {
      expect(isUtilityState(state)).toBe(true);
    },
  );

  it.each(["successful", "expired-link", "", "constructor", "__proto__"])(
    "rejects unsupported input %s",
    (state) => {
      expect(isUtilityState(state)).toBe(false);
    },
  );
});
