import type { PageStatus, PageSummary } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import {
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  FormField,
  Input,
  ListRow,
  PageHeader,
  StatusChip,
  type BadgeTone,
} from "@saas/ui";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import {
  useDeferredValue,
  useEffect,
  useState,
  type FormEvent,
  type ReactElement,
} from "react";
import { Link } from "react-router";

import {
  QueryStateView,
  StatusFlash,
  TypedConfirmDialog,
} from "../components/feedback";
import { SlugClaimField } from "../components/slug-field";
import { apiClient } from "../lib/client";
import { parseApiError } from "../lib/error-map";
import {
  useWebI18n,
  useWebTranslator,
  type WebMessageKey,
  type WebTranslator,
} from "../lib/i18n";
import { queryKeys } from "../lib/query-keys";
import { useSlugAvailability } from "../lib/slug-availability";

const PAGE_STATUS_META: Record<
  PageStatus,
  {
    readonly labelKey: WebMessageKey;
    readonly tone: BadgeTone;
  }
> = {
  unpublished: { labelKey: "pages.statusUnpublished", tone: "neutral" },
  live: { labelKey: "pages.statusLive", tone: "good" },
};

function pageTitleProblem(
  title: string,
  translator: WebTranslator,
): string | null {
  const trimmed = title.trim();
  if (trimmed.length === 0) {
    return translator.format("pages.titleRequiredError");
  }
  if (trimmed.length > limits.text.pageTitle) {
    return translator.format("pages.titleTooLongError", {
      max: limits.text.pageTitle,
    });
  }
  return null;
}

/**
 * Owner-scoped pages list (D234): search runs before pagination, batches walk
 * the keyset cursor, and changing the search resets to the first batch.
 */
function usePagesListQuery(search: string) {
  const deferredSearch = useDeferredValue(search);
  const trimmed = deferredSearch.trim();
  const query = useInfiniteQuery({
    queryKey: queryKeys.pages.list(trimmed),
    queryFn: ({ pageParam }) =>
      apiClient.pages.list({
        search: trimmed.length > 0 ? trimmed : undefined,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const rows =
    query.data?.pages.flatMap((batch) => batch.pages) ?? ([] as PageSummary[]);
  return { trimmed, query, rows };
}

function usePageAction() {
  const translator = useWebTranslator();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setError(null);
    setPending(true);
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: queryKeys.pages.all });
      return true;
    } catch (err) {
      setError(parseApiError(err, translator).message);
      return false;
    } finally {
      setPending(false);
    }
  }

  return { pending, error, run };
}

function PageTitleField({
  title,
  onTitleChange,
  error,
}: {
  readonly title: string;
  readonly onTitleChange: (value: string) => void;
  readonly error: string | null;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <FormField
      label={translator.format("pages.titleLabel")}
      hint={translator.format("pages.titleHint", {
        max: limits.text.pageTitle,
      })}
      error={error}
    >
      <Input
        type="text"
        required
        maxLength={limits.text.pageTitle}
        value={title}
        onChange={(event) => onTitleChange(event.target.value)}
      />
    </FormField>
  );
}

interface PageClaimInput {
  readonly title: string;
  readonly slug: string;
}

interface PageClaimFormState {
  readonly title: string;
  readonly setTitle: (value: string) => void;
  readonly slug: string;
  readonly setSlug: (value: string) => void;
  readonly titleError: string | null;
  readonly statusText: string | null;
  readonly statusTone: BadgeTone;
  readonly available: boolean;
  readonly pending: boolean;
  readonly error: string | null;
  readonly handleSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}

/**
 * Shared claim-form state for Create and Duplicate (D234): an explicit title
 * and an available slug submitted to the owning RPC in one action.
 */
function usePageClaimForm({
  initialTitle,
  claim,
  onClaimed,
}: {
  readonly initialTitle: string;
  readonly claim: (input: PageClaimInput) => Promise<unknown>;
  readonly onClaimed: () => void;
}): PageClaimFormState {
  const translator = useWebTranslator();
  const [title, setTitle] = useState(initialTitle);
  const [slug, setSlug] = useState("");
  const [titleError, setTitleError] = useState<string | null>(null);
  const { statusText, statusTone, available } = useSlugAvailability(
    slug,
    translator,
  );
  const action = usePageAction();

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    const titleProblem = pageTitleProblem(title, translator);
    setTitleError(titleProblem);
    if (titleProblem !== null) {
      return;
    }
    const ok = await action.run(() =>
      claim({ title: title.trim(), slug: slug.trim().toLowerCase() }),
    );
    if (ok) {
      onClaimed();
    }
  }

  return {
    title,
    setTitle,
    slug,
    setSlug,
    titleError,
    statusText,
    statusTone,
    available,
    pending: action.pending,
    error: action.error,
    handleSubmit,
  };
}

