import { TokenStore } from '../auth/token-store.js';
import { loadEnv } from '../config/env.js';
import { SettingsStore } from '../config/settings.js';
import { LocalDb } from '../storage/local-db.js';

function getArgValue(name: string): string | undefined {
  const argument = process.argv.find((value) => value.startsWith(`${name}=`));
  return argument?.slice(name.length + 1);
}

const token = getArgValue('--token') ?? process.env.LOCAL_AGENT_TOKEN;
const userId = getArgValue('--user-id') ?? process.env.LOCAL_AGENT_USER_ID ?? 'local-user';

if (!token) {
  console.error('Missing auth token. Pass --token=... or set LOCAL_AGENT_TOKEN.');
  process.exit(1);
}

const env = loadEnv();
const db = new LocalDb(env.dataDir);
await db.initialize();

const tokenStore = new TokenStore(db);
await tokenStore.save({
  token,
  userId,
});

const settingsStore = new SettingsStore(db);
const settings = await settingsStore.load();
await settingsStore.save({
  ...settings,
  trackingEnabled: true,
  paused: false,
});

console.log(`Saved auth token for ${userId} and enabled tracking.`);
