import { strykerConfig } from "../../tools/stryker/base.mjs";

/** The existing security gate is 90%. Do not lower it to pass a survivor. */
export default strykerConfig({
  mutate: ["lib/**/*.ts"],
  high: 95,
  low: 90,
  break: 90,
});
