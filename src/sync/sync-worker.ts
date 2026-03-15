import { type Logger } from 'pino';

import { type AuthSession } from '../auth/session.js';
import { EventQueue } from '../events/event-queue.js';

import { ApiClient } from './api-client.js';
import { RetryPolicy } from './retry-policy.js';

export class SyncWorker {
  public constructor(
    private readonly deps: {
      queue: EventQueue;
      apiClient: ApiClient;
      retryPolicy: RetryPolicy;
      logger: Logger;
      deviceId: string;
    },
  ) {}

  public async flush(options: {
    auth: AuthSession;
    dryRun: boolean;
    syncEnabled: boolean;
  }): Promise<void> {
    const batch = await this.deps.queue.peekReady(50);
    if (batch.length === 0) {
      return;
    }

    if (options.dryRun) {
      for (const entry of batch) {
        // Printing newline-delimited JSON keeps dry-run output stream-friendly.
        console.log(JSON.stringify(entry.event));
      }
      await this.deps.queue.markDelivered(batch.map((entry) => entry.id));
      return;
    }

    if (!options.syncEnabled) {
      this.deps.logger.debug('sync disabled; keeping events queued');
      return;
    }

    if (!options.auth.token) {
      this.deps.logger.debug('no auth token available; keeping events queued');
      return;
    }

    if (!this.deps.apiClient.isConfigured()) {
      this.deps.logger.debug('no API URL configured; keeping events queued');
      return;
    }

    try {
      await this.deps.apiClient.sendEvents(
        options.auth.token,
        this.deps.deviceId,
        batch.map((entry) => entry.event),
      );
      await this.deps.queue.markDelivered(batch.map((entry) => entry.id));
    } catch (error) {
      const attempts = Math.max(...batch.map((entry) => entry.attempts + 1));
      await this.deps.queue.markRetry(
        batch.map((entry) => entry.id),
        this.deps.retryPolicy.getDelayMs(attempts),
      );
      this.deps.logger.warn({ error }, 'sync attempt failed');
    }
  }
}
