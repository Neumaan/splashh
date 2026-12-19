/**
 * Social and contact link policy (D235). Named networks accept full web URLs
 * only on the network's own hosts; Website accepts any well-formed web URL;
 * Email and Phone are generated from explicit single-recipient/number input.
 * The api-contract validates destinations against these values; nothing here
 * is a provider API key or a replaceable deployment setting.
 */

export type SocialNetworkAddressKind = "email" | "phone" | "web";

export interface SocialNetworkPolicy {
  readonly kind: SocialNetworkAddressKind;
  /** Empty for Website, Email and Phone; hosts for a named network. */
  readonly hosts: readonly string[];
}

export const socialNetworkPolicy = {
  instagram: { kind: "web", hosts: ["instagram.com"] },
  youtube: { kind: "web", hosts: ["youtube.com", "youtu.be"] },
  tiktok: { kind: "web", hosts: ["tiktok.com"] },
  linkedin: { kind: "web", hosts: ["linkedin.com"] },
  x: { kind: "web", hosts: ["x.com", "twitter.com"] },
  facebook: { kind: "web", hosts: ["facebook.com", "fb.com"] },
  threads: { kind: "web", hosts: ["threads.net", "threads.com"] },
  github: { kind: "web", hosts: ["github.com"] },
  spotify: { kind: "web", hosts: ["spotify.com"] },
  website: { kind: "web", hosts: [] },
  email: { kind: "email", hosts: [] },
  phone: { kind: "phone", hosts: [] },
} as const satisfies Record<string, SocialNetworkPolicy>;

export type SocialNetworkName = keyof typeof socialNetworkPolicy;
