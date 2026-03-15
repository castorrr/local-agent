import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';
import pino from 'pino';

import { type AgentSettings } from '../src/config/settings.js';
import { EventFactory } from '../src/events/event-factory.js';
import { EventQueue } from '../src/events/event-queue.js';
import { SessionManager } from '../src/session/session-manager.js';
import { LocalDb } from '../src/storage/local-db.js';
import { type Clock } from '../src/utils/clock.js';
import {
  type ProjectActivity,
  type ProjectInspector,
  type ProjectSummary,
  type ResolvedProject,
} from '../src/detectors/project-resolver.js';

class MutableClock implements Clock {
  public constructor(private value: number) {}

  public now(): number {
    return this.value;
  }

  public nowIso(): string {
    return new Date(this.value).toISOString();
  }

  public advance(ms: number): void {
    this.value += ms;
  }
}

class FakeProjectInspector implements ProjectInspector {
  public nextActivity: ProjectActivity = {
    filesChangedCount: 0,
    fileTypes: [],
  };

  public async resolveFromCwd(cwd: string): Promise<ResolvedProject | null> {
    return {
      projectId: 'prj_demo',
      projectRoot: cwd,
      nameHint: 'demo',
    };
  }

  public async summarizeProject(_projectRoot: string): Promise<ProjectSummary> {
    return {
      fileCount: 5,
      languages: ['ts', 'md'],
    };
  }

  public async collectActivity(_projectRoot: string, _sinceMs: number): Promise<ProjectActivity> {
    const value = this.nextActivity;
    this.nextActivity = {
      filesChangedCount: 0,
      fileTypes: [],
    };
    return value;
  }
}

describe('SessionManager', () => {
  let db: LocalDb;
  let queue: EventQueue;
  let clock: MutableClock;
  let inspector: FakeProjectInspector;
  let manager: SessionManager;

  const settings: AgentSettings = {
    trackingEnabled: true,
    paused: false,
    syncEnabled: true,
    dryRun: false,
  };

  beforeEach(async () => {
    db = new LocalDb(await mkdtemp(join(tmpdir(), 'local-agent-test-')));
    await db.initialize();
    clock = new MutableClock(Date.parse('2026-03-15T10:00:00.000Z'));
    queue = new EventQueue(db, clock);
    await queue.initialize();
    inspector = new FakeProjectInspector();
    manager = new SessionManager({
      clock,
      heartbeatIntervalMs: 60000,
      idleTimeoutMs: 600000,
      inspector,
      queue,
      eventFactory: new EventFactory({
        deviceId: 'dev_123',
        agentVersion: '0.1.0',
      }),
      db,
      logger: pino({ enabled: false }),
    });
  });

  it('creates start and end events across the idle timeout', async () => {
    await manager.handleSnapshot(
      {
        observedAt: clock.nowIso(),
        observedAtMs: clock.now(),
        detections: [
          {
            projectId: 'prj_demo',
            projectRoot: '/workspace/demo',
            nameHint: 'demo',
            sourcePid: 42,
          },
        ],
        commands: [],
      },
      settings,
    );

    clock.advance(601000);
    await manager.handleSnapshot(
      {
        observedAt: clock.nowIso(),
        observedAtMs: clock.now(),
        detections: [],
        commands: [],
      },
      settings,
    );

    const events = (await queue.getEntries()).map((entry) => entry.event.type);
    expect(events).toContain('session_started');
    expect(events).toContain('session_ended');
  });

  it('emits project activity when files change', async () => {
    await manager.handleSnapshot(
      {
        observedAt: clock.nowIso(),
        observedAtMs: clock.now(),
        detections: [
          {
            projectId: 'prj_demo',
            projectRoot: '/workspace/demo',
            nameHint: 'demo',
            sourcePid: 42,
          },
        ],
        commands: [],
      },
      settings,
    );

    inspector.nextActivity = {
      filesChangedCount: 2,
      fileTypes: ['ts'],
    };
    clock.advance(61000);

    await manager.handleSnapshot(
      {
        observedAt: clock.nowIso(),
        observedAtMs: clock.now(),
        detections: [
          {
            projectId: 'prj_demo',
            projectRoot: '/workspace/demo',
            nameHint: 'demo',
            sourcePid: 42,
          },
        ],
        commands: [],
      },
      settings,
    );

    const events = (await queue.getEntries()).map((entry) => entry.event.type);
    expect(events).toContain('project_activity');
    expect(events).toContain('session_heartbeat');
  });
});
