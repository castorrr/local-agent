import { type CommandCategory } from '../events/event-types.js';

import {
  type ProcessObserver,
  type ObservedProcess,
} from './process-observer.js';
import {
  type ProjectInspector,
  type ResolvedProject,
} from './project-resolver.js';

export interface DetectedProjectActivity extends ResolvedProject {
  sourcePid: number;
}

export interface DetectedCommandActivity {
  projectId: string;
  pid: number;
  category: CommandCategory;
  label: string;
  occurredAt: string;
}

export interface CodexActivitySnapshot {
  observedAt: string;
  observedAtMs: number;
  detections: DetectedProjectActivity[];
  commands: DetectedCommandActivity[];
}

export class CodexDetector {
  public constructor(
    private readonly observer: ProcessObserver,
    private readonly inspector: ProjectInspector,
  ) {}

  public async poll(now = new Date()): Promise<CodexActivitySnapshot> {
    const processes = await this.observer.listProcesses();
    const activeProjects = new Map<string, DetectedProjectActivity>();

    for (const process of processes) {
      if (!looksLikeCodexProcess(process)) {
        continue;
      }

      const cwd = await this.observer.getProcessCwd(process.pid);
      if (!cwd) {
        continue;
      }

      const project = await this.inspector.resolveFromCwd(cwd);
      if (!project || activeProjects.has(project.projectId)) {
        continue;
      }

      activeProjects.set(project.projectId, {
        ...project,
        sourcePid: process.pid,
      });
    }

    const detections = [...activeProjects.values()];
    const commands: DetectedCommandActivity[] = [];

    if (detections.length > 0) {
      for (const process of processes) {
        if (looksLikeCodexProcess(process)) {
          continue;
        }

        const category = classifyCommand(process.args);
        if (!category) {
          continue;
        }

        const cwd = await this.observer.getProcessCwd(process.pid);
        if (!cwd) {
          continue;
        }

        const project = detections.find((candidate) =>
          cwd === candidate.projectRoot || cwd.startsWith(`${candidate.projectRoot}/`),
        );
        if (!project) {
          continue;
        }

        commands.push({
          projectId: project.projectId,
          pid: process.pid,
          category,
          label: sanitizeCommandLabel(process.args),
          occurredAt: now.toISOString(),
        });
      }
    }

    return {
      observedAt: now.toISOString(),
      observedAtMs: now.getTime(),
      detections,
      commands,
    };
  }
}

function looksLikeCodexProcess(process: ObservedProcess): boolean {
  const haystack = `${process.command} ${process.args}`.toLowerCase();
  return /\bcodex\b/.test(haystack);
}

function classifyCommand(commandLine: string): CommandCategory | null {
  const normalized = commandLine.toLowerCase();
  if (/\b(test|vitest|jest|pytest|gradlew test|gradle test)\b/.test(normalized)) {
    return 'test';
  }

  if (/\b(build|next build|ng build|vite build|tsc)\b/.test(normalized)) {
    return 'build';
  }

  if (/\b(lint|eslint)\b/.test(normalized)) {
    return 'lint';
  }

  if (/\b(dev|serve|start|next dev|ng serve|vite)\b/.test(normalized)) {
    return 'dev';
  }

  return null;
}

function sanitizeCommandLabel(commandLine: string): string {
  const tokens = commandLine
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean)
    .filter((token) => !token.startsWith('-'))
    .map((token) => token.replace(/^.*\//, ''))
    .slice(0, 3);

  return tokens.join(' ').slice(0, 80) || 'command';
}

export const codexDetectorInternals = {
  classifyCommand,
  looksLikeCodexProcess,
  sanitizeCommandLabel,
};
