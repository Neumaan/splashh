// A relative path bypasses the package exports map; dependency-cruiser is the
// second boundary layer that has to catch it.
import { secret } from "../../../packages/sample/lib/impl";

export const value = secret;
