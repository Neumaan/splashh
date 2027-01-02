import type {
  BlockDraft,
  BlockType,
  PageDocumentV1Draft,
  PublishReviewIssue,
  PublishReviewIssueKind,
} from "@saas/api-contract";
import { Button, Card, CardContent, StatusChip } from "@saas/ui";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from "react";

import { useWebTranslator, type WebTranslator } from "../lib/i18n";
import type { WebMessageKey } from "../lib/i18n";
import { getBlockRegistryEntry, isRegisteredBlockType } from "./block-registry";
import { evaluateDocumentPublishReadiness } from "./content-blocks";
import {
  mergeReviewIssues,
  reviewIssueKey,
  type PublishReviewPort,
} from "./publish-review";
import type { PendingInputEntry } from "./working-copy";

/**
 * The validate-and-review surface (T06.12, D231–D233, D237–D238): creators see
 * every field-level readiness issue — structural, incomplete input,
 * destinations, schedules, asset readiness from the server, and their own
 * saved invalid input — linked to the field it belongs to, and can run the
 * shared server readiness check before handing content to the real Publish
 * workflow. Unresolved divergence pauses it (D231) and pending invalid input
 * always blocks (D232). No copy is hardcoded: every string comes from the
 * `editor.review` catalog.
 */

export interface PublishReviewPanelProps {
  readonly document: PageDocumentV1Draft;
  readonly pending: readonly PendingInputEntry[];
  readonly conflict: boolean;
  readonly isOnline: boolean;
  readonly reviewPort?: PublishReviewPort | undefined;
  readonly onGoToField: (blockId: string) => void;
  readonly onAnnounce: (message: string) => void;
}

type ServerCheckStatus =
  "idle" | "running" | "ready" | "blocked" | "unavailable";

/**
 * The page-level theme fields the font review issues carry (T08.03), mapped
 * to their design-panel control labels.
 */
const THEME_FIELD_LABELS: Record<string, WebMessageKey> = {
  "theme.light.typography.headingFont": "editor.theme.controlHeadingFont",
  "theme.dark.typography.headingFont": "editor.theme.controlHeadingFont",
  "theme.light.typography.bodyFont": "editor.theme.controlBodyFont",
  "theme.dark.typography.bodyFont": "editor.theme.controlBodyFont",
  "theme.light.typography.headingFontAssetId":
    "editor.theme.controlHeadingFont",
  "theme.dark.typography.headingFontAssetId": "editor.theme.controlHeadingFont",
  "theme.light.typography.bodyFontAssetId": "editor.theme.controlBodyFont",
  "theme.dark.typography.bodyFontAssetId": "editor.theme.controlBodyFont",
};

/** The field label key for a review issue, where one exists in the catalog. */
function fieldLabelKey(
  blockType: BlockType | null,
  field: string,
): WebMessageKey | undefined {
  if (field === "visibility.startsAt") {
    return "editor.review.fieldStartsAt";
  }
  if (field === "visibility.endsAt") {
    return "editor.review.fieldEndsAt";
  }
  if (blockType === null) {
    if (field === "profile.displayName")
      return "editor.profile.displayNameLabel";
    if (field === "profile.bio") return "editor.profile.bioLabel";
    if (field === "profile.avatarAssetId") return "editor.profile.avatarLabel";
    if (field.startsWith("profile.links.")) return "editor.profile.linksTitle";
    const themeLabel = THEME_FIELD_LABELS[field];
    if (themeLabel !== undefined) {
      return themeLabel;
    }
    if (field.startsWith("theme.")) return "editor.theme.fontsLabel";
    return undefined;
  }
  const keys: Record<string, WebMessageKey> = {
    "data.title": "editor.inspector.linkTitleLabel",
    "data.destination":
      blockType === "image"
        ? "editor.content.image.destinationLabel"
        : "editor.inspector.workspaceLinkDestinationLabel",
    "data.thumbnailAssetId": "editor.inspector.linkThumbnailAssetIdLabel",
    "data.text": "editor.inspector.headerTextLabel",
    "data.nodes": "editor.inspector.textBodyLabel",
    "data.assetId": "editor.inspector.imageAssetIdLabel",
    "data.alt": "editor.inspector.imageAltLabel",
    "data.caption": "editor.inspector.imageCaptionLabel",
    "data.items": "editor.inspector.socialFieldLabel",
    "data.url":
      blockType === "video"
        ? "editor.inspector.videoUrlLabel"
        : "editor.inspector.musicUrlLabel",
  };
  return keys[field];
}

