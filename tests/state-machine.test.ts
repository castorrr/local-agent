import { describe, expect, it } from 'vitest';

import {
  applyProjectScan,
  markHeartbeat,
  shouldEmitHeartbeat,
  shouldExpireSession,
  startSessionState,
  touchSessionState,
} from '../src/session/state-machine.js';

describe('state machine helpers', () => {
  it('starts a session and records activity', () => {
    const session = startSessionState({
      projectId: 'prj_123',
      projectRoot: '/workspace/example',
      projectName: 'example',
      startedAt: 1000,
      languages: ['ts'],
      fileCount: 3,
    });

    const touched = touchSessionState(session, 5000, true);
    expect(touched.lastActivityAt).toBe(5000);
    expect(touched.lastProcessSeenAt).toBe(5000);
  });

  it('emits heartbeats and expires after inactivity', () => {
    const session = startSessionState({
      projectId: 'prj_123',
      projectRoot: '/workspace/example',
      projectName: 'example',
      startedAt: 0,
      languages: ['ts'],
      fileCount: 3,
    });

    const withScan = applyProjectScan(session, 1000, false);
    expect(shouldEmitHeartbeat(withScan, 61000, 60000)).toBe(true);

    const withHeartbeat = markHeartbeat(withScan, 61000);
    expect(shouldExpireSession(withHeartbeat, 661000, 600000)).toBe(true);
  });
});
