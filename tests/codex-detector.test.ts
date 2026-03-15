import { describe, expect, it } from 'vitest';

import { CodexDetector } from '../src/detectors/codex-detector.js';
import { type ProcessObserver } from '../src/detectors/process-observer.js';
import {
  type ProjectActivity,
  type ProjectInspector,
  type ProjectSummary,
  type ResolvedProject,
} from '../src/detectors/project-resolver.js';

class FakeProcessObserver implements ProcessObserver {
  public constructor(
    private readonly processes: Array<{
      pid: number;
      command: string;
      args: string;
      cwd: string | null;
    }>,
  ) {}

  public async listProcesses() {
    return this.processes.map(({ cwd: _cwd, ...process }) => process);
  }

  public async getProcessCwd(pid: number): Promise<string | null> {
    return this.processes.find((process) => process.pid === pid)?.cwd ?? null;
  }
}

class FakeProjectInspector implements ProjectInspector {
  public async resolveFromCwd(cwd: string): Promise<ResolvedProject | null> {
    return {
      projectId: 'prj_demo',
      projectRoot: cwd,
      nameHint: 'demo',
    };
  }

  public async summarizeProject(_projectRoot: string): Promise<ProjectSummary> {
    return {
      fileCount: 1,
      languages: ['ts'],
    };
  }

  public async collectActivity(_projectRoot: string, _sinceMs: number): Promise<ProjectActivity> {
    return {
      filesChangedCount: 0,
      fileTypes: [],
    };
  }
}

describe('CodexDetector', () => {
  it('detects a codex process and related commands in the same project', async () => {
    const detector = new CodexDetector(
      new FakeProcessObserver([
        {
          pid: 10,
          command: 'codex',
          args: 'codex',
          cwd: '/workspace/demo',
        },
        {
          pid: 11,
          command: 'node',
          args: 'npm test',
          cwd: '/workspace/demo',
        },
      ]),
      new FakeProjectInspector(),
    );

    const snapshot = await detector.poll(new Date('2026-03-15T10:00:00.000Z'));

    expect(snapshot.detections).toHaveLength(1);
    expect(snapshot.detections[0]?.projectId).toBe('prj_demo');
    expect(snapshot.commands).toHaveLength(1);
    expect(snapshot.commands[0]?.category).toBe('test');
  });
});