function kindMessageKey(kind: PublishReviewIssueKind): WebMessageKey {
  const keys: Record<PublishReviewIssueKind, WebMessageKey> = {
    structural: "editor.review.kind.structural",
    "incomplete-input": "editor.review.kind.incompleteInput",
    destination: "editor.review.kind.destination",
    asset: "editor.review.kind.asset",
    schedule: "editor.review.kind.schedule",
    "pending-input": "editor.review.kind.pendingInput",
    font: "editor.review.kind.font",
  };
  return keys[kind];
}

function issueReasonMessageKey(issue: PublishReviewIssue): WebMessageKey {
  if (issue.reason === "destination_safety.blocked") {
    return "editor.review.destinationBlocked";
  }
  if (issue.reason === "destination_safety.insecure") {
    return "editor.review.destinationInsecure";
  }
  if (issue.reason === "destination_safety.unverified") {
    return "editor.review.destinationUnverified";
  }
  if (issue.reason === "font_delivery.family_pending") {
    return "editor.review.reasonFontDeliveryPending";
  }
  if (issue.reason === "font_delivery.uploaded") {
    return "editor.review.reasonFontDeliveryUploaded";
  }
  if (issue.reason === "font_budget.exceeded") {
    return "editor.review.reasonFontBudget";
  }
  return kindMessageKey(issue.kind);
}

interface ReviewRow {
  readonly issue: PublishReviewIssue;
  readonly blockType: BlockType | null;
  readonly whereLabel: string;
  readonly fieldLabel: string | null;
  readonly kindLabel: string;
  readonly navigable: boolean;
}

/** Every block of the document, including section children (T08.06). */
function documentBlocksOf(
  document: PageDocumentV1Draft,
): readonly BlockDraft[] {
  const blocks: BlockDraft[] = [];
  for (const item of document.blocks ?? []) {
    if (item.type === "section") {
      blocks.push(...(item.blocks ?? []));
    } else {
      blocks.push(item);
    }
  }
  return blocks;
}

function buildReviewRows(
  issues: readonly PublishReviewIssue[],
  document: PageDocumentV1Draft,
  translator: WebTranslator,
): readonly ReviewRow[] {
  const blocks = documentBlocksOf(document);
  return issues.map((issue) => {
    const block =
      issue.blockId === null
        ? undefined
        : blocks.find((entry) => entry.id === issue.blockId);
    const blockType: BlockType | null = block?.type ?? null;
    let whereLabel: string;
    if (blockType !== null && isRegisteredBlockType(blockType)) {
      whereLabel = translator.format(getBlockRegistryEntry(blockType).labelKey);
    } else if (
      issue.field === "profile" ||
      issue.field.startsWith("profile.")
    ) {
      whereLabel = translator.format("editor.review.whereProfile");
    } else {
      whereLabel = translator.format("editor.review.whereDocument");
    }
    const labelKey = fieldLabelKey(blockType, issue.field);
    return {
      issue,
      blockType,
      whereLabel,
      fieldLabel: labelKey === undefined ? null : translator.format(labelKey),
      kindLabel: translator.format(issueReasonMessageKey(issue)),
      navigable: block !== undefined,
    };
  });
}

interface IssueRowProps {
  readonly row: ReviewRow;
  readonly onGoToField: (blockId: string) => void;
}

function IssueRow({ row, onGoToField }: IssueRowProps): ReactElement {
  const translator = useWebTranslator();
  const blockId = row.issue.blockId;
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1">
      <span className="text-body font-medium">{row.whereLabel}</span>
      {row.fieldLabel !== null ? (
        <span className="text-body text-muted">{row.fieldLabel}</span>
      ) : null}
      <span className="min-w-0 flex-1 text-body text-muted">
        {row.kindLabel}
      </span>
      {row.navigable && blockId !== null ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onGoToField(blockId)}
        >
          {translator.format("editor.review.goToField")}
        </Button>
      ) : null}
    </li>
  );
}

interface ServerCheckState {
  readonly status: ServerCheckStatus;
  readonly issues: readonly PublishReviewIssue[];
}

const SERVER_CHECK_IDLE: ServerCheckState = {
  status: "idle",
  issues: [],
};

interface ServerCheckInput {
  readonly reviewPort: PublishReviewPort | undefined;
  readonly conflict: boolean;
  readonly isOnline: boolean;
  readonly document: PageDocumentV1Draft;
  readonly pendingCount: number;
  readonly translator: WebTranslator;
  readonly onAnnounce: (message: string) => void;
}

