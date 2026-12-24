import type { EmbedBlockHandoff } from "@saas/api-contract";

/**
 * React server markup for the public profile embed stand-in. It mirrors
 * `EmbedActivation.astro`'s server HTML exactly so the shared renderer's block
 * registry can render fail-closed provider states without hydration.
 */
interface Props {
  readonly handoff: EmbedBlockHandoff;
  readonly consentGranted: boolean;
  readonly title: string;
  readonly activationLabel: string;
  readonly providerLinkLabel: string;
}

export function EmbedActivationView({
  handoff,
  consentGranted,
  title,
  activationLabel,
  providerLinkLabel,
}: Props) {
  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4"
      role="group"
      aria-label={title}
      data-embed-activation=""
      data-provider={handoff.provider}
      data-kind={handoff.kind}
      data-embed-url={handoff.embedUrl}
      data-frame-origin={handoff.frameOrigin}
      data-embed-title={title}
      data-consent={consentGranted ? "granted" : "denied"}
    >
      <div
        className="flex min-h-target-public items-center justify-center rounded-sm border border-dashed border-line-strong bg-card-quiet p-6 text-center text-control text-muted"
        data-embed-placeholder=""
      >
        {title}
      </div>
      <button
        type="button"
        className="inline-flex min-h-target-public items-center justify-center rounded-pill bg-forest px-4 text-control font-semibold text-on-forest"
        data-embed-activate=""
      >
        {activationLabel}
      </button>
      <div data-embed-frame-mount="" />
      <a
        className="inline-flex min-h-target-public items-center self-start text-help font-medium text-forest underline underline-offset-2"
        href={handoff.canonicalUrl}
        data-embed-provider-link=""
      >
        {providerLinkLabel}
      </a>
    </div>
  );
}
