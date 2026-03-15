# Local Agent Plan

## Purpose

Build a standalone Node.js + TypeScript local agent that captures privacy-safe AI workflow metadata from a developer's machine and syncs it to a SaaS backend. The first supported tool is Codex. The agent should detect sessions automatically after explicit user opt-in, avoid disrupting the developer's workflow, and never collect raw prompts or source code by default.

## Product Goal

The local agent is the ingestion layer for the AI portfolio product.

It should answer:

- When did the developer use Codex?
- For how long?
- In what project context?
- What kind of activity happened during the session?
- What metadata can safely be shown in the portfolio?

It should not try to answer:

- What exact prompt did the user write?
- What exact code did the AI generate?
- Whether the AI wrote specific lines of code with perfect attribution

## Project Scope

### In Scope for v1

- Standalone Node project under `local-agent/`
- Background agent runtime
- User authentication to the SaaS
- Local settings and consent state
- Codex-first session detection
- Session lifecycle management
- Event queue and sync client
- Privacy-safe metadata capture
- Local logging and dry-run mode
- Basic automated tests for session state transitions

### Out of Scope for v1

- GUI-heavy desktop app
- Multi-tool support beyond Codex
- Prompt capture
- Code capture
- GitHub integration
- Enterprise admin analytics
- Cross-device session merging
- Fine-grained per-line attribution

## Success Criteria

The first version is successful if it can reliably do the following on a single developer machine:

- detect Codex activity
- create a session with start and end timestamps
- associate the session with a project fingerprint
- collect basic metadata during the session
- sync events to a backend or print them in dry-run mode
- let the user pause or disable tracking
- avoid collecting sensitive content by default

## Recommended Stack

### Runtime

- Node.js 22 LTS
- TypeScript

### Core Packages

- `tsx` for local development
- `typescript` for compilation
- `zod` for env and payload validation
- `pino` for structured logs
- `undici` or native `fetch` for HTTP calls
- `chokidar` only if filesystem watching becomes necessary
- `vitest` for tests
- `eslint` for linting
- `prettier` for formatting

### Why Node.js

- Shared language with the SaaS if the web app is built in Next.js/TypeScript
- Easier reuse of types across frontend, backend, and agent
- Good ergonomics for file, process, and HTTP-heavy tooling
- Fastest path for a solo founder building the full stack

## Proposed Directory Structure

```text
local-agent/
  package.json
  tsconfig.json
  .gitignore
  .env.example
  README.md
  src/
    index.ts
    app/
      bootstrap.ts
      shutdown.ts
    config/
      env.ts
      settings.ts
    auth/
      session.ts
      token-store.ts
    detectors/
      codex-detector.ts
      process-observer.ts
      project-resolver.ts
    session/
      session-manager.ts
      idle-timer.ts
      state-machine.ts
    events/
      event-types.ts
      event-factory.ts
      event-queue.ts
    sync/
      api-client.ts
      sync-worker.ts
      retry-policy.ts
    storage/
      local-db.ts
      files.ts
    commands/
      dev.ts
      start.ts
      status.ts
      login.ts
    utils/
      clock.ts
      hash.ts
      logger.ts
  tests/
    session-manager.test.ts
    state-machine.test.ts
    codex-detector.test.ts
```

## Architecture Overview

```text
Codex activity on machine
  -> detector layer
  -> session manager
  -> event factory
  -> local queue
  -> sync worker
  -> SaaS ingestion API
```

### Component Responsibilities

#### Detector Layer

Observes local machine signals that suggest Codex is active.

Primary responsibilities:

- detect Codex process presence
- infer active project root
- emit normalized internal activity signals

#### Session Manager

Owns the session lifecycle.

Primary responsibilities:

- start a session
- keep it alive while activity continues
- end it after timeout or process exit
- maintain a single active Codex session per project in v1

#### Event Factory

Transforms internal state changes into stable event payloads.

Primary responsibilities:

- generate `session_started`
- generate `session_heartbeat`
- generate `project_activity`
- generate `command_event`
- generate `session_ended`

#### Local Queue

Stores outbound events before sync.

Primary responsibilities:

- persist events locally
- retry sending when offline
- preserve event ordering per session

#### Sync Worker

Uploads queued events to the backend.

Primary responsibilities:

- authenticate requests
- batch events
- handle retries and backoff
- mark events as delivered

## Consent and Privacy Model

The agent must be explicitly enabled by the user. Tracking should be transparent and revocable.

### Required User Controls

- sign in to the SaaS
- enable Codex tracking
- pause tracking
- delete local data
- choose whether sync is active

### Default Data Policy

Collect by default:

- tool name
- start time
- end time
- duration
- project fingerprint
- language summary
- file counts
- command category counts like test or build

Do not collect by default:

- raw prompts
- prompt titles
- code contents
- file contents
- full local paths
- secrets

### Project Privacy

Use a hashed project fingerprint internally. Let the user rename the project in the SaaS if they want it displayed publicly.

## Session Detection Strategy

Use pragmatic heuristics for v1. Do not over-engineer attribution.

### Session Start Conditions

Open a session when:

- Codex process is detected
- tracking is enabled
- a project root can be inferred
- no active session exists for that project

### Session Alive Conditions

Keep the session active while either of these remain true:

- Codex process is still active
- related project activity continues within a short window

### Session End Conditions

Close a session when:

- Codex process exits and no relevant activity follows for 10 minutes
- tracking is disabled
- the agent shuts down cleanly

### Initial Heuristics

- poll for Codex process every 5 to 10 seconds
- infer project root from current working directory or nearby file activity
- emit heartbeat every 60 seconds while active
- end the session after 10 minutes of inactivity

## Event Model

