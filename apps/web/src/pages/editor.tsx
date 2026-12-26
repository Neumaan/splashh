import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  safetyCheckPageDestinationsOutputSchema,
  safetyGetPageStatusOutputSchema,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { isValidTimeZone } from "@saas/i18n";
import { AlertBanner, EmptyState, Spinner } from "@saas/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { Link, useParams } from "react-router";

import { SESSION_QUERY_KEY, useSessionQuery } from "../components/auth-guard";
import { EditorWorkspace } from "../editor/editor-workspace";
import type { LinkSafetyPort } from "../editor/link-safety";
import type {
  RemoteDraftPort,
  RemoteLoadOutcome,
  RemoteSaveOutcome,
} from "../editor/remote-draft";
import {
  mapGetDraftOutcome,
  mapSaveDraftOutcome,
} from "../editor/remote-draft";
import type { LinkPreviewPort } from "../editor/link-preview";
import type { PublishReviewPort } from "../editor/publish-review";
import { apiClient, browserTimezone } from "../lib/client";
import { parseApiError } from "../lib/error-map";
import { useWebTranslator, type WebTranslator } from "../lib/i18n";
import { queryKeys } from "../lib/query-keys";

/**
 * Authenticated page editor route (`/pages/:pageId/edit`, T06.03, D231–D234):
 * requires connectivity to open, loads the owner-scoped page and confirmed
 * remote draft, seeds the creator display name once from the session account
 * name when it fits the limit, then mounts the local-first `EditorWorkspace`
 * with the remote-draft port and creator time zone.
 */

function readOnline(): boolean {
  try {
    return globalThis.navigator.onLine;
  } catch {
    return true;
  }
}

/**
 * Connectivity gate for opening the editor. Once opened, the workspace stays
 * mounted when the connection drops so a lock holder can keep editing locally.
 */
function useOnlineGate(): boolean {
  const [allowOpen, setAllowOpen] = useState(readOnline);
  useEffect(() => {
    if (allowOpen) return undefined;
    const handleOnline = (): void => setAllowOpen(true);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [allowOpen]);
  return allowOpen;
}

function seedDocument(accountName: string | undefined): PageDocumentV1Draft {
  const trimmed = accountName?.trim() ?? "";
  const fits =
    trimmed.length > 0 && trimmed.length <= limits.content.displayName;
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    profile: fits ? { displayName: trimmed } : {},
    blocks: [],
  };
}

function useInitialDraft(pageId: string | undefined, enabled: boolean) {
  const queryKey = queryKeys.pages.draft(pageId ?? "");
  return useQuery({
    queryKey,
    queryFn: async (): Promise<RemoteLoadOutcome> => {
      if (pageId === undefined) {
        return { status: "unavailable", reason: "not-configured" };
      }
      try {
        const output = await apiClient.pages.getDraft({ pageId });
        return mapGetDraftOutcome(output);
      } catch {
        return { status: "unavailable", reason: "read-failed" };
      }
    },
    enabled: enabled && pageId !== undefined,
    retry: false,
  });
}

function useRemotePort(pageId: string | undefined): RemoteDraftPort {
  return useMemo<RemoteDraftPort>(() => {
    const load = async (): Promise<RemoteLoadOutcome> => {
      if (pageId === undefined) {
        return { status: "unavailable", reason: "not-configured" };
      }
      try {
        const output = await apiClient.pages.getDraft({ pageId });
        return mapGetDraftOutcome(output);
      } catch {
        return { status: "unavailable", reason: "read-failed" };
      }
    };
    const save = async (input: {
      readonly document: PageDocumentV1Draft;
      readonly baseEtag?: string | undefined;
    }): Promise<RemoteSaveOutcome> => {
      if (pageId === undefined) {
        return { status: "unavailable", reason: "not-configured" };
      }
      try {
        const output = await apiClient.pages.saveDraft({
          pageId,
          document: input.document,
          ...(input.baseEtag === undefined ? {} : { baseEtag: input.baseEtag }),
        });
        return mapSaveDraftOutcome(output);
      } catch {
        return { status: "unavailable", reason: "request-failed" };
      }
    };
    const recheckSession = async (): Promise<boolean> => {
      try {
        const session = await apiClient.auth.session({});
        return session !== null;
      } catch {
        return false;
      }
    };
    return { load, save, recheckSession };
  }, [pageId]);
}

