# Shared renderer for creator pages and editor preview

**Status:** accepted (D230)

## Context

Creators need a preview that reflects their current local draft immediately. Public pages use Astro server rendering and follow a visitor performance budget. The original ticket dependency put the editor behind the public route even though the public route needs the Spec 6 content contract.

## Decision

Spec 6 owns a source-only `@saas/page-renderer` package with typed React components and scoped CSS. Zod schemas and inferred types stay in `@saas/api-contract`. Each host passes typed data, rendering context, and approved media references. Shared tokens stay in `@saas/ui`.

The authenticated dashboard renders its local working copy through the same package in a sandboxed iframe. The editor owns device controls, selection and focus, and disables visitor side effects. Spec 7 uses the package to render published snapshots on the server in Astro without React hydration.

## Consequences

The dependency runs from the content contract to the renderer and then to each host. The public host owns routes, published data, tracking and caching. Spec 6 can accept editing and preview independently. Compare the same content, viewport and time in both rendering contexts, and exercise visitor effects and editor controls separately. Package roots and source-only boundaries remain subject to `pnpm lint:boundaries`.

See [D230 and D236](../../.scratch/stack-reconciliation/decisions_H.md#spec-6-decisions) and the [Spec 6 implementation map](../../.scratch/spec-6-page-builder-and-blocks/spec.md).
