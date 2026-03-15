# Local Agent

Privacy-safe local ingestion agent for Codex usage metadata.

## What it does

- detects Codex sessions from local process activity
- infers a project root and stores only a hashed project fingerprint
- emits `session_started`, `session_heartbeat`, `project_activity`, `command_event`, and `session_ended`
- persists events locally, then either syncs them to an API or prints them in dry-run mode

It does not capture prompts, source code, file contents, or full local paths.

## Requirements

- Node.js 22+
- Linux for the current process detection implementation (`ps` + `/proc`)

## Setup

```bash
cd local-agent
npm install
cp .env.example .env
```

Set `LOCAL_AGENT_API_URL` if you want live sync. Otherwise use dry-run mode.

## Commands

```bash
npm run dev
npm run build
npm run start
npm run test
npm run lint
npm run login -- --token=YOUR_TOKEN --user-id=YOUR_USER_ID
npm run status
npm run dry-run
```

`npm run dev` starts the agent in dry-run mode by default for safety.

## Data storage

By default the agent stores local state in:

```text
~/.local/share/ai-portfolio-agent
```

Override with `LOCAL_AGENT_DATA_DIR`.

## Status model

The `status` command shows:

- auth presence
- current tracking settings
- local queue depth
- currently active sessions from the runtime snapshot

## Notes

- project IDs are generated from a SHA-256 hash of the inferred project root
- command detection is heuristic and categorized coarsely (`test`, `build`, `lint`, `dev`, `other`)
- unsent events survive restarts
