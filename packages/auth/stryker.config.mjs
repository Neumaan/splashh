import { strykerConfig } from "../../tools/stryker/base.mjs";

/** Spec 4 session, password, linking and role guards (D44, D185). */
export default strykerConfig({
  mutate: ["lib/**/*.ts"],
  high: 100,
  low: 100,
  break: 100,
});
