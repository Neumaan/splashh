/**
 * Shared marketing action shapes (T05.09/T05.11/T05.12, D219, D226).
 *
 * Every marketing template takes links and closing bands as caller-supplied
 * props so destinations and copy stay owned by the page/fixture while the
 * shape is declared once.
 */

export interface MarketingAction {
  readonly label: string;
  readonly href: string;
}

export interface MarketingClosingCta {
  readonly headline: string;
  readonly summary: string;
  readonly cta: MarketingAction;
}
