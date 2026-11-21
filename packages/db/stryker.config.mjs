import { strykerConfig } from "../../tools/stryker/base.mjs";

/** One small pure helper at M0, so the retry contract gates at 100%. */
export default strykerConfig({
  mutate: ["lib/**/*.ts"],
  high: 100,
  low: 100,
  break: 100,
});
