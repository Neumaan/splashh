import type { SitePwa } from "@saas/config/site";

export type UpdatePhase =
  "idle" | "available" | "waiting" | "applying" | "failed";

type UpdateWaitReason = "unresolved-work" | "unacknowledged-clients";

export interface UpdateViewState {
  readonly phase: UpdatePhase;
  readonly reason: UpdateWaitReason | null;
}

export interface RemoteClient {
  readonly tabId: string;
  readonly blocked: boolean;
}

type UpdateMessage =
  | { readonly type: "update-available" }
  | { readonly type: "update-prepare"; readonly requestId: number }
  | {
      readonly type: "update-ack";
      readonly requestId: number;
      readonly tabId: string;
      readonly ready: boolean;
    }
  | {
      readonly type: "client-state";
      readonly tabId: string;
      readonly blocked: boolean;
    }
  | { readonly type: "client-left"; readonly tabId: string }
  | { readonly type: "update-accepted" }
  | { readonly type: "skip-waiting" };

export interface PwaUpdateRuntimeOptions {
  readonly pwa: SitePwa;
  readonly getUnresolvedWork: () => boolean;
  readonly onStateChange: (state: UpdateViewState) => void;
}

const TAB_ID_RADIX = 36;
const CLEAN_STATE = "clean";
const BLOCKED_STATE = "blocked";
const WORKER_MESSAGE_SKIP_WAITING = { type: "SKIP_WAITING" };
const NOOP = (): void => undefined;

const IDLE_STATE: UpdateViewState = { phase: "idle", reason: null };
const AVAILABLE_STATE: UpdateViewState = { phase: "available", reason: null };
const APPLYING_STATE: UpdateViewState = { phase: "applying", reason: null };
const FAILED_STATE: UpdateViewState = { phase: "failed", reason: null };

function randomTabId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  const time = Date.now().toString(TAB_ID_RADIX);
  const performanceTime =
    typeof performance !== "undefined"
      ? performance.now().toString(TAB_ID_RADIX)
      : "0";
  return `tab-${time}-${performanceTime}`;
}

function supportsLocks(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "locks" in navigator &&
    typeof navigator.locks.query === "function"
  );
}

function supportsBroadcastChannel(): boolean {
  return typeof window !== "undefined" && "BroadcastChannel" in window;
}

