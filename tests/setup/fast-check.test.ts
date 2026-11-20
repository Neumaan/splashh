import { assert, nat, property } from "fast-check";
import { expect, it } from "vitest";

it("runs 200 cases for every property by default", () => {
  let runs = 0;
  assert(
    property(nat(), () => {
      runs += 1;
    }),
  );
  expect(runs).toBe(200);
});
