#!/usr/bin/env node
/** The one-time, recorded smoke (D143): health, both roots and the www 301. */
import { site } from "@saas/config/site";

const checks = [
  { url: `${site.urls.api}/health`, status: 200 },
  { url: `${site.urls.marketing}/`, status: 200 },
  { url: `${site.urls.app}/`, status: 200 },
  { url: site.urls.www, status: 301 },
];

let failed = false;
for (const check of checks) {
  const response = await fetch(check.url, { redirect: "manual" }).catch(
    () => null,
  );
  const ok = response?.status === check.status;
  console.log(
    `${ok ? "PASS" : "FAIL"} ${check.url} -> ${response?.status ?? "no response"}`,
  );
  failed ||= !ok;
}
process.exit(failed ? 1 : 0);