function parsePresenceLockName(
  lockName: string,
  lockPrefix: string,
): { readonly tabId: string; readonly blocked: boolean } | null {
  const prefix = `${lockPrefix}:`;
  if (!lockName.startsWith(prefix)) {
    return null;
  }
  const rest = lockName.slice(prefix.length);
  const separator = rest.lastIndexOf(":");
  if (separator <= 0) {
    return null;
  }
  const tabId = rest.slice(0, separator);
  const state = rest.slice(separator + 1);
  if (state === CLEAN_STATE) {
    return { tabId, blocked: false };
  }
  if (state === BLOCKED_STATE) {
    return { tabId, blocked: true };
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function parseSimpleMessage(type: string): UpdateMessage | null {
  switch (type) {
    case "update-available":
    case "update-accepted":
    case "skip-waiting":
      return { type };
    default:
      return null;
  }
}

function parseUpdateMessage(value: unknown): UpdateMessage | null {
  if (!isRecord(value) || typeof value["type"] !== "string") {
    return null;
  }
  const type = value["type"];
  const simple = parseSimpleMessage(type);
  if (simple !== null) {
    return simple;
  }
  switch (type) {
    case "client-left":
      return typeof value["tabId"] === "string"
        ? { type: "client-left", tabId: value["tabId"] }
        : null;
    case "update-prepare":
      return typeof value["requestId"] === "number"
        ? { type: "update-prepare", requestId: value["requestId"] }
        : null;
    case "update-ack":
      return typeof value["requestId"] === "number" &&
        typeof value["tabId"] === "string" &&
        typeof value["ready"] === "boolean"
        ? {
            type: "update-ack",
            requestId: value["requestId"],
            tabId: value["tabId"],
            ready: value["ready"],
          }
        : null;
    case "client-state":
      return typeof value["tabId"] === "string" &&
        typeof value["blocked"] === "boolean"
        ? {
            type: "client-state",
            tabId: value["tabId"],
            blocked: value["blocked"],
          }
        : null;
    default:
      return null;
  }
}

function presenceLockName(
  pwa: SitePwa,
  tabId: string,
  blocked: boolean,
): string {
  return `${pwa.clientLockPrefix}:${tabId}:${blocked ? BLOCKED_STATE : CLEAN_STATE}`;
}

/**
 * Coordinates service-worker updates across open tabs (`D214`, N5). A waiting
 * worker is downloaded but never activated until the user accepts and every
 * open client has no unresolved work and acknowledges readiness.
 */
export class PwaUpdateRuntime {
  private readonly options: PwaUpdateRuntimeOptions;
  private readonly tabId = randomTabId();
  private readonly channel: BroadcastChannel | null;
  private readonly cleanups: Array<() => void> = [];
  private disposed = false;
  private accepted = false;
  private intent = false;
  private dismissed = false;
  private localBlocked = false;
  private state: UpdateViewState = IDLE_STATE;
  private registration: ServiceWorkerRegistration | null = null;
  private waitingWorker: ServiceWorker | null = null;
  private lockRelease: (() => void) | null = null;
  private presenceQueue: Promise<void> = Promise.resolve();
  private coordinating = false;
  private coordinateAgain = false;
  private requestId = 0;
  private expected = new Map<string, boolean>();
  private acks = new Map<string, boolean>();

  constructor(options: PwaUpdateRuntimeOptions) {
    this.options = options;
    this.channel = supportsBroadcastChannel()
      ? new BroadcastChannel(options.pwa.updateChannelName)
      : null;
  }

  start(): void {
    this.localBlocked = this.options.getUnresolvedWork();
    this.listenForMessages();
    this.listenForBrowserEvents();
    this.listenForServiceWorker();
    void this.setPresence(this.localBlocked);
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.intent = false;
    this.releaseLockNow();
    this.broadcast({ type: "client-left", tabId: this.tabId });
    for (const cleanup of this.cleanups.splice(0)) {
      cleanup();
    }
    this.channel?.close();
    void this.releasePresence();
  }

  setUnresolvedWork(blocked: boolean): void {
    if (blocked === this.localBlocked) {
      return;
    }
    this.localBlocked = blocked;
    void this.updatePresence(blocked);
  }

  private async updatePresence(blocked: boolean): Promise<void> {
    await this.setPresence(blocked);
    if (this.isDisposed()) {
      return;
    }
    // Notify peers only after the visible lock reflects the new state so a
    // waiting updater re-queries fresh presence instead of a stale lock.
    this.broadcast({ type: "client-state", tabId: this.tabId, blocked });
    if (this.intent) {
      this.scheduleCoordinate();
    }
  }

  requestUpdate(): void {
    if (this.dismissed || this.accepted) {
      return;
    }
    const phase = this.state.phase;
    if (phase !== "available" && phase !== "waiting" && phase !== "failed") {
      return;
    }
    this.intent = true;
    this.scheduleCoordinate();
  }

  dismissUpdate(): void {
    this.intent = false;
    this.dismissed = true;
    this.publish(IDLE_STATE);
  }

  private publish(next: UpdateViewState): void {
    this.state = next;
    this.options.onStateChange(next);
  }

  private listenForMessages(): void {
    if (this.channel === null) {
      return;
    }
    const onMessage = (event: MessageEvent): void => {
      const message = parseUpdateMessage(event.data);
      if (message !== null) {
        this.handleMessage(message);
      }
    };
    this.channel.addEventListener("message", onMessage);
    this.cleanups.push(() => {
      this.channel?.removeEventListener("message", onMessage);
    });
  }

  private handleMessage(message: UpdateMessage): void {
    if (this.disposed) {
      return;
    }
    switch (message.type) {
      case "update-available":
        this.handleRemoteUpdateAvailable();
        return;
      case "update-prepare":
        this.handlePrepareRequest(message.requestId);
        return;
      case "update-ack":
        this.handleAck(message);
        return;
      case "client-state":
        if (message.tabId !== this.tabId && this.intent) {
          this.scheduleCoordinate();
        }
        return;
      case "client-left":
        if (message.tabId !== this.tabId && this.intent) {
          this.scheduleCoordinate();
        }
        return;
      case "update-accepted":
        if (!this.accepted) {
          this.accepted = true;
          this.intent = false;
          this.publish(APPLYING_STATE);
        }
        return;
      case "skip-waiting":
        this.skipWaitingIfPossible();
        return;
    }
  }

  private handleRemoteUpdateAvailable(): void {
    if (this.accepted || this.dismissed || this.state.phase !== "idle") {
      return;
    }
    this.publish(AVAILABLE_STATE);
  }

  private handlePrepareRequest(requestId: number): void {
    this.broadcast({
      type: "update-ack",
      requestId,
      tabId: this.tabId,
      ready: !this.options.getUnresolvedWork(),
    });
  }

  private handleAck(
    message: Extract<UpdateMessage, { readonly type: "update-ack" }>,
  ): void {
    if (!this.intent || message.requestId !== this.requestId) {
      return;
    }
    if (!this.expected.has(message.tabId)) {
      this.scheduleCoordinate();
      return;
    }
    if (!message.ready) {
      this.publish({
        phase: "waiting",
        reason: "unresolved-work",
      });
      return;
    }
    this.acks.set(message.tabId, true);
    if (this.allAcknowledged()) {
      void this.activate();
    }
  }

  private allAcknowledged(): boolean {
    if (this.expected.size === 0) {
      return false;
    }
    for (const tabId of this.expected.keys()) {
      if (this.acks.get(tabId) !== true) {
        return false;
      }
    }
    return true;
  }

  private broadcast(message: UpdateMessage): void {
    this.channel?.postMessage(message);
  }

  private listenForBrowserEvents(): void {
    const onPageHide = (): void => {
      this.releaseLockNow();
      this.broadcast({ type: "client-left", tabId: this.tabId });
    };
    const onPageShow = (event: PageTransitionEvent): void => {
      if (event.persisted) {
        this.broadcast({
          type: "client-state",
          tabId: this.tabId,
          blocked: this.options.getUnresolvedWork(),
        });
        void this.setPresence(this.options.getUnresolvedWork());
      }
    };
    const resync = (): void => {
      this.broadcast({
        type: "client-state",
        tabId: this.tabId,
        blocked: this.options.getUnresolvedWork(),
      });
      this.checkForUpdate();
    };
    const onVisibility = (): void => {
      if (document.visibilityState === "visible") {
        resync();
      }
    };
    const onOnline = (): void => {
      resync();
    };
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    this.cleanups.push(() => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
    });
  }

  private listenForServiceWorker(): void {
    if (
      typeof navigator === "undefined" ||
      !("serviceWorker" in navigator) ||
      typeof navigator.serviceWorker === "undefined"
    ) {
      return;
    }
    const onControllerChange = (): void => {
      if (this.accepted && !this.disposed) {
        window.location.reload();
      }
    };
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange,
    );
    this.cleanups.push(() => {
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange,
      );
    });
    void this.registerServiceWorker();
  }

  private async registerServiceWorker(): Promise<void> {
    try {
      const registration = await navigator.serviceWorker.register(
        this.options.pwa.serviceWorkerPath,
        {
          scope: this.options.pwa.scope,
          updateViaCache: "none",
        },
      );
      this.trackRegistration(registration);
    } catch {
      return;
    }
  }

  private trackRegistration(registration: ServiceWorkerRegistration): void {
    if (this.disposed) {
      return;
    }
    this.registration = registration;
    if (registration.waiting !== null) {
      this.handleInstalledWorker(registration.waiting);
    }
    if (registration.installing !== null) {
      this.trackInstallingWorker(registration.installing);
    }
    const onUpdateFound = (): void => {
      if (registration.installing !== null) {
        this.trackInstallingWorker(registration.installing);
      }
    };
    registration.addEventListener("updatefound", onUpdateFound);
    this.cleanups.push(() => {
      registration.removeEventListener("updatefound", onUpdateFound);
    });
  }

  private trackInstallingWorker(worker: ServiceWorker): void {
    if (worker.state === "installed") {
      this.handleInstalledWorker(worker);
      return;
    }
    const onStateChange = (): void => {
      if (worker.state === "installed") {
        worker.removeEventListener("statechange", onStateChange);
        this.handleInstalledWorker(worker);
      }
    };
    worker.addEventListener("statechange", onStateChange);
    this.cleanups.push(() => {
      worker.removeEventListener("statechange", onStateChange);
    });
  }

  private handleInstalledWorker(worker: ServiceWorker): void {
    if (this.disposed || this.accepted) {
      return;
    }
    if (navigator.serviceWorker.controller === null) {
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Worker.postMessage takes an optional transfer list, not a target origin
      worker.postMessage(WORKER_MESSAGE_SKIP_WAITING);
      return;
    }
    this.waitingWorker = worker;
    this.dismissed = false;
    if (this.state.phase === "idle") {
      this.publish(AVAILABLE_STATE);
    }
    this.broadcast({ type: "update-available" });
  }

  private checkForUpdate(): void {
    const registration = this.registration;
    if (registration === null) {
      return;
    }
    void registration.update().catch(() => undefined);
    if (
      registration.waiting !== null &&
      !this.accepted &&
      !this.dismissed &&
      this.state.phase === "idle"
    ) {
      this.handleInstalledWorker(registration.waiting);
    }
  }

  private skipWaitingIfPossible(): void {
    if (this.waitingWorker !== null) {
      try {
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Worker.postMessage takes an optional transfer list, not a target origin
        this.waitingWorker.postMessage(WORKER_MESSAGE_SKIP_WAITING);
      } catch {
        this.accepted = false;
        this.publish(FAILED_STATE);
      }
    }
  }

  private async acquirePresenceLock(
    lockName: string,
  ): Promise<(() => void) | null> {
    if (this.isDisposed() || !supportsLocks()) {
      return null;
    }
    const releaseState = { release: NOOP };
    const held = new Promise<void>((resolve) => {
      releaseState.release = resolve;
    });
    let releaseLock = NOOP;
    const acquired = new Promise<boolean>((resolve) => {
      const request = navigator.locks.request(lockName, () => {
        releaseLock = releaseState.release;
        resolve(true);
        return held;
      });
      void request.catch(() => {
        resolve(false);
      });
    });
    const lockHeld = await acquired;
    if (this.isDisposed() || !lockHeld) {
      releaseState.release();
      return null;
    }
    return () => {
      releaseLock();
    };
  }

  private isDisposed(): boolean {
    return this.disposed;
  }

  private enqueuePresence(task: () => Promise<void>): Promise<void> {
    const queued = this.presenceQueue.then(task, task).catch(() => undefined);
    this.presenceQueue = queued;
    return queued;
  }

  private async applyPresence(blocked: boolean): Promise<void> {
    if (this.isDisposed() || !supportsLocks()) {
      this.releaseLockNow();
      return;
    }
    const nextLock = await this.acquirePresenceLock(
      presenceLockName(this.options.pwa, this.tabId, blocked),
    );
    if (this.isDisposed()) {
      nextLock?.();
      return;
    }
    const previous = this.lockRelease;
    this.lockRelease = nextLock;
    previous?.();
  }

  private setPresence(blocked: boolean): Promise<void> {
    return this.enqueuePresence(() => this.applyPresence(blocked));
  }

  private releaseLockNow(): void {
    this.lockRelease?.();
    this.lockRelease = null;
  }

  private releasePresence(): Promise<void> {
    return this.enqueuePresence(() => {
      this.releaseLockNow();
      return Promise.resolve();
    });
  }

  private async queryClients(): Promise<readonly RemoteClient[]> {
    if (!supportsLocks()) {
      return [{ tabId: this.tabId, blocked: this.localBlocked }];
    }
    const snapshot = await navigator.locks.query().catch(() => null);
    if (snapshot === null) {
      return [{ tabId: this.tabId, blocked: this.localBlocked }];
    }
    const clients = new Map<string, boolean>();
    for (const lock of snapshot.held ?? []) {
      if (typeof lock.name !== "string") {
        continue;
      }
      const parsed = parsePresenceLockName(
        lock.name,
        this.options.pwa.clientLockPrefix,
      );
      if (parsed === null) {
        continue;
      }
      clients.set(
        parsed.tabId,
        (clients.get(parsed.tabId) ?? false) || parsed.blocked,
      );
    }
    clients.set(
      this.tabId,
      (clients.get(this.tabId) ?? false) || this.localBlocked,
    );
    return [...clients.entries()].map(([tabId, blocked]) => ({
      tabId,
      blocked,
    }));
  }

  private scheduleCoordinate(): void {
    if (!this.intent || this.disposed) {
      return;
    }
    if (this.coordinating) {
      this.coordinateAgain = true;
      return;
    }
    this.coordinating = true;
    void this.runCoordinate().finally(() => {
      this.coordinating = false;
      if (this.coordinateAgain) {
        this.coordinateAgain = false;
        this.scheduleCoordinate();
      }
    });
  }

  private canCoordinate(): boolean {
    return this.intent && !this.isDisposed();
  }

  private async runCoordinate(): Promise<void> {
    if (!this.canCoordinate()) {
      return;
    }
    const clients = await this.queryClients();
    if (!this.canCoordinate()) {
      return;
    }
    const blocked =
      clients.some((client) => client.blocked) ||
      this.options.getUnresolvedWork();
    if (blocked) {
      this.publish({ phase: "waiting", reason: "unresolved-work" });
      return;
    }
    this.requestId += 1;
    this.expected = new Map(
      clients.map((client) => [client.tabId, client.blocked]),
    );
    this.acks = new Map([[this.tabId, true]]);
    this.broadcast({
      type: "update-prepare",
      requestId: this.requestId,
    });
    if (this.allAcknowledged()) {
      await this.activate();
      return;
    }
    this.publish({
      phase: "waiting",
      reason: "unacknowledged-clients",
    });
  }

  private async activate(): Promise<void> {
    if (this.accepted || this.disposed) {
      return;
    }
    this.intent = false;
    this.accepted = true;
    this.broadcast({ type: "update-accepted" });
    this.publish(APPLYING_STATE);
    let worker = this.waitingWorker;
    if (worker === null) {
      const registration = await navigator.serviceWorker
        .getRegistration()
        .catch(() => undefined);
      worker = registration?.waiting ?? null;
      this.waitingWorker = worker;
    }
    if (worker !== null) {
      try {
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Worker.postMessage takes an optional transfer list, not a target origin
        worker.postMessage(WORKER_MESSAGE_SKIP_WAITING);
      } catch {
        this.accepted = false;
        this.publish(FAILED_STATE);
      }
      return;
    }
    this.broadcast({ type: "skip-waiting" });
  }
}
