import { strykerConfig } from "../../tools/stryker/base.mjs";

/** Pure error contract; a survivor is a missing decision or failure-path test. */
export default strykerConfig({
  mutate: ["*.ts", "lib/**/*.ts", "!index.ts", "!**/*.test.ts"],
  high: 95,
  low: 90,
  break: 90,
});