The event schema should be stable from day one even if implementation details change later.

### `device_registered`

```json
{
  "type": "device_registered",
  "deviceId": "dev_123",
  "userId": "usr_123",
  "os": "linux",
  "agentVersion": "0.1.0",
  "occurredAt": "2026-03-15T10:00:00.000Z"
}
```

### `session_started`

```json
{
  "type": "session_started",
  "sessionId": "ses_123",
  "tool": "codex",
  "deviceId": "dev_123",
  "projectId": "prj_123",
  "occurredAt": "2026-03-15T10:05:00.000Z"
}
```

### `session_heartbeat`

```json
{
  "type": "session_heartbeat",
  "sessionId": "ses_123",
  "tool": "codex",
  "deviceId": "dev_123",
  "projectId": "prj_123",
  "activeSeconds": 60,
  "filesTouchedCount": 4,
  "languages": ["ts", "tsx"],
  "occurredAt": "2026-03-15T10:06:00.000Z"
}
```

### `command_event`

```json
{
  "type": "command_event",
  "sessionId": "ses_123",
  "tool": "codex",
  "projectId": "prj_123",
  "commandCategory": "test",
  "commandLabel": "pnpm test",
  "occurredAt": "2026-03-15T10:07:00.000Z"
}
```

### `project_activity`

```json
{
  "type": "project_activity",
  "sessionId": "ses_123",
  "projectId": "prj_123",
  "filesChangedCount": 3,
  "fileTypes": ["ts", "md"],
  "occurredAt": "2026-03-15T10:08:00.000Z"
}
```

### `session_ended`

```json
{
  "type": "session_ended",
  "sessionId": "ses_123",
  "tool": "codex",
  "projectId": "prj_123",
  "durationSeconds": 1800,
  "occurredAt": "2026-03-15T10:35:00.000Z"
}
```

## Local State Model

The agent needs a small amount of local state.

### Persistent State

- user auth token
- device ID
- agent settings
- queued outbound events
- known project fingerprints

### In-Memory State

- current active session
- last observed Codex activity timestamp
- heartbeat timer
- sync worker state

## MVP Commands

Provide a small CLI surface for development and early users.

- `npm run dev`
- `npm run build`
- `npm run start`
- `npm run test`
- `npm run lint`
- `npm run login`
- `npm run status`
- `npm run dry-run`

### Command Purposes

- `login` authenticates the agent with the SaaS
- `status` shows whether tracking is enabled and if a session is active
- `dry-run` prints events to stdout instead of syncing them

## Initial Implementation Phases

### Phase 1: Project Bootstrap

Deliverables:

- create `local-agent/`
- initialize Node + TypeScript
- add scripts, linting, and test setup
- add README and `.env.example`

Exit criteria:

- project installs and builds successfully
- `npm run dev` starts the app

### Phase 2: Core App Shell

Deliverables:

- bootstrap entrypoint
- config loading
- structured logging
- local settings storage
- clean shutdown handling

Exit criteria:

- app starts cleanly
- app logs health and configuration state

### Phase 3: Codex Detection Prototype

Deliverables:

- process observer
- Codex detector
- simple project resolver
- active session heuristics

Exit criteria:

- app can detect Codex activity locally
- app can open and close a session in dry-run mode

### Phase 4: Session and Event Pipeline

Deliverables:

- state machine for session lifecycle
- event generation
- local queue persistence

Exit criteria:

- sessions produce stable event streams
- events survive restart if unsent

### Phase 5: Sync to Backend

Deliverables:

- API client
- authentication headers
- retry and backoff policy
- delivery acknowledgments

Exit criteria:

- queued events arrive at backend successfully
- failed sync retries safely

### Phase 6: Hardening

Deliverables:

- fixture-based tests
- dry-run UX
- local debug logging
- pause and disable tracking

Exit criteria:

- core state transitions are covered by tests
- user can inspect and control tracking behavior

## Testing Plan

### Unit Tests

- session state transitions
- timeout handling
- event payload construction
- project fingerprint generation

### Integration Tests

- detector emits activity signal
- session manager opens session
- events are queued and drained
- sync worker retries failures

### Manual Tests

- start Codex and confirm session starts
- stop activity and confirm session ends after timeout
- run dry-run mode and inspect emitted events
- disable tracking and verify no new events are created

## Risks and Mitigations

### Risk: Codex detection is brittle

Mitigation:

- start with minimal process-based heuristics
- isolate detector logic behind interfaces
- build dry-run tooling to inspect behavior quickly

### Risk: Privacy concerns reduce adoption

Mitigation:

- metadata only by default
- clear consent model
- no prompt or code capture
- local project hashing

### Risk: Event volume grows too quickly

Mitigation:

- use coarse heartbeats
- batch syncs
- keep payloads small

### Risk: The resulting portfolio signal feels weak

Mitigation:

- focus on session quality metrics, not volume alone
- let users annotate notable sessions later
- keep the event schema open to future enrichment

## Recommended Milestone Order

1. Bootstrap `local-agent/`
2. Implement dry-run shell
3. Detect Codex activity
4. Create session lifecycle
5. Emit and persist events
6. Sync events to a local or staging API
7. Build the first dashboard view in the SaaS

## Deliverables for the First Build Sprint

At the end of the first sprint, the repository should contain:

- a working Node + TypeScript local agent project
- a Codex detector prototype
- a session manager with idle timeout
- JSON event output in dry-run mode
- tests for session start and end transitions
- a clear README with setup instructions

## Notes for Future Versions

- add more tools through adapter interfaces
- support optional GitHub correlation later if needed
- allow user annotations per session
- add a minimal desktop UI only after background tracking works well
- move sensitive settings into OS-native credential storage if needed