interface ServerCheckApplyResult {
  readonly nextState: ServerCheckState;
  readonly announcement: string;
}

function readyMessageKey(
  pendingCount: number,
  whenPassed: WebMessageKey,
  whenPassedWithPending: WebMessageKey,
): WebMessageKey {
  return pendingCount > 0 ? whenPassedWithPending : whenPassed;
}

function resolveServerOutcome(
  outcome: Awaited<ReturnType<PublishReviewPort["reviewPublish"]>>,
  pendingCount: number,
  translator: WebTranslator,
): ServerCheckApplyResult {
  if (outcome.status === "ready") {
    return {
      nextState: { status: "ready", issues: [] },
      announcement: translator.format(
        readyMessageKey(
          pendingCount,
          "editor.review.announced.passed",
          "editor.review.announced.passedWithPending",
        ),
      ),
    };
  }
  if (outcome.status === "blocked") {
    return {
      nextState: { status: "blocked", issues: outcome.issues },
      announcement: translator.format("editor.review.announced.issues", {
        count: outcome.issues.length,
      }),
    };
  }
  return {
    nextState: { status: "unavailable", issues: [] },
    announcement: translator.format("editor.review.announced.unavailable"),
  };
}

function useServerCheck(input: ServerCheckInput): {
  readonly serverCheck: ServerCheckState;
  readonly run: () => void;
} {
  const {
    reviewPort,
    conflict,
    isOnline,
    document,
    pendingCount,
    translator,
    onAnnounce,
  } = input;
  const [serverCheck, setServerCheck] =
    useState<ServerCheckState>(SERVER_CHECK_IDLE);
  const requestIdRef = useRef(0);
  const previousDocumentRef = useRef(document);

  // Invalidate any in-flight or prior server verdict whenever the draft changes
  // or a revision conflict appears so stale verdicts never show or announce.
  useEffect(() => {
    if (previousDocumentRef.current !== document || conflict) {
      previousDocumentRef.current = document;
      requestIdRef.current += 1;
      setServerCheck(SERVER_CHECK_IDLE);
    }
  }, [document, conflict]);

  const run = useCallback(async (): Promise<void> => {
    if (reviewPort === undefined || conflict || !isOnline) {
      return;
    }
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setServerCheck({ status: "running", issues: [] });
    let outcome: Awaited<ReturnType<PublishReviewPort["reviewPublish"]>>;
    try {
      outcome = await reviewPort.reviewPublish(document);
    } catch {
      outcome = { status: "unavailable" };
    }
    if (requestIdRef.current !== requestId) {
      return;
    }
    const resolved = resolveServerOutcome(outcome, pendingCount, translator);
    setServerCheck(resolved.nextState);
    onAnnounce(resolved.announcement);
  }, [
    reviewPort,
    conflict,
    isOnline,
    document,
    pendingCount,
    translator,
    onAnnounce,
  ]);
  return { serverCheck, run: () => void run() };
}

interface SummaryProps {
  readonly translator: WebTranslator;
  readonly conflict: boolean;
  readonly serverUnavailable: boolean;
  readonly issueCount: number;
  readonly expanded: boolean;
  readonly hasRows: boolean;
  readonly detailsId: string;
  readonly onToggleExpanded: () => void;
}

function ReviewSummary(props: SummaryProps): ReactElement {
  const { translator, conflict, serverUnavailable, issueCount } = props;
  const isReady = !conflict && !serverUnavailable && issueCount === 0;
  const summary = conflict
    ? translator.format("editor.review.pausedConflict")
    : issueCount > 0
      ? translator.format("editor.review.summary.issues", {
          count: issueCount,
        })
      : serverUnavailable
        ? translator.format("editor.review.serverCheckUnavailable")
        : translator.format("editor.review.summary.ready");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="text-heading font-semibold">
        {translator.format("editor.review.title")}
      </h2>
      <StatusChip tone={isReady ? "good" : "warn"} label={summary} />
      <span className="flex-1" />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        aria-expanded={props.expanded}
        aria-controls={
          props.expanded && props.hasRows ? props.detailsId : undefined
        }
        onClick={props.onToggleExpanded}
      >
        {props.expanded
          ? translator.format("editor.review.hideDetails")
          : translator.format("editor.review.showDetails")}
      </Button>
    </div>
  );
}

interface ServerCheckProps {
  readonly translator: WebTranslator;
  readonly serverCheck: ServerCheckState;
  readonly pendingCount: number;
  readonly conflict: boolean;
  readonly isOnline: boolean;
  readonly canRun: boolean;
  readonly onRun: () => void;
}

