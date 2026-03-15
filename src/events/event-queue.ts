import { createEntityId } from '../utils/hash.js';
import { type Clock } from '../utils/clock.js';
import { type LocalDb } from '../storage/local-db.js';

import { type AgentEvent, type QueuedEvent } from './event-types.js';

export class EventQueue {
  private entries: QueuedEvent[] = [];

  public constructor(
    private readonly db: LocalDb,
    private readonly clock: Clock,
  ) {}

  public async initialize(): Promise<void> {
    this.entries = await this.db.readQueue();
  }

  public async enqueue(event: AgentEvent): Promise<void> {
    this.entries.push({
      id: createEntityId('evt'),
      event,
      attempts: 0,
      nextAttemptAt: this.clock.now(),
    });
    await this.persist();
  }

  public async peekReady(limit: number): Promise<QueuedEvent[]> {
    const now = this.clock.now();
    return this.entries
      .filter((entry) => entry.nextAttemptAt <= now)
      .slice(0, limit);
  }

  public async markDelivered(ids: string[]): Promise<void> {
    const idSet = new Set(ids);
    this.entries = this.entries.filter((entry) => !idSet.has(entry.id));
    await this.persist();
  }

  public async markRetry(ids: string[], delayMs: number): Promise<void> {
    const idSet = new Set(ids);
    const nextAttemptAt = this.clock.now() + delayMs;
    this.entries = this.entries.map((entry) =>
      idSet.has(entry.id)
        ? {
            ...entry,
            attempts: entry.attempts + 1,
            nextAttemptAt,
          }
        : entry,
    );
    await this.persist();
  }

  public async getSize(): Promise<number> {
    return this.entries.length;
  }

  public async getEntries(): Promise<QueuedEvent[]> {
    return [...this.entries];
  }

  private async persist(): Promise<void> {
    await this.db.writeQueue(this.entries);
  }
}
