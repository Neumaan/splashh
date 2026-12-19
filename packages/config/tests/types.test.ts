import { expectTypeOf } from "expect-type";
import { describe, it } from "vitest";

import { defaults } from "../defaults";
import { limits } from "../limits";
import { plans, type PlanId } from "../plans";
import { routes, validateSlug, type SlugValidation } from "../routes";
import { site } from "../site";
import { socialNetworkPolicy, type SocialNetworkName } from "../social";

/** D48: a widened public signature must fail compilation, not wait for a test. */
describe("config types", () => {
  it("keeps the product name and plan id as closed literals", () => {
    expectTypeOf(site.name).toEqualTypeOf<"Splashh">();
    expectTypeOf<PlanId>().toEqualTypeOf<"pro">();
    expectTypeOf(plans.pro.id).toEqualTypeOf<"pro">();
  });

  it("keeps route builders typed by their input", () => {
    expectTypeOf(routes.public.creator).toEqualTypeOf<
      (slug: string) => string
    >();
    expectTypeOf(validateSlug("asha")).toEqualTypeOf<SlugValidation>();
  });

  it("keeps the PWA display mode and paths as literals", () => {
    expectTypeOf(site.pwa.display).toEqualTypeOf<"standalone">();
    expectTypeOf(
      site.pwa.manifestPath,
    ).toEqualTypeOf<"/manifest.webmanifest">();
  });

  it("keeps the memory store and lifetime retention as literals", () => {
    expectTypeOf(limits.rate.redirect.store).toEqualTypeOf<"memory">();
    expectTypeOf(defaults.analyticsRetentionDays).toEqualTypeOf<null>();
  });

  it("keeps the social network names and address kinds closed", () => {
    expectTypeOf<SocialNetworkName>().toEqualTypeOf<
      | "instagram"
      | "youtube"
      | "tiktok"
      | "linkedin"
      | "x"
      | "facebook"
      | "threads"
      | "github"
      | "spotify"
      | "website"
      | "email"
      | "phone"
    >();
    expectTypeOf(socialNetworkPolicy.email.kind).toEqualTypeOf<"email">();
    expectTypeOf(socialNetworkPolicy.phone.kind).toEqualTypeOf<"phone">();
    expectTypeOf(socialNetworkPolicy.website.kind).toEqualTypeOf<"web">();
  });
});
