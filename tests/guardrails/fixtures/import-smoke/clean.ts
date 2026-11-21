import { site } from "@saas/config/site";
import { AppError } from "@saas/errors";
import { fetchUserUrl } from "@saas/security";

export const name = site.name;
export const error = new AppError("INTERNAL");
export const fetcher = fetchUserUrl;