function useReviewPort(
  pageId: string | undefined,
): PublishReviewPort | undefined {
  const queryClient = useQueryClient();
  const translator = useWebTranslator();
  return useMemo<PublishReviewPort | undefined>(() => {
    if (pageId === undefined) {
      return undefined;
    }
    return {
      reviewPublish: async (document: PageDocumentV1Draft) => {
        try {
          const output = await apiClient.pages.reviewPublish({
            pageId,
            document,
          });
          return output.status === "ready"
            ? { status: "ready" }
            : { status: "blocked", issues: output.issues };
        } catch (error) {
          const parsed = parseApiError(error, translator);
          if (parsed.code === "UNAUTHENTICATED") {
            void queryClient.invalidateQueries({
              queryKey: SESSION_QUERY_KEY,
            });
          }
          return { status: "unavailable" } as const;
        }
      },
    };
  }, [pageId, queryClient, translator]);
}

function useLinkPreviewPort(): LinkPreviewPort {
  return useMemo<LinkPreviewPort>(
    () => ({
      preview: (input) => apiClient.links.preview(input),
    }),
    [],
  );
}

function useSafetyPort(pageId: string | undefined): LinkSafetyPort | undefined {
  return useMemo<LinkSafetyPort | undefined>(() => {
    if (pageId === undefined) {
      return undefined;
    }
    return {
      getPageStatus: async () => {
        const res = await apiClient.safety.getPageStatus({ pageId });
        const parsed = safetyGetPageStatusOutputSchema.safeParse(res);
        return parsed.success ? parsed.data.items : [];
      },
      checkDestinations: async (destinations) => {
        const res = await apiClient.safety.checkPageDestinations({
          pageId,
          destinations: [...destinations],
        });
        const parsed = safetyCheckPageDestinationsOutputSchema.safeParse(res);
        return parsed.success ? parsed.data.items : [];
      },
      submitAppeal: async (input) => {
        await apiClient.safety.submitAppeal({
          pageId,
          blockId: input.blockId ?? null,
          destination: input.destination,
          flagId: input.flagId,
          note: input.note,
        });
      },
    };
  }, [pageId]);
}

function resolveTimeZone(sessionZone: string): string {
  return isValidTimeZone(sessionZone) ? sessionZone : browserTimezone();
}

interface ResolvedInitialDraft {
  readonly initialDocument: PageDocumentV1Draft;
  readonly initialRemoteEtag: string | null | undefined;
  readonly initialRemoteDocument: PageDocumentV1Draft | undefined;
  readonly remoteUnavailable: boolean;
}

function resolveInitialDraft(
  accountName: string | undefined,
  outcome: RemoteLoadOutcome | undefined,
  failed: boolean,
): ResolvedInitialDraft {
  if (outcome?.status === "present") {
    return {
      initialDocument: outcome.document,
      initialRemoteEtag: outcome.etag,
      initialRemoteDocument: outcome.document,
      remoteUnavailable: false,
    };
  }
  const initialDocument = seedDocument(accountName);
  if (outcome?.status === "absent" && !failed) {
    return {
      initialDocument,
      initialRemoteEtag: null,
      initialRemoteDocument: undefined,
      remoteUnavailable: false,
    };
  }
  return {
    initialDocument,
    initialRemoteEtag: undefined,
    initialRemoteDocument: undefined,
    remoteUnavailable: true,
  };
}

function OfflineNotice({
  translator,
}: {
  readonly translator: WebTranslator;
}): ReactElement {
  return (
    <AlertBanner
      tone="warn"
      title={translator.format("editor.status.offlineOpenTitle")}
    >
      {translator.format("editor.status.offlineOpenDescription")}
    </AlertBanner>
  );
}

function LoadingState({
  translator,
}: {
  readonly translator: WebTranslator;
}): ReactElement {
  return (
    <div
      role="status"
      className="flex min-h-64 items-center justify-center gap-3 text-body text-muted"
    >
      <Spinner size="sm" label={translator.format("editor.loading")} />
      <span>{translator.format("editor.loading")}</span>
    </div>
  );
}

function NotFoundState({
  translator,
}: {
  readonly translator: WebTranslator;
}): ReactElement {
  return (
    <EmptyState
      title={translator.format("editor.notFoundTitle")}
      description={translator.format("editor.notFoundDescription")}
      action={
        <Link
          to={routes.app.pages()}
          className="text-body font-medium text-accent underline"
        >
          {translator.format("editor.backToPages")}
        </Link>
      }
    />
  );
}