function ClaimPageDialogForm({
  form,
  submitLabel,
}: {
  readonly form: PageClaimFormState;
  readonly submitLabel: string;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <form
      noValidate
      onSubmit={(event) => void form.handleSubmit(event)}
      className="flex flex-col gap-4"
    >
      <PageTitleField
        title={form.title}
        onTitleChange={form.setTitle}
        error={form.titleError}
      />
      <SlugClaimField
        labelKey="pages.slugLabel"
        slug={form.slug}
        onSlugChange={form.setSlug}
        statusText={form.statusText}
        statusTone={form.statusTone}
      />
      {form.error !== null ? (
        <AlertBanner tone="danger">{form.error}</AlertBanner>
      ) : null}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary">
            {translator.format("common.cancel")}
          </Button>
        </DialogClose>
        <Button
          type="submit"
          variant="brand"
          disabled={!form.available || form.pending}
          loading={form.pending}
        >
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * One dialog for both atomic title+slug claims (D234): Create and Duplicate
 * collect an explicit title with the available slug and call their owning RPC.
 */
function ClaimPageDialog({
  trigger,
  heading,
  description,
  submitLabel,
  initialTitle,
  claim,
  noticeKey,
  onDone,
}: {
  readonly trigger: ReactElement;
  readonly heading: string;
  readonly description: string;
  readonly submitLabel: string;
  readonly initialTitle: string;
  readonly claim: (input: PageClaimInput) => Promise<unknown>;
  readonly noticeKey: WebMessageKey;
  readonly onDone: (noticeKey: WebMessageKey) => void;
}): ReactElement {
  const translator = useWebTranslator();
  const [open, setOpen] = useState(false);
  const form = usePageClaimForm({
    initialTitle,
    claim,
    onClaimed: () => {
      setOpen(false);
      onDone(noticeKey);
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent closeLabel={translator.format("common.close")}>
        <DialogHeader>
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ClaimPageDialogForm form={form} submitLabel={submitLabel} />
      </DialogContent>
    </Dialog>
  );
}

interface PageRenameFormState {
  readonly title: string;
  readonly setTitle: (value: string) => void;
  readonly titleError: string | null;
  readonly pending: boolean;
  readonly error: string | null;
  readonly handleSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}

/**
 * Dashboard-only title rename (D234): metadata that changes without Publish,
 * with the page identity untouched.
 */
function usePageRenameForm(
  page: PageSummary,
  onRenamed: () => void,
): PageRenameFormState {
  const translator = useWebTranslator();
  const [title, setTitle] = useState(page.title ?? "");
  const [titleError, setTitleError] = useState<string | null>(null);
  const action = usePageAction();

  useEffect(() => {
    setTitle(page.title ?? "");
  }, [page.id, page.title]);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    const titleProblem = pageTitleProblem(title, translator);
    setTitleError(titleProblem);
    if (titleProblem !== null) {
      return;
    }
    const ok = await action.run(() =>
      apiClient.pages.renameTitle({
        pageId: page.id,
        title: title.trim(),
      }),
    );
    if (ok) {
      onRenamed();
    }
  }

  return {
    title,
    setTitle,
    titleError,
    pending: action.pending,
    error: action.error,
    handleSubmit,
  };
}

function RenameDialog({
  trigger,
  page,
  onDone,
}: {
  readonly trigger: ReactElement;
  readonly page: PageSummary;
  readonly onDone: (noticeKey: WebMessageKey) => void;
}): ReactElement {
  const translator = useWebTranslator();
  const [open, setOpen] = useState(false);
  const form = usePageRenameForm(page, () => {
    setOpen(false);
    onDone("pages.renamedNotice");
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent closeLabel={translator.format("common.close")}>
        <DialogHeader>
          <DialogTitle>
            {translator.format("pages.renameDialogTitle")}
          </DialogTitle>
          <DialogDescription>
            {translator.format("pages.renameDialogDescription")}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(event) => void form.handleSubmit(event)}
          className="flex flex-col gap-4"
        >
          <PageTitleField
            title={form.title}
            onTitleChange={form.setTitle}
            error={form.titleError}
          />
          {form.error !== null ? (
            <AlertBanner tone="danger">{form.error}</AlertBanner>
          ) : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">
                {translator.format("common.cancel")}
              </Button>
            </DialogClose>
            <Button
              type="submit"
              variant="brand"
              disabled={form.pending}
              loading={form.pending}
            >
              {translator.format("pages.renameSubmitButton")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeletePageDialog({
  page,
  onDone,
}: {
  readonly page: PageSummary;
  readonly onDone: (noticeKey: WebMessageKey) => void;
}): ReactElement {
  const translator = useWebTranslator();
  const action = usePageAction();

  async function handleConfirm(): Promise<void> {
    const ok = await action.run(() =>
      apiClient.pages.delete({
        pageId: page.id,
        confirmSlug: page.slug,
      }),
    );
    if (ok) {
      onDone("pages.deletedNotice");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {action.error !== null ? (
        <AlertBanner tone="danger">{action.error}</AlertBanner>
      ) : null}
      <TypedConfirmDialog
        trigger={
          <Button variant="destructive">
            {translator.format("pages.deleteButton")}
          </Button>
        }
        title={translator.format("pages.deleteDialogTitle")}
        description={translator.format("pages.deleteDialogDescription", {
          slug: routes.public.creator(page.slug),
          days: limits.auth.slugCooldownDays,
        })}
        requiredPhrase={page.slug}
        confirmLabel={translator.format("pages.deleteSubmitButton")}
        pending={action.pending}
        onConfirm={handleConfirm}
      />
    </div>
  );
}

function PageRowActions({
  page,
  onNotice,
}: {
  readonly page: PageSummary;
  readonly onNotice: (noticeKey: WebMessageKey) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <>
      <Link
        to={routes.app.pageEditor(page.id)}
        className="inline-flex h-8 items-center rounded-md border border-line bg-card px-3 text-help font-medium hover:bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {translator.format("pages.editButton")}
      </Link>
      <RenameDialog
        trigger={
          <Button variant="secondary" size="sm">
            {translator.format("pages.renameButton")}
          </Button>
        }
        page={page}
        onDone={onNotice}
      />
      <ClaimPageDialog
        trigger={
          <Button variant="secondary" size="sm">
            {translator.format("pages.duplicateButton")}
          </Button>
        }
        heading={translator.format("pages.duplicateDialogTitle")}
        description={translator.format("pages.duplicateDialogDescription", {
          title:
            page.title ?? translator.format("pages.duplicateSourceUntitled"),
        })}
        submitLabel={translator.format("pages.duplicateSubmitButton")}
        initialTitle={page.title ?? ""}
        claim={(input) =>
          apiClient.pages.duplicate({
            sourcePageId: page.id,
            title: input.title,
            slug: input.slug,
          })
        }
        noticeKey="pages.duplicatedNotice"
        onDone={onNotice}
      />
      <DeletePageDialog page={page} onDone={onNotice} />
    </>
  );
}

function LegacyTitlePrompt({
  page,
  onNotice,
}: {
  readonly page: PageSummary;
  readonly onNotice: (noticeKey: WebMessageKey) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="font-semibold text-warn-fg">
        {translator.format("pages.addTitlePrompt")}
      </span>
      <RenameDialog
        trigger={
          <Button variant="secondary" size="sm">
            {translator.format("pages.addTitleAction")}
          </Button>
        }
        page={page}
        onDone={onNotice}
      />
    </span>
  );
}

function PageRow({
  page,
  onNotice,
}: {
  readonly page: PageSummary;
  readonly onNotice: (noticeKey: WebMessageKey) => void;
}): ReactElement {
  const translator = useWebTranslator();
  const { formatters } = useWebI18n();
  const status = PAGE_STATUS_META[page.status];
  const address = `${site.urls.marketing}${routes.public.creator(page.slug)}`;

  return (
    <ListRow
      title={page.title ?? translator.format("pages.untitledRow")}
      note={
        <>
          <span className="block">{address}</span>
          <span className="block">
            {translator.format("pages.updatedAtLabel", {
              date: formatters.formatDate(page.updatedAt),
            })}
          </span>
          {page.title === null ? (
            <LegacyTitlePrompt page={page} onNotice={onNotice} />
          ) : null}
        </>
      }
      trailing={
        <>
          <StatusChip
            tone={status.tone}
            label={translator.format(status.labelKey)}
          />
          <PageRowActions page={page} onNotice={onNotice} />
        </>
      }
    />
  );
}

function PagesSearchInput({
  search,
  onSearchChange,
}: {
  readonly search: string;
  readonly onSearchChange: (value: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <FormField
      label={translator.format("pages.searchLabel")}
      hint={translator.format("pages.searchCounter", {
        used: search.length,
        max: limits.pages.searchMaxChars,
      })}
    >
      <Input
        type="search"
        value={search}
        maxLength={limits.pages.searchMaxChars}
        autoComplete="off"
        onChange={(event) => onSearchChange(event.target.value)}
      />
    </FormField>
  );
}

function CreatePageDialog({
  onDone,
  triggerLabelKey,
}: {
  readonly onDone: (noticeKey: WebMessageKey) => void;
  readonly triggerLabelKey: WebMessageKey;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <ClaimPageDialog
      trigger={
        <Button variant="brand">{translator.format(triggerLabelKey)}</Button>
      }
      heading={translator.format("pages.createDialogTitle")}
      description={translator.format("pages.createDialogDescription")}
      submitLabel={translator.format("pages.createSubmitButton")}
      initialTitle=""
      claim={(input) => apiClient.pages.create(input)}
      noticeKey="pages.createdNotice"
      onDone={onDone}
    />
  );
}

function PagesListCard({
  search,
  onNotice,
}: {
  readonly search: string;
  readonly onNotice: (noticeKey: WebMessageKey) => void;
}): ReactElement {
  const translator = useWebTranslator();
  const { trimmed, query, rows } = usePagesListQuery(search);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{translator.format("pages.listLabel")}</CardTitle>
        <CardDescription>{translator.format("pages.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent>
        <QueryStateView
          isLoading={query.isPending}
          error={query.error}
          onRetry={() => void query.refetch()}
          isEmpty={rows.length === 0}
          emptyTitle={
            trimmed.length > 0
              ? translator.format("pages.emptySearchTitle")
              : translator.format("pages.emptyTitle")
          }
          emptyDescription={
            trimmed.length > 0
              ? translator.format("pages.emptySearchDescription")
              : translator.format("pages.emptyDescription")
          }
          emptyAction={
            trimmed.length === 0 ? (
              <CreatePageDialog
                onDone={onNotice}
                triggerLabelKey="pages.emptyCreateAction"
              />
            ) : null
          }
        >
          <ul>
            {rows.map((page) => (
              <PageRow key={page.id} page={page} onNotice={onNotice} />
            ))}
          </ul>
          {query.hasNextPage ? (
            <Button
              variant="secondary"
              onClick={() => void query.fetchNextPage()}
              loading={query.isFetchingNextPage}
            >
              {translator.format("pages.loadMoreButton")}
            </Button>
          ) : null}
        </QueryStateView>
      </CardContent>
    </Card>
  );
}

/**
 * Pages management screen (T06.02, D234): the owner-scoped list with search and
 * cursor batches, atomic create and duplicate claims, the dashboard-only title
 * rename, and permanent deletion behind the typed current-slug confirmation
 * (D212). Pages are unlimited; no plan-metering appears anywhere (D76).
 */
export function PagesPage(): ReactElement {
  const translator = useWebTranslator();
  const [search, setSearch] = useState("");
  const [noticeKey, setNoticeKey] = useState<WebMessageKey | null>(null);

  function handleNotice(key: WebMessageKey): void {
    setNoticeKey(key);
  }

  const notice = noticeKey === null ? null : translator.format(noticeKey);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={translator.format("pages.title")}
        subtitle={translator.format("pages.subtitle")}
        banner={<StatusFlash message={notice} />}
        actions={[
          <CreatePageDialog
            key="create"
            onDone={handleNotice}
            triggerLabelKey="pages.createButton"
          />,
        ]}
      />
      <PagesSearchInput search={search} onSearchChange={setSearch} />
      <PagesListCard search={search} onNotice={handleNotice} />
    </div>
  );
}

export default PagesPage;