function serverCheckStatusText(
  translator: WebTranslator,
  serverCheck: ServerCheckState,
  pendingCount: number,
  conflict: boolean,
  isOnline: boolean,
): string | null {
  if (conflict) {
    return null;
  }
  switch (serverCheck.status) {
    case "ready":
      return translator.format(
        readyMessageKey(
          pendingCount,
          "editor.review.serverCheckPassed",
          "editor.review.serverCheckPassedWithPending",
        ),
      );
    case "blocked":
      return translator.format("editor.review.serverCheckIssues", {
        count: serverCheck.issues.length,
      });
    case "unavailable":
      return translator.format("editor.review.serverCheckUnavailable");
    case "running":
      return null;
    default:
      return isOnline
        ? null
        : translator.format("editor.review.serverCheckOffline");
  }
}

function ServerCheckControls(props: ServerCheckProps): ReactElement {
  const { translator, serverCheck, pendingCount, conflict, isOnline } = props;
  const label =
    serverCheck.status === "running"
      ? translator.format("editor.review.serverCheckRunning")
      : translator.format("editor.review.serverCheck");
  const statusText = serverCheckStatusText(
    translator,
    serverCheck,
    pendingCount,
    conflict,
    isOnline,
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={!props.canRun}
        onClick={props.onRun}
      >
        {label}
      </Button>
      {statusText !== null ? (
        <span className="text-help text-muted">{statusText}</span>
      ) : null}
    </div>
  );
}

interface IssueListProps {
  readonly id: string;
  readonly rows: readonly ReviewRow[];
  readonly onGoToField: (blockId: string) => void;
}

function ReviewIssueList(props: IssueListProps): ReactElement | null {
  if (props.rows.length === 0) {
    return null;
  }
  return (
    <ul id={props.id} className="divide-y divide-line">
      {props.rows.map((row) => (
        <IssueRow
          key={reviewIssueKey(row.issue)}
          row={row}
          onGoToField={props.onGoToField}
        />
      ))}
    </ul>
  );
}

function useReviewIssues(
  document: PageDocumentV1Draft,
  pending: readonly PendingInputEntry[],
  conflict: boolean,
  serverIssues: readonly PublishReviewIssue[],
  translator: WebTranslator,
): {
  readonly issueCount: number;
  readonly rows: readonly ReviewRow[];
} {
  const localIssues = useMemo(
    () => evaluateDocumentPublishReadiness(document, pending).issues,
    [document, pending],
  );
  const issues = useMemo(
    () =>
      conflict ? localIssues : mergeReviewIssues(serverIssues, localIssues),
    [conflict, localIssues, serverIssues],
  );
  const rows = useMemo(
    () => buildReviewRows(issues, document, translator),
    [issues, document, translator],
  );
  return { issueCount: issues.length, rows };
}

/**
 * Renders the publish-readiness review panel.
 */
export function PublishReviewPanel(
  props: PublishReviewPanelProps,
): ReactElement {
  const translator = useWebTranslator();
  const detailsId = useId();
  const [expanded, setExpanded] = useState(true);
  const { document, pending, conflict, isOnline, reviewPort } = props;
  const { serverCheck, run: runServerCheck } = useServerCheck({
    reviewPort,
    conflict,
    isOnline,
    document,
    pendingCount: pending.length,
    translator,
    onAnnounce: props.onAnnounce,
  });
  const { issueCount, rows } = useReviewIssues(
    document,
    pending,
    conflict,
    serverCheck.issues,
    translator,
  );

  return (
    <Card>
      <CardContent className="space-y-3">
        <ReviewSummary
          translator={translator}
          conflict={conflict}
          serverUnavailable={serverCheck.status === "unavailable"}
          issueCount={issueCount}
          expanded={expanded}
          hasRows={rows.length > 0}
          detailsId={detailsId}
          onToggleExpanded={() => setExpanded((next) => !next)}
        />
        {reviewPort !== undefined ? (
          <ServerCheckControls
            translator={translator}
            serverCheck={serverCheck}
            pendingCount={pending.length}
            conflict={conflict}
            isOnline={isOnline}
            canRun={!conflict && isOnline && serverCheck.status !== "running"}
            onRun={runServerCheck}
          />
        ) : null}
        {expanded ? (
          <ReviewIssueList
            id={detailsId}
            rows={rows}
            onGoToField={props.onGoToField}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}
