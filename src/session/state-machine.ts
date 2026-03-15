import { createEntityId } from '../utils/hash.js';

export interface ActiveSessionState {
  sessionId: string;
  projectId: string;
  projectRoot: string;
  projectName: string;
  startedAt: number;
  lastActivityAt: number;
  lastProcessSeenAt: number;
  lastProjectScanAt: number;
  lastHeartbeatAt: number;
  languages: string[];
  fileCount: number;
  seenCommandKeys: Set<string>;
}

export function startSessionState(input: {
  projectId: string;
  projectRoot: string;
  projectName: string;
  startedAt: number;
  languages: string[];
  fileCount: number;
}): ActiveSessionState {
  return {
    sessionId: createEntityId('ses'),
    projectId: input.projectId,
    projectRoot: input.projectRoot,
    projectName: input.projectName,
    startedAt: input.startedAt,
    lastActivityAt: input.startedAt,
    lastProcessSeenAt: input.startedAt,
    lastProjectScanAt: input.startedAt,
    lastHeartbeatAt: input.startedAt,
    languages: input.languages,
    fileCount: input.fileCount,
    seenCommandKeys: new Set<string>(),
  };
}

export function touchSessionState(
  session: ActiveSessionState,
  observedAt: number,
  processSeen: boolean,
): ActiveSessionState {
  return {
    ...session,
    lastActivityAt: observedAt,
    lastProcessSeenAt: processSeen ? observedAt : session.lastProcessSeenAt,
  };
}

export function applyProjectScan(
  session: ActiveSessionState,
  observedAt: number,
  filesTouched: boolean,
): ActiveSessionState {
  return {
    ...session,
    lastProjectScanAt: observedAt,
    lastActivityAt: filesTouched ? observedAt : session.lastActivityAt,
  };
}

export function markHeartbeat(
  session: ActiveSessionState,
  observedAt: number,
): ActiveSessionState {
  return {
    ...session,
    lastHeartbeatAt: observedAt,
  };
}

export function shouldEmitHeartbeat(
  session: ActiveSessionState,
  now: number,
  intervalMs: number,
): boolean {
  return now - session.lastHeartbeatAt >= intervalMs;
}

export function shouldExpireSession(
  session: ActiveSessionState,
  now: number,
  idleTimeoutMs: number,
): boolean {
  return now - session.lastActivityAt >= idleTimeoutMs;
}

export function getSessionDurationSeconds(
  session: ActiveSessionState,
  now: number,
): number {
  return Math.max(1, Math.floor((now - session.startedAt) / 1000));
}
