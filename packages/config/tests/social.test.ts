import { describe, expect, it } from "vitest";

import { socialNetworkPolicy, type SocialNetworkName } from "../social";

/**
 * D235: the twelve offered social/contact networks and the host policy that
 * shared destination validation reads. Expected names and hosts come from the
 * decision, never from running the code.
 */

const DECIDED_NETWORKS = [
  "instagram",
  "youtube",
  "tiktok",
  "linkedin",
  "x",
  "facebook",
  "threads",
  "github",
  "spotify",
  "website",
  "email",
  "phone",
] as const satisfies readonly SocialNetworkName[];

describe("social network policy — D235", () => {
  it("covers exactly the twelve decided networks", () => {
    expect(Object.keys(socialNetworkPolicy)).toEqual([...DECIDED_NETWORKS]);
  });

  it("maps each named network to its decided hosts", () => {
    expect(socialNetworkPolicy.instagram).toStrictEqual({
      kind: "web",
      hosts: ["instagram.com"],
    });
    expect(socialNetworkPolicy.youtube).toStrictEqual({
      kind: "web",
      hosts: ["youtube.com", "youtu.be"],
    });
    expect(socialNetworkPolicy.tiktok).toStrictEqual({
      kind: "web",
      hosts: ["tiktok.com"],
    });
    expect(socialNetworkPolicy.linkedin).toStrictEqual({
      kind: "web",
      hosts: ["linkedin.com"],
    });
    expect(socialNetworkPolicy.x).toStrictEqual({
      kind: "web",
      hosts: ["x.com", "twitter.com"],
    });
    expect(socialNetworkPolicy.facebook).toStrictEqual({
      kind: "web",
      hosts: ["facebook.com", "fb.com"],
    });
    expect(socialNetworkPolicy.threads).toStrictEqual({
      kind: "web",
      hosts: ["threads.net", "threads.com"],
    });
    expect(socialNetworkPolicy.github).toStrictEqual({
      kind: "web",
      hosts: ["github.com"],
    });
    expect(socialNetworkPolicy.spotify).toStrictEqual({
      kind: "web",
      hosts: ["spotify.com"],
    });
  });

  it("keeps Website web-only and Email/Phone address-only", () => {
    expect(socialNetworkPolicy.website).toStrictEqual({
      kind: "web",
      hosts: [],
    });
    expect(socialNetworkPolicy.email).toStrictEqual({
      kind: "email",
      hosts: [],
    });
    expect(socialNetworkPolicy.phone).toStrictEqual({
      kind: "phone",
      hosts: [],
    });
  });

  it("keeps every host lowercase, bare and non-empty for named networks", () => {
    for (const [network, policy] of Object.entries(socialNetworkPolicy)) {
      for (const host of policy.hosts) {
        expect(host).toBe(host.toLowerCase());
        expect(host).toMatch(/^[a-z0-9.-]+\.[a-z]{2,}$/u);
        expect(host).not.toContain("/");
        expect(host).not.toContain("*");
        expect(host).not.toContain("://");
      }
      if (network === "website" || network === "email" || network === "phone") {
        expect(policy.hosts).toEqual([]);
      } else {
        expect(policy.kind).toBe("web");
        expect(policy.hosts.length).toBeGreaterThan(0);
      }
    }
  });
});