interface PageRecord {
  readonly id: string;
  readonly title: string | null;
  readonly slug: string;
}

interface SessionData {
  readonly id: string;
  readonly name: string;
  readonly timezone: string;
}

interface EditorRouteProps {
  readonly translator: WebTranslator;
  readonly allowOpen: boolean;
  readonly pageId: string | undefined;
  readonly session: SessionData | null | undefined;
  readonly sessionPending: boolean;
  readonly pagesPending: boolean;
  readonly page: PageRecord | undefined;
  readonly draftPending: boolean;
  readonly draftOutcome: RemoteLoadOutcome | undefined;
  readonly draftFailed: boolean;
  readonly port: RemoteDraftPort;
  readonly linkPreviewPort: LinkPreviewPort;
  readonly reviewPort: PublishReviewPort | undefined;
  readonly safetyPort: LinkSafetyPort | undefined;
}

function EditorRoute(props: EditorRouteProps): ReactElement | null {
  const { translator, session, page } = props;
  if (!props.allowOpen) return <OfflineNotice translator={translator} />;
  const isLoading =
    props.sessionPending ||
    (session !== null && session !== undefined && props.pagesPending) ||
    (page !== undefined && props.draftPending);
  if (isLoading) return <LoadingState translator={translator} />;
  if (
    session === null ||
    session === undefined ||
    props.pageId === undefined ||
    page === undefined
  ) {
    return <NotFoundState translator={translator} />;
  }
  const resolved = resolveInitialDraft(
    session.name,
    props.draftOutcome,
    props.draftFailed,
  );
  return (
    <EditorWorkspace
      ownerId={session.id}
      pageId={page.id}
      pageTitle={page.title}
      pageSlug={page.slug}
      initialDocument={resolved.initialDocument}
      initialRemoteEtag={resolved.initialRemoteEtag}
      initialRemoteDocument={resolved.initialRemoteDocument}
      initialRemoteUnavailable={resolved.remoteUnavailable}
      port={props.port}
      linkPreviewPort={props.linkPreviewPort}
      reviewPort={props.reviewPort}
      safetyPort={props.safetyPort}
      timeZone={resolveTimeZone(session.timezone)}
    />
  );
}

/**
 * Authenticated page editor route (`/pages/:pageId/edit`).
 */
const MAX_PAGE_LOOKUP_BATCHES = 20;

export function EditorPage(): ReactElement {
  const translator = useWebTranslator();
  const allowOpen = useOnlineGate();
  const { pageId } = useParams<{ pageId: string }>();
  const sessionQuery = useSessionQuery();
  const session = sessionQuery.data ?? null;
  const pageQuery = useQuery({
    queryKey: ["pages", "findById", pageId ?? ""],
    queryFn: async (): Promise<PageRecord | null> => {
      if (pageId === undefined) return null;
      let cursor: string | undefined;
      for (let batch = 0; batch < MAX_PAGE_LOOKUP_BATCHES; batch += 1) {
        const result = await apiClient.pages.list(
          cursor === undefined ? {} : { cursor },
        );
        const match = result.pages.find((entry) => entry.id === pageId);
        if (match !== undefined) return match;
        if (result.nextCursor === null) return null;
        cursor = result.nextCursor;
      }
      return null;
    },
    enabled: allowOpen && session !== null && pageId !== undefined,
  });
  const page = pageQuery.data ?? undefined;
  const draftQuery = useInitialDraft(page?.id, allowOpen);
  const port = useRemotePort(page?.id);
  const linkPreviewPort = useLinkPreviewPort();
  const reviewPort = useReviewPort(page?.id);
  const safetyPort = useSafetyPort(page?.id);
  return (
    <EditorRoute
      translator={translator}
      allowOpen={allowOpen}
      pageId={pageId}
      session={session}
      sessionPending={sessionQuery.isPending}
      pagesPending={pageQuery.isPending}
      page={page}
      draftPending={draftQuery.isPending}
      draftOutcome={draftQuery.data}
      draftFailed={draftQuery.isError}
      port={port}
      linkPreviewPort={linkPreviewPort}
      reviewPort={reviewPort}
      safetyPort={safetyPort}
    />
  );
}
