import { type Logger } from 'pino';

import { type AgentSettings } from '../config/settings.js';
import { type CodexActivitySnapshot } from '../detectors/codex-detector.js';
import { type ProjectInspector } from '../detectors/project-resolver.js';
import { EventFactory } from '../events/event-factory.js';
import { EventQueue } from '../events/event-queue.js';
import { type LocalDb } from '../storage/local-db.js';
import { type Clock } from '../utils/clock.js';

import {
  applyProjectScan,
  getSessionDurationSeconds,
  markHeartbeat,
  shouldEmitHeartbeat,
  shouldExpireSession,
  startSessionState,
  touchSessionState,
  type ActiveSessionState,
} from './state-machine.js';

export class SessionManager {
  private readonly sessions = new Map<string, ActiveSessionState>();

  public constructor(
    private readonly deps: {
      clock: Clock;
      heartbeatIntervalMs: number;
      idleTimeoutMs: number;
      inspector: ProjectInspector;
      queue: EventQueue;
      eventFactory: EventFactory;
      db: LocalDb;
      logger: Logger;
    },
  ) {}

  public async handleSnapshot(
    snapshot: CodexActivitySnapshot,
    settings: AgentSettings,
  ): Promise<void> {
    const nowMs = this.deps.clock.now();
    const nowIso = new Date(nowMs).toISOString();

    if (!settings.trackingEnabled || settings.paused) {
      await this.endAll(nowMs, nowIso);
      await this.persistRuntimeState(nowIso);
      return;
    }

    const activeProjectIds = new Set(snapshot.detections.map((detection) => detection.projectId));

    for (const detection of snapshot.detections) {
      let session = this.sessions.get(detection.projectId);
      if (!session) {
        const summary = await this.deps.inspector.summarizeProject(detection.projectRoot);
        session = startSessionState({
          projectId: detection.projectId,
          projectRoot: detection.projectRoot,
          projectName: detection.nameHint,
          startedAt: nowMs,
          languages: summary.languages,
          fileCount: summary.fileCount,
        });
        this.sessions.set(detection.projectId, session);
        await this.deps.queue.enqueue(
          this.deps.eventFactory.createSessionStarted(
            session.sessionId,
            session.projectId,
            nowIso,
          ),
        );
        await this.deps.db.recordProject(detection.projectId, detection.nameHint, nowIso);
      }

      this.sessions.set(detection.projectId, touchSessionState(session, nowMs, true));
    }

    for (const command of snapshot.commands) {
      const session = this.sessions.get(command.projectId);
      if (!session) {
        continue;
      }

      const commandKey = `${command.pid}:${command.category}:${command.label}`;
      if (session.seenCommandKeys.has(commandKey)) {
        continue;
      }

      session.seenCommandKeys.add(commandKey);
      await this.deps.queue.enqueue(
        this.deps.eventFactory.createCommandEvent(
          session.sessionId,
          session.projectId,
          command.category,
          command.label,
          command.occurredAt,
        ),
      );
    }

    for (const [projectId, session] of [...this.sessions.entries()]) {
      let nextSession = session;
      const activity = await this.deps.inspector.collectActivity(
        session.projectRoot,
        session.lastProjectScanAt,
      );

      if (activity.filesChangedCount > 0) {
        nextSession = applyProjectScan(nextSession, nowMs, true);
        await this.deps.queue.enqueue(
          this.deps.eventFactory.createProjectActivity(
            nextSession.sessionId,
            nextSession.projectId,
            activity.filesChangedCount,
            activity.fileTypes,
            nowIso,
          ),
        );
      } else {
        nextSession = applyProjectScan(nextSession, nowMs, false);
      }

      if (
        shouldEmitHeartbeat(nextSession, nowMs, this.deps.heartbeatIntervalMs)
      ) {
        await this.deps.queue.enqueue(
          this.deps.eventFactory.createHeartbeat(
            nextSession.sessionId,
            nextSession.projectId,
            getSessionDurationSeconds(nextSession, nowMs),
            activity.filesChangedCount,
            nextSession.languages,
            nowIso,
          ),
        );
        nextSession = markHeartbeat(nextSession, nowMs);
      }

      if (
        !activeProjectIds.has(projectId) &&
        shouldExpireSession(nextSession, nowMs, this.deps.idleTimeoutMs)
      ) {
        await this.endSession(nextSession, nowMs, nowIso);
        continue;
      }

      this.sessions.set(projectId, nextSession);
    }

    await this.persistRuntimeState(nowIso);
  }

  public async shutdown(): Promise<void> {
    const nowMs = this.deps.clock.now();
    const nowIso = new Date(nowMs).toISOString();
    await this.endAll(nowMs, nowIso);
    await this.persistRuntimeState(nowIso);
  }

  private async endAll(nowMs: number, nowIso: string): Promise<void> {
    for (const session of [...this.sessions.values()]) {
      await this.endSession(session, nowMs, nowIso);
    }
  }

  private async endSession(
    session: ActiveSessionState,
    nowMs: number,
    nowIso: string,
  ): Promise<void> {
    this.deps.logger.info(
      {
        projectId: session.projectId,
        sessionId: session.sessionId,
      },
      'ending session',
    );
    await this.deps.queue.enqueue(
      this.deps.eventFactory.createSessionEnded(
        session.sessionId,
        session.projectId,
        getSessionDurationSeconds(session, nowMs),
        nowIso,
      ),
    );
    this.sessions.delete(session.projectId);
  }

  private async persistRuntimeState(updatedAt: string): Promise<void> {
    await this.deps.db.writeRuntimeState({
      updatedAt,
      activeSessions: [...this.sessions.values()].map((session) => ({
        sessionId: session.sessionId,
        projectId: session.projectId,
        projectName: session.projectName,
        startedAt: new Date(session.startedAt).toISOString(),
        lastActivityAt: new Date(session.lastActivityAt).toISOString(),
      })),
    });
  }
}
