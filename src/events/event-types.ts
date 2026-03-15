export type ToolName = 'codex';
export type CommandCategory = 'test' | 'build' | 'lint' | 'dev' | 'other';

export interface DeviceRegisteredEvent {
  type: 'device_registered';
  deviceId: string;
  userId: string | null;
  os: NodeJS.Platform;
  agentVersion: string;
  occurredAt: string;
}

export interface SessionStartedEvent {
  type: 'session_started';
  sessionId: string;
  tool: ToolName;
  deviceId: string;
  projectId: string;
  occurredAt: string;
}

export interface SessionHeartbeatEvent {
  type: 'session_heartbeat';
  sessionId: string;
  tool: ToolName;
  deviceId: string;
  projectId: string;
  activeSeconds: number;
  filesTouchedCount: number;
  languages: string[];
  occurredAt: string;
}

export interface CommandEvent {
  type: 'command_event';
  sessionId: string;
  tool: ToolName;
  projectId: string;
  commandCategory: CommandCategory;
  commandLabel: string;
  occurredAt: string;
}

export interface ProjectActivityEvent {
  type: 'project_activity';
  sessionId: string;
  projectId: string;
  filesChangedCount: number;
  fileTypes: string[];
  occurredAt: string;
}

export interface SessionEndedEvent {
  type: 'session_ended';
  sessionId: string;
  tool: ToolName;
  projectId: string;
  durationSeconds: number;
  occurredAt: string;
}

export type AgentEvent =
  | DeviceRegisteredEvent
  | SessionStartedEvent
  | SessionHeartbeatEvent
  | CommandEvent
  | ProjectActivityEvent
  | SessionEndedEvent;

export interface QueuedEvent {
  id: string;
  event: AgentEvent;
  attempts: number;
  nextAttemptAt: number;
}
