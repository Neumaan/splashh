import { expectTypeOf } from "expect-type";
import { describe, it } from "vitest";

import { isPreviewHost } from "../index";

describe("preview host types", () => {
  it("returns a plain boolean", () => {
    expectTypeOf(isPreviewHost("app.workers.dev")).toBeBoolean();
  });
});
