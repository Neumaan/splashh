import { strykerConfig } from "../../tools/stryker/base.mjs";

/** One pure rule (isPreviewHost, D30), so a survivor is a token-issuance hole. */
export default strykerConfig({
  mutate: ["lib/**/*.ts"],
  high: 100,
  low: 100,
  break: 100,
});
