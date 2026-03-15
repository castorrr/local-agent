import { platform } from 'node:os';

import {
  type CommandCategory,
  type CommandEvent,
  type DeviceRegisteredEvent,
  type ProjectActivityEvent,
  type SessionEndedEvent,
  type SessionHeartbeatEvent,
  type SessionStartedEvent,
} from './event-types.js';

export class EventFactory {
  public constructor(
    private readonly context: {
      deviceId: string;
      agentVersion: string;
    },
  ) {}

  public createDeviceRegistered(
    userId: string | null,
    occurredAt: string,
  ): DeviceRegisteredEvent {
    return {
      type: 'device_registered',
      deviceId: this.context.deviceId,
      userId,
      os: platform(),
      agentVersion: this.context.agentVersion,
      occurredAt,
    };
  }

  public createSessionStarted(
    sessionId: string,
    projectId: string,
    occurredAt: string,
  ): SessionStartedEvent {
    return {
      type: 'session_started',
      sessionId,
      tool: 'codex',
      deviceId: this.context.deviceId,
      projectId,
      occurredAt,
    };
  }

  public createHeartbeat(
    sessionId: string,
    projectId: string,
    activeSeconds: number,
    filesTouchedCount: number,
    languages: string[],
    occurredAt: string,
  ): SessionHeartbeatEvent {
    return {
      type: 'session_heartbeat',
      sessionId,
      tool: 'codex',
      deviceId: this.context.deviceId,
      projectId,
      activeSeconds,
      filesTouchedCount,
      languages,
      occurredAt,
    };
  }

  public createCommandEvent(
    sessionId: string,
    projectId: string,
    commandCategory: CommandCategory,
    commandLabel: string,
    occurredAt: string,
  ): CommandEvent {
    return {
      type: 'command_event',
      sessionId,
      tool: 'codex',
      projectId,
      commandCategory,
      commandLabel,
      occurredAt,
    };
  }

  public createProjectActivity(
    sessionId: string,
    projectId: string,
    filesChangedCount: number,
    fileTypes: string[],
    occurredAt: string,
  ): ProjectActivityEvent {
    return {
      type: 'project_activity',
      sessionId,
      projectId,
      filesChangedCount,
      fileTypes,
      occurredAt,
    };
  }

  public createSessionEnded(
    sessionId: string,
    projectId: string,
    durationSeconds: number,
    occurredAt: string,
  ): SessionEndedEvent {
    return {
      type: 'session_ended',
      sessionId,
      tool: 'codex',
      projectId,
      durationSeconds,
      occurredAt,
    };
  }
}
