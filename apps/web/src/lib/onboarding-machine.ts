import type { OnboardingStep } from "@saas/api-contract";
import { assign, setup } from "xstate";

export { ONBOARDING_STEPS } from "./onboarding-steps";

export interface OnboardingContext {
  readonly step: OnboardingStep;
  readonly claimedSlug: string | null;
  /** The page the slug step claimed, so the theme step can write its draft. */
  readonly claimedPageId: string | null;
}

export type OnboardingEvent =
  | { readonly type: "HYDRATE"; readonly step: OnboardingStep }
  | {
      readonly type: "CLAIM_SLUG";
      readonly slug: string;
      readonly pageId: string;
    }
  | { readonly type: "ADVANCE"; readonly next: OnboardingStep }
  | { readonly type: "SKIP"; readonly next: OnboardingStep };

function typedContext(): OnboardingContext {
  return { step: "slug", claimedSlug: null, claimedPageId: null };
}

function typedEvent(): OnboardingEvent {
  return { type: "HYDRATE", step: "slug" };
}

/**
 * 5-step XState onboarding machine (ACC-03, D199): account -> slug -> theme ->
 * links -> publish -> completed. Hydrates from Postgres `user.onboardingStep`
 * so leaving and returning resumes seamlessly on any device.
 */
export const onboardingMachine = setup({
  types: {
    context: typedContext(),
    events: typedEvent(),
  },
  actions: {
    hydrateStep: assign({
      step: ({ event }) => (event.type === "HYDRATE" ? event.step : "slug"),
    }),
    recordSlug: assign({
      step: () => "theme" as const,
      claimedSlug: ({ event }) =>
        event.type === "CLAIM_SLUG" ? event.slug : null,
      claimedPageId: ({ event }) =>
        event.type === "CLAIM_SLUG" ? event.pageId : null,
    }),
    moveNext: assign({
      step: ({ event }) =>
        event.type === "ADVANCE" || event.type === "SKIP"
          ? event.next
          : "completed",
    }),
  },
}).createMachine({
  id: "onboarding",
  initial: "slug",
  context: {
    step: "slug",
    claimedSlug: null,
    claimedPageId: null,
  },
  on: {
    HYDRATE: [
      {
        target: ".account",
        guard: ({ event }) => event.step === "account",
        actions: "hydrateStep",
      },
      {
        target: ".slug",
        guard: ({ event }) => event.step === "slug",
        actions: "hydrateStep",
      },
      {
        target: ".theme",
        guard: ({ event }) => event.step === "theme",
        actions: "hydrateStep",
      },
      {
        target: ".links",
        guard: ({ event }) => event.step === "links",
        actions: "hydrateStep",
      },
      {
        target: ".publish",
        guard: ({ event }) => event.step === "publish",
        actions: "hydrateStep",
      },
      { target: ".completed", actions: "hydrateStep" },
    ],
  },
  states: {
    account: {
      on: { ADVANCE: { target: "slug", actions: "moveNext" } },
    },
    slug: {
      on: { CLAIM_SLUG: { target: "theme", actions: "recordSlug" } },
    },
    theme: {
      on: {
        ADVANCE: { target: "links", actions: "moveNext" },
        SKIP: { target: "links", actions: "moveNext" },
      },
    },
    links: {
      on: {
        ADVANCE: { target: "publish", actions: "moveNext" },
        SKIP: { target: "publish", actions: "moveNext" },
      },
    },
    publish: {
      on: { ADVANCE: { target: "completed", actions: "moveNext" } },
    },
    completed: {
      type: "final",
    },
  },
});
