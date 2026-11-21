import { configureGlobal } from "fast-check";

/**
 * One place for the 200-case default (D43's property-test rule). Individual
 * properties do not set `numRuns`; `tests/setup/fast-check.test.ts` proves the
 * configured value rather than trusting the number written here.
 */
configureGlobal({ numRuns: 200 });
