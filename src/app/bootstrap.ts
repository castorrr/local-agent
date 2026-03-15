import { loadEnv } from '../config/env.js';
import { SettingsStore } from '../config/settings.js';
import { CodexDetector } from '../detectors/codex-detector.js';
import { FileSystemProjectResolver } from '../detectors/project-resolver.js';
import { PsProcessObserver } from '../detectors/process-observer.js';
import { EventFactory } from '../events/event-factory.js';
import { EventQueue } from '../events/event-queue.js';
import { SessionManager } from '../session/session-manager.js';
import { LocalDb } from '../storage/local-db.js';
import { ApiClient } from '../sync/api-client.js';
import { RetryPolicy } from '../sync/retry-policy.js';
import { SyncWorker } from '../sync/sync-worker.js';
import { systemClock } from '../utils/clock.js';
import { createLogger } from '../utils/logger.js';
import { TokenStore } from '../auth/token-store.js';

import { registerShutdownHooks } from './shutdown.js';

export interface BootstrapOptions {
  dryRun?: boolean;
  once?: boolean;
}

export async function bootstrapApp(options: BootstrapOptions = {}): Promise<{
  close: () => Promise<void>;
}> {
  const env = loadEnv();
  const db = new LocalDb(env.dataDir);
  await db.initialize();

  const settingsStore = new SettingsStore(db);
  const tokenStore = new TokenStore(db);
  const logger = createLogger('local-agent', env.LOCAL_AGENT_LOG_LEVEL);
  const device = await db.getOrCreateDeviceId();

  const queue = new EventQueue(db, systemClock);
  await queue.initialize();

  const eventFactory = new EventFactory({
    deviceId: device.deviceId,
    agentVersion: env.LOCAL_AGENT_VERSION,
  });
  const auth = await tokenStore.get();
  if (device.isNew) {
    await queue.enqueue(
      eventFactory.createDeviceRegistered(auth.userId, systemClock.nowIso()),
    );
  }

  const inspector = new FileSystemProjectResolver();
  const detector = new CodexDetector(new PsProcessObserver(), inspector);
  const manager = new SessionManager({
    clock: systemClock,
    heartbeatIntervalMs: env.LOCAL_AGENT_HEARTBEAT_INTERVAL_MS,
    idleTimeoutMs: env.LOCAL_AGENT_IDLE_TIMEOUT_MS,
    inspector,
    queue,
    eventFactory,
    db,
    logger,
  });
  const syncWorker = new SyncWorker({
    queue,
    apiClient: new ApiClient(env.LOCAL_AGENT_API_URL, logger),
    retryPolicy: new RetryPolicy(),
    logger,
    deviceId: device.deviceId,
  });

  const getRuntimeSettings = async () => {
    const settings = await settingsStore.load();
    return options.dryRun ? { ...settings, dryRun: true } : settings;
  };

  const poll = async (): Promise<void> => {
    const settings = await getRuntimeSettings();
    const snapshot = await detector.poll(new Date(systemClock.now()));
    await manager.handleSnapshot(snapshot, settings);
  };

  const flush = async (): Promise<void> => {
    const settings = await getRuntimeSettings();
    const authState = await tokenStore.get();
    await syncWorker.flush({
      auth: authState,
      dryRun: settings.dryRun,
      syncEnabled: settings.syncEnabled,
    });
  };

  logger.info(
    {
      dataDir: db.getDataDir(),
      dryRun: options.dryRun ?? false,
      pollIntervalMs: env.LOCAL_AGENT_POLL_INTERVAL_MS,
      heartbeatIntervalMs: env.LOCAL_AGENT_HEARTBEAT_INTERVAL_MS,
      idleTimeoutMs: env.LOCAL_AGENT_IDLE_TIMEOUT_MS,
    },
    'agent bootstrapped',
  );

  await poll();
  await flush();

  if (options.once) {
    return {
      close: async () => {
        await manager.shutdown();
        await flush();
      },
    };
  }

  const pollTimer = setInterval(() => {
    void poll();
  }, env.LOCAL_AGENT_POLL_INTERVAL_MS);

  const syncTimer = setInterval(() => {
    void flush();
  }, env.LOCAL_AGENT_SYNC_INTERVAL_MS);

  const close = async (): Promise<void> => {
    clearInterval(pollTimer);
    clearInterval(syncTimer);
    await manager.shutdown();
    await flush();
  };

  registerShutdownHooks(logger, close);

  return { close };
}
