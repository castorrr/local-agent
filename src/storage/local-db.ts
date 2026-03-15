import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

import { type AuthSession } from '../auth/session.js';
import { type AgentSettings } from '../config/settings.js';
import { type QueuedEvent } from '../events/event-types.js';

import { ensureDirectory, readJsonFile, writeJsonFile } from './files.js';

export interface KnownProject {
  projectId: string;
  nameHint: string;
  lastSeenAt: string;
}

export interface RuntimeSessionSnapshot {
  sessionId: string;
  projectId: string;
  projectName: string;
  startedAt: string;
  lastActivityAt: string;
}

export interface RuntimeState {
  updatedAt: string | null;
  activeSessions: RuntimeSessionSnapshot[];
}

interface DeviceRecord {
  deviceId: string;
}

export class LocalDb {
  public constructor(private readonly dataDir: string) {}

  public async initialize(): Promise<void> {
    await ensureDirectory(this.dataDir);
  }

  public getDataDir(): string {
    return this.dataDir;
  }

  public async getOrCreateDeviceId(): Promise<{ deviceId: string; isNew: boolean }> {
    const path = this.filePath('device.json');
    const existing = await this.readDeviceRecord();
    if (existing?.deviceId) {
      return {
        deviceId: existing.deviceId,
        isNew: false,
      };
    }

    const deviceId = `dev_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
    await writeJsonFile(path, { deviceId });

    return { deviceId, isNew: true };
  }

  public async readDeviceId(): Promise<string | null> {
    const existing = await this.readDeviceRecord();
    return existing?.deviceId ?? null;
  }

  public async readSettings(): Promise<Partial<AgentSettings>> {
    return readJsonFile(this.filePath('settings.json'), {});
  }

  public async writeSettings(settings: AgentSettings): Promise<void> {
    await writeJsonFile(this.filePath('settings.json'), settings);
  }

  public async readAuth(): Promise<AuthSession | null> {
    return readJsonFile(this.filePath('auth.json'), null);
  }

  public async writeAuth(auth: AuthSession): Promise<void> {
    await writeJsonFile(this.filePath('auth.json'), auth);
  }

  public async readQueue(): Promise<QueuedEvent[]> {
    return readJsonFile(this.filePath('queue.json'), []);
  }

  public async writeQueue(queue: QueuedEvent[]): Promise<void> {
    await writeJsonFile(this.filePath('queue.json'), queue);
  }

  public async readProjects(): Promise<KnownProject[]> {
    return readJsonFile(this.filePath('projects.json'), []);
  }

  public async recordProject(projectId: string, nameHint: string, occurredAt: string): Promise<void> {
    const projects = await this.readProjects();
    const existing = projects.find((project) => project.projectId === projectId);

    if (existing) {
      existing.nameHint = nameHint;
      existing.lastSeenAt = occurredAt;
    } else {
      projects.push({
        projectId,
        nameHint,
        lastSeenAt: occurredAt,
      });
    }

    await writeJsonFile(this.filePath('projects.json'), projects);
  }

  public async readRuntimeState(): Promise<RuntimeState> {
    return readJsonFile(this.filePath('runtime-state.json'), {
      updatedAt: null,
      activeSessions: [],
    });
  }

  public async writeRuntimeState(state: RuntimeState): Promise<void> {
    await writeJsonFile(this.filePath('runtime-state.json'), state);
  }

  private filePath(name: string): string {
    return join(this.dataDir, name);
  }

  private async readDeviceRecord(): Promise<DeviceRecord | null> {
    return readJsonFile<DeviceRecord | null>(this.filePath('device.json'), null);
  }
}
