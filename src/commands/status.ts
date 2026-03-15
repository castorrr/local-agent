import { TokenStore } from '../auth/token-store.js';
import { isAuthenticated } from '../auth/session.js';
import { loadEnv } from '../config/env.js';
import { SettingsStore } from '../config/settings.js';
import { EventQueue } from '../events/event-queue.js';
import { LocalDb } from '../storage/local-db.js';
import { systemClock } from '../utils/clock.js';

const env = loadEnv();
const db = new LocalDb(env.dataDir);
await db.initialize();

const settingsStore = new SettingsStore(db);
const tokenStore = new TokenStore(db);
const queue = new EventQueue(db, systemClock);
await queue.initialize();

const auth = await tokenStore.get();
const settings = await settingsStore.load();
const runtimeState = await db.readRuntimeState();
const deviceId = await db.readDeviceId();

console.log(
  JSON.stringify(
    {
      dataDir: db.getDataDir(),
      deviceId,
      authenticated: isAuthenticated(auth),
      userId: auth.userId,
      settings,
      queueDepth: await queue.getSize(),
      activeSessions: runtimeState.activeSessions,
      runtimeUpdatedAt: runtimeState.updatedAt,
    },
    null,
    2,
  ),
);
