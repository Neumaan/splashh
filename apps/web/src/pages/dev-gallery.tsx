import { routes } from "@saas/config/routes";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  AlertBanner,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  ChoicePills,
  CopyButton,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  EmptyState,
  FormField,
  IconButton,
  Input,
  ListRow,
  PageHeader,
  PasswordInput,
  Progress,
  QuietPanel,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectableRow,
  Skeleton,
  Spinner,
  StatTile,
  StatusChip,
  Stepper,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  ThemeSelector,
  ToastBanner,
  buttonVariants,
} from "@saas/ui";
import { Plus, UiIcon } from "@saas/ui/icons";
import { useState, type ReactElement } from "react";
import { Link } from "react-router";

import { DEV_GALLERY_COPY } from "../lib/dev-gallery-copy";
import { useTheme } from "../lib/theme";

const PROGRESS_DONE = 2;
const PROGRESS_TOTAL = 3;
const BUTTON_ICON_SIZE = 18;
const SKELETON_ROWS = 2;

function TokenSwatchSection(): ReactElement {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{DEV_GALLERY_COPY.sections.tokensTitle}</CardTitle>
        <CardDescription>
          {DEV_GALLERY_COPY.sections.tokensDescription}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {DEV_GALLERY_COPY.tokenSwatches.map((swatch) => (
            <div
              key={swatch.id}
              className={`flex flex-col gap-1 rounded-md border p-3 ${swatch.surfaceClass}`}
            >
              <span className="text-control font-bold">{swatch.label}</span>
              <code className="text-help opacity-90">{swatch.tokenName}</code>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function TypographySection(): ReactElement {
  const [focusedCount, setFocusedCount] = useState(0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{DEV_GALLERY_COPY.sections.typographyTitle}</CardTitle>
        <CardDescription>
          {DEV_GALLERY_COPY.sections.typographyDescription}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2">
          <p className="text-overline font-bold uppercase tracking-wider text-muted-2">
            {DEV_GALLERY_COPY.typography.overlineSample}
          </p>
          <p className="font-heading text-display font-bold tracking-tight text-ink">
            {DEV_GALLERY_COPY.typography.displaySample}
          </p>
          <p className="font-heading text-h1 font-bold tracking-tight text-ink">
            {DEV_GALLERY_COPY.typography.headingSample}
          </p>
          <p className="font-heading text-h2 font-bold text-ink">
            {DEV_GALLERY_COPY.typography.subheadingSample}
          </p>
          <p className="text-body text-ink-2">
            {DEV_GALLERY_COPY.typography.bodySample}
          </p>
          <p className="text-help text-muted">
            {DEV_GALLERY_COPY.typography.helpSample}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => setFocusedCount((prev) => prev + 1)}
          >
            {DEV_GALLERY_COPY.typography.focusActionLabel}
          </Button>
          {focusedCount > 0 ? (
            <span role="status" className="text-help text-muted">
              {DEV_GALLERY_COPY.typography.focusActionStatus}
            </span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

function ButtonShowcaseRow(): ReactElement {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button variant="primary">{DEV_GALLERY_COPY.buttons.primary}</Button>
        <Button variant="brand">{DEV_GALLERY_COPY.buttons.brand}</Button>
        <Button variant="secondary">
          {DEV_GALLERY_COPY.buttons.secondary}
        </Button>
        <Button variant="destructive">
          {DEV_GALLERY_COPY.buttons.destructive}
        </Button>
        <Button variant="ghost">{DEV_GALLERY_COPY.buttons.ghost}</Button>
        <Button variant="dashed">{DEV_GALLERY_COPY.buttons.dashed}</Button>
        <Button variant="primary" disabled>
          {DEV_GALLERY_COPY.buttons.disabled}
        </Button>
        <Button variant="brand" loading>
          {DEV_GALLERY_COPY.buttons.loading}
        </Button>
        <IconButton
          label={DEV_GALLERY_COPY.buttons.iconButtonLabel}
          icon={<UiIcon icon={Plus} size={BUTTON_ICON_SIZE} />}
        />
        <CopyButton
          value={DEV_GALLERY_COPY.buttons.copyValue}
          label={DEV_GALLERY_COPY.buttons.copyLabel}
          copiedLabel={DEV_GALLERY_COPY.buttons.copiedLabel}
          errorLabel={DEV_GALLERY_COPY.buttons.copyErrorLabel}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2.5 rounded-md bg-ink-surface p-3">
        <Button variant="onDark">{DEV_GALLERY_COPY.buttons.onDark}</Button>
        <Button variant="secondary" size="sm">
          {DEV_GALLERY_COPY.buttons.small}
        </Button>
        <Button variant="secondary" size="md">
          {DEV_GALLERY_COPY.buttons.medium}
        </Button>
        <Button variant="onDark" size="public">
          {DEV_GALLERY_COPY.buttons.publicSize}
        </Button>
      </div>
    </>
  );
}

function ActionsAndProgressSection(): ReactElement {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{DEV_GALLERY_COPY.sections.actionsTitle}</CardTitle>
        <CardDescription>
          {DEV_GALLERY_COPY.sections.actionsDescription}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ButtonShowcaseRow />
        <div className="flex flex-wrap items-center gap-2">
          {DEV_GALLERY_COPY.badges.map((item) => (
            <StatusChip key={item.id} tone={item.tone} label={item.label} />
          ))}
          {DEV_GALLERY_COPY.badges.map((item) => (
            <Badge key={`${item.id}-badge`} tone={item.tone}>
              {item.label}
            </Badge>
          ))}
        </div>
        <div className="flex flex-col gap-3">
          <Progress
            value={PROGRESS_DONE}
            max={PROGRESS_TOTAL}
            label={DEV_GALLERY_COPY.progress.progressLabel}
          />
          <Stepper
            label={DEV_GALLERY_COPY.progress.stepperLabel}
            steps={DEV_GALLERY_COPY.progress.steps}
          />
          <div className="flex items-center gap-3">
            <Spinner label={DEV_GALLERY_COPY.progress.spinnerLabel} />
            <div className="flex flex-1 flex-col gap-2">
              {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                <Skeleton key={index} className="h-4 w-full" />
              ))}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function FormSelectionControls({
  agreed,
  onAgreedChange,
  alertsEnabled,
  onAlertsChange,
  density,
  onDensityChange,
  pillFilter,
  onPillFilterChange,
}: {
  readonly agreed: boolean;
  readonly onAgreedChange: (next: boolean) => void;
  readonly alertsEnabled: boolean;
  readonly onAlertsChange: (next: boolean) => void;
  readonly density: string;
  readonly onDensityChange: (next: string) => void;
  readonly pillFilter: string;
  readonly onPillFilterChange: (next: string) => void;
}): ReactElement {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <Checkbox
          checked={agreed}
          onCheckedChange={(checked) => onAgreedChange(checked === true)}
          label={DEV_GALLERY_COPY.forms.consentCheckboxLabel}
          description={DEV_GALLERY_COPY.forms.consentCheckboxHint}
        />
        <Switch
          checked={alertsEnabled}
          onCheckedChange={onAlertsChange}
          label={DEV_GALLERY_COPY.forms.switchLabel}
          description={DEV_GALLERY_COPY.forms.switchHint}
        />
      </div>
      <RadioGroup
        aria-label={DEV_GALLERY_COPY.forms.radioGroupLabel}
        value={density}
        onValueChange={onDensityChange}
      >
        {DEV_GALLERY_COPY.forms.radioOptions.map((option) => (
          <RadioGroupItem
            key={option.value}
            value={option.value}
            label={option.label}
            description={option.description}
          />
        ))}
      </RadioGroup>
      <ChoicePills
        label={DEV_GALLERY_COPY.forms.choicePillsLabel}
        value={pillFilter}
        onValueChange={onPillFilterChange}
        variant="segment"
        options={DEV_GALLERY_COPY.forms.choicePills}
      />
    </>
  );
}

function FormCredentialsPair({
  showErrors,
  name,
  onNameChange,
  password,
  onPasswordChange,
}: {
  readonly showErrors: boolean;
  readonly name: string;
  readonly onNameChange: (next: string) => void;
  readonly password: string;
  readonly onPasswordChange: (next: string) => void;
}): ReactElement {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <FormField
        id="gallery-name"
        label={DEV_GALLERY_COPY.forms.nameLabel}
        hint={DEV_GALLERY_COPY.forms.nameHint}
        error={showErrors ? DEV_GALLERY_COPY.forms.nameError : undefined}
        required
      >
        <Input
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
        />
      </FormField>
      <FormField
        id="gallery-password"
        label={DEV_GALLERY_COPY.forms.passwordLabel}
        required
      >
        <PasswordInput
          showLabel={DEV_GALLERY_COPY.forms.passwordShow}
          hideLabel={DEV_GALLERY_COPY.forms.passwordHide}
          value={password}
          onChange={(event) => onPasswordChange(event.target.value)}
        />
      </FormField>
    </div>
  );
}

function FormTimezoneSelectField({
  timezone,
  onTimezoneChange,
}: {
  readonly timezone: string;
  readonly onTimezoneChange: (next: string) => void;
}): ReactElement {
  return (
    <FormField id="gallery-timezone" label={DEV_GALLERY_COPY.forms.selectLabel}>
      {(field) => (
        <Select value={timezone} onValueChange={onTimezoneChange}>
          <SelectTrigger id={field.id} aria-describedby={field.describedBy}>
            <SelectValue
              placeholder={DEV_GALLERY_COPY.forms.selectPlaceholder}
            />
          </SelectTrigger>
          <SelectContent>
            {DEV_GALLERY_COPY.forms.selectOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FormField>
  );
}

function FormTextAndSelectFields({
  showErrors,
  name,
  onNameChange,
  password,
  onPasswordChange,
  timezone,
  onTimezoneChange,
  bio,
  onBioChange,
}: {
  readonly showErrors: boolean;
  readonly name: string;
  readonly onNameChange: (next: string) => void;
  readonly password: string;
  readonly onPasswordChange: (next: string) => void;
  readonly timezone: string;
  readonly onTimezoneChange: (next: string) => void;
  readonly bio: string;
  readonly onBioChange: (next: string) => void;
}): ReactElement {
  return (
    <>
      <FormCredentialsPair
        showErrors={showErrors}
        name={name}
        onNameChange={onNameChange}
        password={password}
        onPasswordChange={onPasswordChange}
      />
      <FormTimezoneSelectField
        timezone={timezone}
        onTimezoneChange={onTimezoneChange}
      />
      <FormField
        id="gallery-bio"
        label={DEV_GALLERY_COPY.forms.bioLabel}
        hint={DEV_GALLERY_COPY.forms.bioHint}
      >
        <Textarea
          value={bio}
          onChange={(event) => onBioChange(event.target.value)}
        />
      </FormField>
    </>
  );
}

function FormsSection(): ReactElement {
  const [showErrors, setShowErrors] = useState(false);
  const [name, setName] = useState<string>(DEV_GALLERY_COPY.forms.nameInitial);
  const [password, setPassword] = useState<string>(
    DEV_GALLERY_COPY.forms.nameInitial,
  );
  const [bio, setBio] = useState<string>(DEV_GALLERY_COPY.forms.bioInitial);
  const [agreed, setAgreed] = useState(true);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [density, setDensity] = useState<string>(
    DEV_GALLERY_COPY.forms.radioOptions[0].value,
  );
  const [timezone, setTimezone] = useState<string>(
    DEV_GALLERY_COPY.forms.selectOptions[0].value,
  );
  const [pillFilter, setPillFilter] = useState<string>(
    DEV_GALLERY_COPY.forms.choicePills[0].value,
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{DEV_GALLERY_COPY.sections.formsTitle}</CardTitle>
        <CardDescription>
          {DEV_GALLERY_COPY.sections.formsDescription}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Switch
          checked={showErrors}
          onCheckedChange={setShowErrors}
          label={DEV_GALLERY_COPY.forms.toggleValidationLabel}
        />
        <FormTextAndSelectFields
          showErrors={showErrors}
          name={name}
          onNameChange={setName}
          password={password}
          onPasswordChange={setPassword}
          timezone={timezone}
          onTimezoneChange={setTimezone}
          bio={bio}
          onBioChange={setBio}
        />
        <FormSelectionControls
          agreed={agreed}
          onAgreedChange={setAgreed}
          alertsEnabled={alertsEnabled}
          onAlertsChange={setAlertsEnabled}
          density={density}
          onDensityChange={setDensity}
          pillFilter={pillFilter}
          onPillFilterChange={setPillFilter}
        />
      </CardContent>
    </Card>
  );
}

function SurfaceDisclosures({
  onResetSelection,
}: {
  readonly onResetSelection: () => void;
}): ReactElement {
  return (
    <>
      <Tabs defaultValue="overview">
        <TabsList help={DEV_GALLERY_COPY.surfaces.tabHelp}>
          <TabsTrigger value="overview">
            {DEV_GALLERY_COPY.surfaces.tabOneLabel}
          </TabsTrigger>
          <TabsTrigger value="states">
            {DEV_GALLERY_COPY.surfaces.tabTwoLabel}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <p className="text-body text-ink-2">
            {DEV_GALLERY_COPY.surfaces.tabOneBody}
          </p>
        </TabsContent>
        <TabsContent value="states">
          <p className="text-body text-ink-2">
            {DEV_GALLERY_COPY.surfaces.tabTwoBody}
          </p>
        </TabsContent>
      </Tabs>
      <Accordion type="single" collapsible defaultValue="item-1">
        <AccordionItem value="item-1">
          <AccordionTrigger>
            {DEV_GALLERY_COPY.surfaces.accordionItemOneTitle}
          </AccordionTrigger>
          <AccordionContent>
            {DEV_GALLERY_COPY.surfaces.accordionItemOneBody}
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="item-2">
          <AccordionTrigger>
            {DEV_GALLERY_COPY.surfaces.accordionItemTwoTitle}
          </AccordionTrigger>
          <AccordionContent>
            {DEV_GALLERY_COPY.surfaces.accordionItemTwoBody}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
      <EmptyState
        title={DEV_GALLERY_COPY.surfaces.emptyTitle}
        description={DEV_GALLERY_COPY.surfaces.emptyDescription}
        action={
          <Button variant="secondary" onClick={onResetSelection}>
            {DEV_GALLERY_COPY.surfaces.emptyAction}
          </Button>
        }
      />
    </>
  );
}

function SurfaceMetricsGrid(): ReactElement {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <StatTile
        label={DEV_GALLERY_COPY.surfaces.statLabel}
        value={DEV_GALLERY_COPY.surfaces.statValue}
        note={DEV_GALLERY_COPY.surfaces.statNote}
        status={
          <StatusChip
            tone="good"
            label={DEV_GALLERY_COPY.surfaces.statBadgeLabel}
          />
        }
      />
      <QuietPanel className="flex flex-col gap-1">
        <p className="text-body font-semibold text-ink">
          {DEV_GALLERY_COPY.surfaces.quietPanelTitle}
        </p>
        <p className="text-help text-muted">
          {DEV_GALLERY_COPY.surfaces.quietPanelBody}
        </p>
      </QuietPanel>
    </div>
  );
}

function SurfaceMetricAndRowStack({
  rowSelected,
  onToggleRow,
}: {
  readonly rowSelected: boolean;
  readonly onToggleRow: () => void;
}): ReactElement {
  return (
    <>
      <SurfaceMetricsGrid />
      <ul>
        <ListRow
          title={DEV_GALLERY_COPY.surfaces.listTitle}
          note={DEV_GALLERY_COPY.surfaces.listNote}
          trailing={
            <StatusChip
              tone="info"
              label={DEV_GALLERY_COPY.surfaces.listBadgeLabel}
            />
          }
        />
      </ul>
      <SelectableRow
        selected={rowSelected}
        onClick={onToggleRow}
        title={DEV_GALLERY_COPY.surfaces.selectableTitle}
        description={DEV_GALLERY_COPY.surfaces.selectableDescription}
        trailing={
          <StatusChip
            tone={rowSelected ? "good" : "neutral"}
            label={
              rowSelected
                ? DEV_GALLERY_COPY.surfaces.selectableBadge
                : DEV_GALLERY_COPY.surfaces.selectableUnselected
            }
          />
        }
      />
    </>
  );
}

function SurfaceBannerStack({
  toastOpen,
  onOpenToast,
  onDismissToast,
}: {
  readonly toastOpen: boolean;
  readonly onOpenToast: () => void;
  readonly onDismissToast: () => void;
}): ReactElement {
  return (
    <div className="flex flex-col gap-3">
      <AlertBanner
        tone="good"
        title={DEV_GALLERY_COPY.surfaces.bannerGoodTitle}
      >
        {DEV_GALLERY_COPY.surfaces.bannerGoodBody}
      </AlertBanner>
      <AlertBanner
        tone="warn"
        title={DEV_GALLERY_COPY.surfaces.bannerWarnTitle}
        action={
          <Button variant="secondary" size="sm" onClick={onOpenToast}>
            {DEV_GALLERY_COPY.surfaces.showToastLabel}
          </Button>
        }
      >
        {DEV_GALLERY_COPY.surfaces.bannerWarnBody}
      </AlertBanner>
      <ToastBanner
        open={toastOpen}
        onDismiss={onDismissToast}
        closeLabel={DEV_GALLERY_COPY.surfaces.toastCloseLabel}
        title={DEV_GALLERY_COPY.surfaces.toastTitle}
        description={DEV_GALLERY_COPY.surfaces.toastDescription}
        tone="good"
      />
    </div>
  );
}

function SurfacesSection(): ReactElement {
  const [rowSelected, setRowSelected] = useState(true);
  const [toastOpen, setToastOpen] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{DEV_GALLERY_COPY.sections.surfacesTitle}</CardTitle>
        <CardDescription>
          {DEV_GALLERY_COPY.sections.surfacesDescription}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SurfaceMetricAndRowStack
          rowSelected={rowSelected}
          onToggleRow={() => setRowSelected((prev) => !prev)}
        />
        <SurfaceBannerStack
          toastOpen={toastOpen}
          onOpenToast={() => setToastOpen(true)}
          onDismissToast={() => setToastOpen(false)}
        />
        <SurfaceDisclosures onResetSelection={() => setRowSelected(false)} />
      </CardContent>
    </Card>
  );
}

function SampleDialogTrigger(): ReactElement {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="primary">
          {DEV_GALLERY_COPY.overlays.openDialogLabel}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={DEV_GALLERY_COPY.overlays.dialogCloseLabel}>
        <DialogHeader>
          <DialogTitle>{DEV_GALLERY_COPY.overlays.dialogTitle}</DialogTitle>
          <DialogDescription>
            {DEV_GALLERY_COPY.overlays.dialogDescription}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="brand">
              {DEV_GALLERY_COPY.overlays.dialogConfirmLabel}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SampleAlertDialogTrigger(): ReactElement {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">
          {DEV_GALLERY_COPY.overlays.openAlertLabel}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {DEV_GALLERY_COPY.overlays.alertTitle}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {DEV_GALLERY_COPY.overlays.alertDescription}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            {DEV_GALLERY_COPY.overlays.alertCancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction>
            {DEV_GALLERY_COPY.overlays.alertConfirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function SampleDrawerTrigger(): ReactElement {
  return (
    <Drawer>
      <DrawerTrigger asChild>
        <Button variant="secondary">
          {DEV_GALLERY_COPY.overlays.openDrawerLabel}
        </Button>
      </DrawerTrigger>
      <DrawerContent closeLabel={DEV_GALLERY_COPY.overlays.drawerCloseLabel}>
        <DrawerHeader>
          <DrawerTitle>{DEV_GALLERY_COPY.overlays.drawerTitle}</DrawerTitle>
          <DrawerDescription>
            {DEV_GALLERY_COPY.overlays.drawerDescription}
          </DrawerDescription>
        </DrawerHeader>
        <p className="mt-4 text-body text-ink-2">
          {DEV_GALLERY_COPY.overlays.drawerBody}
        </p>
      </DrawerContent>
    </Drawer>
  );
}

function OverlaysSection(): ReactElement {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{DEV_GALLERY_COPY.sections.overlaysTitle}</CardTitle>
        <CardDescription>
          {DEV_GALLERY_COPY.sections.overlaysDescription}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-center gap-3">
          <SampleDialogTrigger />
          <SampleAlertDialogTrigger />
          <SampleDrawerTrigger />
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Development-only component and design-token gallery. Mounted exclusively when
 * `import.meta.env.DEV` is true so production bundles tree-shake it completely.
 */
export function DevGalleryPage(): ReactElement {
  const { mode, setMode } = useTheme();

  return (
    <div className="min-h-screen bg-bg px-4 py-8 text-ink md:px-10">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-toast focus:rounded-sm focus:bg-card focus:px-4 focus:py-2 focus:text-control focus:font-semibold focus:text-ink"
      >
        {DEV_GALLERY_COPY.skipToContentLabel}
      </a>
      <main
        id="main-content"
        className="mx-auto flex max-w-content flex-col gap-6"
      >
        <PageHeader
          title={DEV_GALLERY_COPY.pageTitle}
          subtitle={DEV_GALLERY_COPY.pageSubtitle}
          actions={[
            <ThemeSelector
              key="theme"
              label={DEV_GALLERY_COPY.themeLabel}
              value={mode}
              onValueChange={setMode}
              labels={DEV_GALLERY_COPY.themeModes}
            />,
            <Link
              key="home"
              to={routes.app.home()}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              {DEV_GALLERY_COPY.backToHomeLabel}
            </Link>,
          ]}
          banner={
            <AlertBanner
              tone="info"
              title={DEV_GALLERY_COPY.devOnlyNoticeTitle}
            >
              {DEV_GALLERY_COPY.devOnlyNoticeBody}
            </AlertBanner>
          }
        />
        <TokenSwatchSection />
        <TypographySection />
        <ActionsAndProgressSection />
        <FormsSection />
        <SurfacesSection />
        <OverlaysSection />
      </main>
    </div>
  );
}
